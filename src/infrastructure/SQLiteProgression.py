"""Transactional reward ledger, with one reward per completed attempt."""
import json
from contextlib import closing
from src.domain.Progression import ProgressionRules
from src.domain.Mastery import Mastery, personalized_difficulty

class SQLiteProgression:
    def __init__(self, inventory):
        self.inventory=inventory
        self.rules=ProgressionRules()
        with closing(inventory.connect()) as db, db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS progression_rewards(
                attempt_id TEXT PRIMARY KEY REFERENCES quest_attempts(id),
                xp INTEGER NOT NULL, attributes TEXT NOT NULL, jobs TEXT NOT NULL,
                personal_difficulty INTEGER NOT NULL, mission TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS skill_mastery(
                skill_id INTEGER PRIMARY KEY, evidence REAL NOT NULL, attempts INTEGER NOT NULL
            );
            """)

    @staticmethod
    def capacity(level):
        return 3+sum(level>=threshold for threshold in (5,10,20,35,50))

    def _total(self, db):
        return db.execute("SELECT COALESCE(SUM(xp),0) FROM progression_rewards").fetchone()[0]

    def award(self, db, attempt_id, prediction_id, outcome, perceived, independence, active_minutes=None):
        if db.execute("SELECT 1 FROM progression_rewards WHERE attempt_id=?",(attempt_id,)).fetchone():
            raise ValueError("Attempt already rewarded")
        mission=json.loads(db.execute("SELECT prediction FROM mission_predictions WHERE id=?",(prediction_id,)).fetchone()[0])
        for group, corrected in db.execute("SELECT group_name,corrected_group FROM mission_group_reviews WHERE prediction_id=? ORDER BY id",(prediction_id,)):
            mission[group]=json.loads(corrected)
        req=mission["requirements"]
        prog=mission["progression"]
        base=req.get("difficulty") or 2
        skills=sorted(set(prog.get("skill_ids") or []))
        states={}
        for skill in skills:
            row=db.execute("SELECT evidence,attempts FROM skill_mastery WHERE skill_id=?",(skill,)).fetchone()
            states[skill]=Mastery(*row) if row else Mastery()
        personal=personalized_difficulty(base,states.values())
        estimate=(req.get("active_minutes") or {}).get("maximum")
        xp=self.rules.reward(outcome,difficulty=base,personal_difficulty=personal,active_minutes=active_minutes,estimated_minutes=estimate)
        attrs=self.rules.attribute_rewards(xp,prog.get("primary_attribute"),prog.get("secondary_attributes"))
        jobs={str(job):xp for job in set(prog.get("job_ids") or [])}
        old_level=self.rules.level(self._total(db))
        db.execute("INSERT INTO progression_rewards VALUES (?,?,?,?,?,?)",(attempt_id,xp,json.dumps(attrs),json.dumps(jobs),personal,json.dumps(mission)))
        if perceived is not None and independence is not None:
            for skill,state in states.items():
                updated=state.observe(outcome,base,independence)
                db.execute("INSERT INTO skill_mastery VALUES (?,?,?) ON CONFLICT(skill_id) DO UPDATE SET evidence=excluded.evidence,attempts=excluded.attempts",(skill,updated.evidence,updated.attempts))
        level=self.rules.level(self._total(db))
        capacity=self.capacity(level)
        db.execute("UPDATE refusal_wallet SET balance=balance+MAX(0,?-capacity),capacity=MAX(capacity,?) WHERE id=1",(capacity,capacity))
        return {"xp":xp,"level":level,"levels_gained":level-old_level,"personal_difficulty":personal,"attributes":attrs,"jobs":jobs}

    def profile(self):
        with closing(self.inventory.connect()) as db:
            xp=self._total(db)
            attributes={}
            jobs={}
            for a,j in db.execute("SELECT attributes,jobs FROM progression_rewards"):
                for target,raw in ((attributes,a),(jobs,j)):
                    for key,value in json.loads(raw).items():
                        target[key]=target.get(key,0)+value
            skills={str(i):{"score":Mastery(e,n).score,"attempts":n} for i,e,n in db.execute("SELECT skill_id,evidence,attempts FROM skill_mastery")}
            return {"xp":xp,"level":self.rules.level(xp),"attributes":attributes,"jobs":jobs,"skills":skills}
