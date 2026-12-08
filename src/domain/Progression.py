"""Pure progression calculations. Tuning is explicit and independent of persistence."""
from dataclasses import dataclass
from math import isqrt, isfinite

@dataclass(frozen=True)
class ProgressionRules:
    base_xp: int = 100
    xp_curve: int = 100
    partial_percent: int = 75
    failed_percent: int = 50

    def reward(self, outcome: str, *, difficulty: int = 2, active_minutes: float | None = None, estimated_minutes: float | None = None, personal_difficulty: int | None = None) -> int:
        percentages = {"success":100, "partial":self.partial_percent,
                       "failed":self.failed_percent, "abandoned":0}
        if outcome not in percentages:
            raise ValueError("Unknown outcome")
        for value in (difficulty, personal_difficulty):
            if value is not None and (type(value) is not int or not 1 <= value <= 5):
                raise ValueError("Difficulty must be 1 through 5")
        for value in (active_minutes, estimated_minutes):
            if value is not None and (not isfinite(value) or value < 0):
                raise ValueError("Duration must be finite and nonnegative")
        # Unknown estimates receive no time bonus; excess time cannot inflate XP.
        credited = min(active_minutes, estimated_minutes, 120) if active_minutes is not None and estimated_minutes is not None else 0
        time_bonus = int(credited * 50 / 120)
        challenge_bonus = max(0, (personal_difficulty or difficulty) - difficulty) * 15
        difficulty_percent = 60 + 20 * difficulty
        return self.base_xp * (difficulty_percent + time_bonus + challenge_bonus) * percentages[outcome] // 10000

    def level(self, xp: int) -> int:
        if xp < 0:
            raise ValueError("XP cannot be negative")
        return 1 + isqrt(xp // self.xp_curve)


    def attribute_rewards(self, xp, primary, secondary=()):
        from src.domain.Classification import Attribute
        if type(xp) is not int or xp < 0:
            raise ValueError("XP must be a nonnegative integer")
        if primary is None:
            return {}
        primary = Attribute(primary)
        secondary = sorted(set(Attribute(a) for a in secondary or ()) - {primary})
        if not secondary:
            return {primary: xp}
        main = (xp * 70 + 50) // 100
        share, remainder = divmod(xp - main, len(secondary))
        return {primary: main, **{a: share + int(i < remainder) for i,a in enumerate(secondary)}}
