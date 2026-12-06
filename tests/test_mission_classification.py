from dataclasses import replace
import pytest
from src.domain.Reel import Reel
from src.domain.MissionClassification import (
    MissionClassification, MissionIdentity, MissionRequirements, ContentKind, SafetyStatus, Range
)
from src.domain.Taxonomy import LabelKind, LabelStatus
from src.infrastructure.SQLiteInventory import SQLiteInventory
from src.infrastructure.SQLiteTaxonomy import SQLiteTaxonomy
from src.infrastructure.SQLiteMissionClassifications import SQLiteMissionClassifications


def test_eligibility_and_unknown_fields():
    c = MissionClassification(MissionIdentity(ContentKind.ACTIONABLE, objective="Make a hat"))
    assert not c.roulette_eligible
    assert replace(c, requirements=MissionRequirements(safety=SafetyStatus.CLEAR)).roulette_eligible
    with pytest.raises(ValueError):
        MissionRequirements(difficulty=6)
    with pytest.raises(ValueError):
        Range(10, 5)


def test_taxonomy(tmp_path):
    t = SQLiteTaxonomy(SQLiteInventory(tmp_path / "inventory.db"))
    a = t.propose(LabelKind.SKILL, "Sewing")
    assert t.propose(LabelKind.SKILL, "  SEWING ") == a
    b = t.propose(LabelKind.SKILL, "Garment sewing")
    t.set_status(a, LabelStatus.APPROVED)
    t.merge(b, a)
    assert t.resolve(b) == a
    assert t.propose(LabelKind.SKILL, "Garment sewing") == a
    with pytest.raises(ValueError):
        t.merge(a, b)
    c = t.propose(LabelKind.JOB, "Tailor")
    t.set_status(c, LabelStatus.REJECTED)
    with pytest.raises(ValueError):
        t.propose(LabelKind.JOB, "tailor")


def test_independent_reviews(tmp_path):
    inventory = SQLiteInventory(tmp_path / "inventory.db")
    url = "https://www.instagram.com/reel/Example/"
    inventory.upsert([Reel("", "", "Make a hat", url)])
    store = SQLiteMissionClassifications(inventory)
    original = MissionClassification(MissionIdentity(ContentKind.ACTIONABLE, objective="Make a hat"),
                                     MissionRequirements(difficulty=2))
    pid = store.predict(url, "fake-v1", original)
    store.review(pid, "requirements", replace(original, requirements=MissionRequirements(difficulty=4)))
    result = store.effective(pid)
    assert result["original"]["requirements"]["difficulty"] == 2
    assert result["effective"]["requirements"]["difficulty"] == 4
    assert result["effective"]["identity"] == result["original"]["identity"]
    assert result["validated_groups"] == ["requirements"]
