from dataclasses import dataclass
from typing import Protocol
from src.domain.MissionClassification import (MissionClassification, MissionIdentity,
    MissionRequirements, MissionProgression, ContentKind, SafetyStatus, Range, FieldEvidence)
from src.domain.Classification import Attribute
from src.domain.Taxonomy import LabelKind


@dataclass(frozen=True)
class AIResult:
    data: dict
    model: str
    input_tokens: int
    output_tokens: int


class AIProvider(Protocol):
    def classify(self, metadata: dict, labels: list) -> AIResult: ...


def repair_prediction(data):
    from copy import deepcopy
    data = deepcopy(data)
    p = data["progression"]
    if p.get("secondary_attributes") is not None:
        p["secondary_attributes"] = list(dict.fromkeys(v for v in p["secondary_attributes"] if v != p.get("primary_attribute")))
    r = data["requirements"]
    if r.get("cost") is not None and not r.get("currency"):
        r["cost"] = None
    return data

class ValidationTaxonomy:
    def propose(self, kind, name, parent_id=None):
        from src.domain.Taxonomy import normalize_label
        normalize_label(name)
        return 1

def decode_prediction(data, taxonomy):
    data = repair_prediction(data)
    _decode(data, ValidationTaxonomy())
    return _decode(data, taxonomy)

def _decode(data, taxonomy):
    identity = dict(data["identity"])
    requirements = dict(data["requirements"])
    progression = dict(data["progression"])
    identity["kind"] = ContentKind(identity["kind"])
    requirements["safety"] = SafetyStatus(requirements.get("safety", "unknown"))
    category = identity.pop("category", None)
    subcategory = identity.pop("subcategory", None)
    identity["category_id"] = taxonomy.propose(LabelKind.CATEGORY, category) if category else None
    identity["subcategory_id"] = taxonomy.propose(LabelKind.SUBCATEGORY, subcategory, identity["category_id"]) if subcategory and category else None
    for key in ("active_minutes", "total_minutes", "cost"):
        if requirements.get(key) is not None:
            requirements[key] = Range(**requirements[key])
    for key in ("materials", "tools", "safety_notes"):
        if requirements.get(key) is not None:
            requirements[key] = tuple(requirements[key])
    for group, name, target, kind in (
        (requirements, "prerequisite_skill_names", "prerequisite_skills", LabelKind.SKILL),
        (progression, "jobs", "job_ids", LabelKind.JOB),
        (progression, "skills", "skill_ids", LabelKind.SKILL),
    ):
        values = group.pop(name, None)
        group[target] = tuple(dict.fromkeys(taxonomy.propose(kind, v) for v in values)) if values is not None else None
    if progression.get("primary_attribute") is not None:
        progression["primary_attribute"] = Attribute(progression["primary_attribute"])
    if progression.get("secondary_attributes") is not None:
        progression["secondary_attributes"] = tuple(Attribute(v) for v in progression["secondary_attributes"])
    return MissionClassification(MissionIdentity(**identity), MissionRequirements(**requirements),
                                 MissionProgression(**progression),
                                 {k: FieldEvidence(**v) for k,v in data.get("evidence", {}).items()})
