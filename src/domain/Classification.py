from dataclasses import dataclass
from enum import StrEnum
import math


class Attribute(StrEnum):
    SOCIAL = "social"
    PHYSICAL = "physical"
    CREATIVE = "creative"
    INTELLECTUAL = "intellectual"
    MANUAL = "manual"


class Actionability(StrEnum):
    ACTIONABLE = "actionable"
    REFERENCE = "reference"
    UNCERTAIN = "uncertain"


@dataclass(frozen=True)
class Classification:
    actionability: Actionability
    activity: str = ""
    jobs: tuple[str, ...] = ()
    skills: tuple[str, ...] = ()
    attributes: tuple[Attribute, ...] = ()
    confidence: float | None = None

    def __post_init__(self):
        if self.confidence is not None and (
            not math.isfinite(self.confidence) or not 0 <= self.confidence <= 1
        ):
            raise ValueError("Confidence must be between zero and one")
        if self.actionability == Actionability.ACTIONABLE and not self.activity.strip():
            raise ValueError("Actionable missions need an activity")
