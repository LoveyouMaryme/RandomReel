"""Quest journal and atomic completion rewards."""
from contextlib import closing
from uuid import uuid4
from src.infrastructure.SQLiteRoulette import Roulette


class QuestLifecycle:
    def __init__(self, inventory):
        self.inventory = inventory
        Roulette(inventory)
        with closing(inventory.connect()) as db, db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS quest_journal (
                    quest_id INTEGER PRIMARY KEY REFERENCES active_quests(id),
                    before_video TEXT NOT NULL,
                    initial_ability TEXT NOT NULL,
                    expectations TEXT NOT NULL,
                    plan TEXT NOT NULL,
                    started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
                );
                CREATE TABLE IF NOT EXISTS quest_attempts (
                    id TEXT PRIMARY KEY,
                    prediction_id INTEGER NOT NULL REFERENCES mission_predictions(id),
                    reel_url TEXT NOT NULL,
                    outcome TEXT NOT NULL,
                    before_video TEXT,
                    initial_ability TEXT,
                    expectations TEXT,
                    plan TEXT,
                    after_video TEXT,
                    reflection TEXT,
                    lessons TEXT,
                    started_at TEXT,
                    finished_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
                );
            """)

    def start(self, quest_id, *, before_video, initial_ability, expectations, plan):
        if not all(isinstance(v,str) and v.strip() for v in (before_video,initial_ability,expectations,plan)):
            raise ValueError("Before video and preparation are required")
        with closing(self.inventory.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            if not db.execute("SELECT 1 FROM active_quests WHERE id=?",(quest_id,)).fetchone():
                raise ValueError("Unknown active quest")
            if db.execute("SELECT 1 FROM quest_journal WHERE quest_id=?",(quest_id,)).fetchone():
                raise ValueError("Quest already started")
            db.execute("INSERT INTO quest_journal(quest_id,before_video,initial_ability,expectations,plan) VALUES (?,?,?,?,?)",
                       (quest_id,before_video,initial_ability,expectations,plan))

    def complete(self, quest_id, *, outcome, after_video, reflection, lessons):
        if outcome not in ("success","partial","failed"):
            raise ValueError("Invalid outcome")
        if not all(isinstance(v,str) and v.strip() for v in (after_video,reflection,lessons)):
            raise ValueError("After video and reflection are required")
        with closing(self.inventory.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            row=db.execute("""SELECT a.prediction_id,a.reel_url,j.before_video,j.initial_ability,j.expectations,j.plan,j.started_at
                FROM active_quests a JOIN quest_journal j ON a.id=j.quest_id WHERE a.id=?""",(quest_id,)).fetchone()
            if row is None:
                raise ValueError("Quest must be started and active")
            pid,url,before,ability,expectations,plan,started=row
            attempt_id=uuid4().hex
            db.execute("""INSERT INTO quest_attempts(id,prediction_id,reel_url,outcome,before_video,initial_ability,expectations,plan,after_video,reflection,lessons,started_at)
                VALUES (?,?,?,?,?,?,?,?,?,?,?,?)""",(attempt_id,pid,url,outcome,before,ability,expectations,plan,after_video,reflection,lessons,started))
            db.execute("DELETE FROM quest_journal WHERE quest_id=?",(quest_id,))
            db.execute("DELETE FROM active_quests WHERE id=?",(quest_id,))
            balance,capacity,progress=db.execute("SELECT balance,capacity,completion_progress FROM refusal_wallet WHERE id=1").fetchone()
            progress+=1
            earned=int(progress==3 and balance<capacity)
            db.execute("UPDATE refusal_wallet SET balance=?,completion_progress=? WHERE id=1",(balance+earned,progress%3))
            return {"attempt_id":attempt_id,"refusal_points_earned":earned,"balance":balance+earned,"completion_progress":progress%3}

    def history(self):
        with closing(self.inventory.connect()) as db:
            import sqlite3
            db.row_factory=sqlite3.Row
            return [dict(row) for row in db.execute("SELECT * FROM quest_attempts ORDER BY finished_at,id")]

    def abandon(self, quest_id):
        with closing(self.inventory.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            row=db.execute("""SELECT a.prediction_id,a.reel_url,j.before_video,j.initial_ability,j.expectations,j.plan,j.started_at
                FROM active_quests a LEFT JOIN quest_journal j ON a.id=j.quest_id WHERE a.id=?""",(quest_id,)).fetchone()
            if row is None:
                raise ValueError("Unknown active quest")
            pid,url,before,ability,expectations,plan,started=row
            balance=db.execute("SELECT balance FROM refusal_wallet WHERE id=1").fetchone()[0]
            attempt_id=uuid4().hex
            db.execute("""INSERT INTO quest_attempts(id,prediction_id,reel_url,outcome,before_video,initial_ability,expectations,plan,started_at)
                VALUES (?,?,?,'abandoned',?,?,?,?,?)""",(attempt_id,pid,url,before,ability,expectations,plan,started))
            db.execute("DELETE FROM quest_journal WHERE quest_id=?",(quest_id,))
            db.execute("DELETE FROM active_quests WHERE id=?",(quest_id,))
            db.execute("""INSERT INTO roulette_preferences(reel_url,refusals) VALUES (?,1)
                ON CONFLICT(reel_url) DO UPDATE SET refusals=refusals+1""",(url,))
            expires=None
            if balance>0:
                db.execute("UPDATE refusal_wallet SET balance=balance-1 WHERE id=1")
            else:
                expires=db.execute("SELECT datetime('now','+24 hours')").fetchone()[0]
                db.execute("INSERT INTO quest_slot_cooldowns(expires_at) VALUES (?)",(expires,))
            return {"attempt_id":attempt_id,"refusal_points_spent":int(balance>0),"cooldown_until":expires}
