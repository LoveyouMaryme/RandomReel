"""Quest journal and atomic completion rewards."""
from contextlib import closing
from uuid import uuid4
from src.infrastructure.SQLiteRoulette import Roulette
from src.infrastructure.SQLiteProgression import SQLiteProgression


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

            db.execute("BEGIN IMMEDIATE")
            for table, columns in {
                "quest_journal": {"before_kind":"TEXT NOT NULL DEFAULT 'video'", "before_transcription":"INTEGER NOT NULL DEFAULT 0"},
                "quest_attempts": {"before_kind":"TEXT NOT NULL DEFAULT 'video'", "after_kind":"TEXT NOT NULL DEFAULT 'video'", "before_transcription":"INTEGER NOT NULL DEFAULT 0", "after_transcription":"INTEGER NOT NULL DEFAULT 0", "perceived_difficulty":"INTEGER", "independence":"TEXT"}
            }.items():
                existing={row[1] for row in db.execute(f"PRAGMA table_info({table})")}
                for name, definition in columns.items():
                    if name not in existing:
                        db.execute(f"ALTER TABLE {table} ADD COLUMN {name} {definition}")

        self.progression=SQLiteProgression(inventory)

    @staticmethod
    def _recording(reference, kind, transcription):
        if not isinstance(reference,str) or not reference.strip() or kind not in ("audio","video") or type(transcription) is not bool:
            raise ValueError("Valid recording reference, kind and consent required")

    def start(self, quest_id, *, before_video=None, recording=None, kind="video", transcribe=False, initial_ability="", expectations="", plan=""):
        before_video=recording if recording is not None else before_video
        self._recording(before_video,kind,transcribe)
        with closing(self.inventory.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            if not db.execute("SELECT 1 FROM active_quests WHERE id=?",(quest_id,)).fetchone():
                raise ValueError("Unknown active quest")
            if db.execute("SELECT 1 FROM quest_journal WHERE quest_id=?",(quest_id,)).fetchone():
                raise ValueError("Quest already started")
            db.execute("INSERT INTO quest_journal(quest_id,before_video,initial_ability,expectations,plan) VALUES (?,?,?,?,?)",
                       (quest_id,before_video,initial_ability,expectations,plan))
            db.execute("UPDATE quest_journal SET before_kind=?,before_transcription=? WHERE quest_id=?",(kind,int(transcribe),quest_id))

    def complete(self, quest_id, *, outcome, after_video=None, recording=None, kind="video", transcribe=False, reflection="", lessons="", perceived_difficulty=None, independence=None, active_minutes=None):
        if outcome not in ("success","partial","failed"):
            raise ValueError("Invalid outcome")
        after_video=recording if recording is not None else after_video
        self._recording(after_video,kind,transcribe)
        if recording is not None or perceived_difficulty is not None or independence is not None:
            if type(perceived_difficulty) is not int or not 1<=perceived_difficulty<=5 or independence not in ("assisted","guided","independent","advanced"):
                raise ValueError("Quick assessment required")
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
            db.execute("""UPDATE quest_attempts SET before_kind=COALESCE((SELECT before_kind FROM quest_journal WHERE quest_id=?),'video'),before_transcription=COALESCE((SELECT before_transcription FROM quest_journal WHERE quest_id=?),0) WHERE id=?""",(quest_id,quest_id,attempt_id))
            db.execute("DELETE FROM quest_journal WHERE quest_id=?",(quest_id,))
            db.execute("DELETE FROM active_quests WHERE id=?",(quest_id,))
            db.execute("UPDATE quest_attempts SET after_kind=?,after_transcription=?,perceived_difficulty=?,independence=? WHERE id=?",(kind,int(transcribe),perceived_difficulty,independence,attempt_id))
            balance,capacity,progress=db.execute("SELECT balance,capacity,completion_progress FROM refusal_wallet WHERE id=1").fetchone()
            progress+=1
            earned=int(progress==3 and balance<capacity)
            db.execute("UPDATE refusal_wallet SET balance=?,completion_progress=? WHERE id=1",(balance+earned,progress%3))
            reward=self.progression.award(db,attempt_id,pid,outcome,perceived_difficulty,independence,active_minutes)
            balance,capacity=db.execute("SELECT balance,capacity FROM refusal_wallet WHERE id=1").fetchone()
            return {"attempt_id":attempt_id,"refusal_points_earned":earned,"balance":balance,"capacity":capacity,"completion_progress":progress%3,"reward":reward}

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
