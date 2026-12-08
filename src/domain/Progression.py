"""Pure progression calculations. Tuning is explicit and independent of persistence."""
from dataclasses import dataclass
from math import isqrt

@dataclass(frozen=True)
class ProgressionRules:
    base_xp: int = 100
    xp_curve: int = 100
    partial_percent: int = 75
    failed_percent: int = 50

    def reward(self, outcome: str) -> int:
        percentages = {"success":100, "partial":self.partial_percent,
                       "failed":self.failed_percent, "abandoned":0}
        if outcome not in percentages:
            raise ValueError("Unknown outcome")
        return self.base_xp * percentages[outcome] // 100

    def level(self, xp: int) -> int:
        if xp < 0:
            raise ValueError("XP cannot be negative")
        return 1 + isqrt(xp // self.xp_curve)
