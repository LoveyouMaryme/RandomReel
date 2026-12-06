"""Version two classification contract; unknown values are represented by None."""
from dataclasses import dataclass, field
from enum import StrEnum
from math import isfinite
from src.domain.Classification import Attribute


class ContentKind(StrEnum):
    ACTIONABLE = "actionable"
    INSPIRATIONAL = "inspirational"
    INFORMATIONAL = "informational"
    ENTERTAINMENT = "entertainment"
    UNCERTAIN = "uncertain"


class SafetyStatus(StrEnum):
    CLEAR = "clear"
    REVIEW_REQUIRED = "review_required"
    UNKNOWN = "unknown"


@dataclass(frozen=True)
class Range:
    minimum: float
    maximum: float

    def __post_init__(self):
        if not (isfinite(self.minimum) and isfinite(self.maximum)
                and 0 <= self.minimum <= self.maximum):
            raise ValueError("Invalid nonnegative range")


@dataclass(frozen=True)
class MissionIdentity:
    kind: ContentKind
    name: str | None = None
    category_id: int | None = None
    subcategory_id: int | None = None
    objective: str | None = None
    mission_type: str | None = None
    repeatable: bool | None = None


@dataclass(frozen=True)
class MissionRequirements:
    active_minutes: Range | None = None
    total_minutes: Range | None = None
    difficulty: int | None = None
    cost: Range | None = None
    currency: str | None = None
    materials: tuple[str, ...] | None = None
    tools: tuple[str, ...] | None = None
    prerequisite_skills: tuple[int, ...] | None = None
    location: str | None = None
    participants: str | None = None
    physical_intensity: str | None = None
    preparation_required: bool | None = None
    safety: SafetyStatus = SafetyStatus.UNKNOWN
    safety_notes: tuple[str, ...] | None = None

    def __post_init__(self):
        if self.difficulty is not None and (type(self.difficulty) is not int or not 1 <= self.difficulty <= 5):
            raise ValueError("Difficulty must be an integer from 1 to 5")
        if self.cost is not None and not self.currency:
            raise ValueError("Cost requires a currency")
        if self.active_minutes and self.total_minutes and self.active_minutes.minimum > self.total_minutes.maximum:
            raise ValueError("Active time cannot exceed total time")


@dataclass(frozen=True)
class MissionProgression:
    primary_attribute: Attribute | None = None
    secondary_attributes: tuple[Attribute, ...] | None = None
    job_ids: tuple[int, ...] | None = None
    skill_ids: tuple[int, ...] | None = None
    proficiency: str | None = None

    def __post_init__(self):
        if self.primary_attribute is not None and self.primary_attribute in (self.secondary_attributes or ()):
            raise ValueError("Primary attribute cannot also be secondary")


@dataclass(frozen=True)
class FieldEvidence:
    confidence: float | None = None
    evidence: str | None = None
    missing_information: str | None = None

    def __post_init__(self):
        if self.confidence is not None and not 0 <= self.confidence <= 1:
            raise ValueError("Invalid confidence")


@dataclass(frozen=True)
class MissionClassification:
    identity: MissionIdentity
    requirements: MissionRequirements = field(default_factory=MissionRequirements)
    progression: MissionProgression = field(default_factory=MissionProgression)
    evidence: dict[str, FieldEvidence] = field(default_factory=dict)

    @property
    def roulette_eligible(self):
        return (self.identity.kind == ContentKind.ACTIONABLE
                and bool(self.identity.objective and self.identity.objective.strip())
                and self.requirements.safety == SafetyStatus.CLEAR)
