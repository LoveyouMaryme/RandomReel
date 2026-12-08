"""Conservative mastery estimates from self-reported quest outcomes."""
from dataclasses import dataclass

@dataclass(frozen=True)
class Mastery:
    evidence: float = 0.0
    attempts: int = 0

    @property
    def score(self):
        # Prior equivalent to three neutral observations.
        return (1.5 + self.evidence) / (3 + self.attempts)

    def observe(self, outcome, difficulty, independence):
        if outcome == "abandoned":
            return self
        outcomes={"success":1.0,"partial":0.6,"failed":0.2}
        guidance={"assisted":0.25,"guided":0.5,"independent":0.85,"advanced":1.0}
        if outcome not in outcomes or independence not in guidance or type(difficulty) is not int or not 1<=difficulty<=5:
            raise ValueError("Invalid mastery observation")
        evidence=outcomes[outcome]*(0.5+0.5*guidance[independence])*(0.5+0.1*difficulty)
        return Mastery(self.evidence+evidence,self.attempts+1)

def personalized_difficulty(base, skills):
    if type(base) is not int or not 1<=base<=5:
        raise ValueError("Invalid base difficulty")
    skills=list(skills)
    if not skills or any(s.attempts<3 for s in skills):
        return base
    score=min(s.score for s in skills)
    adjustment= -1 if score>=0.7 else 1 if score<0.35 else 0
    return max(1,min(5,base+adjustment))
