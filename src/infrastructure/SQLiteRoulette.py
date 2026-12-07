"""Persistent roulette for a single player inventory."""
import json
import random
from contextlib import closing
from src.infrastructure.SQLiteMissionClassifications import SQLiteMissionClassifications

class Roulette:
    def __init__(self, inventory, rng=None):
        self.inventory=inventory
        self.rng=rng or random.Random()
        SQLiteMissionClassifications(inventory)
        with closing(inventory.connect()) as db, db:
            db.executescript("""
            CREATE TABLE IF NOT EXISTS roulette_session (
                id INTEGER PRIMARY KEY CHECK(id=1), refusals INTEGER NOT NULL,
                offered INTEGER REFERENCES mission_predictions(id), excluded TEXT NOT NULL
            );
            INSERT OR IGNORE INTO roulette_session VALUES(1,0,NULL,'[]');
            CREATE TABLE IF NOT EXISTS active_quests (
                id INTEGER PRIMARY KEY, prediction_id INTEGER NOT NULL REFERENCES mission_predictions(id),
                reel_url TEXT NOT NULL UNIQUE, assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            """)

    def _eligible(self, db, excluded):
        rows=db.execute("""SELECT p.id,p.reel_url,p.prediction FROM mission_predictions p
            WHERE p.id=(SELECT MAX(q.id) FROM mission_predictions q WHERE q.reel_url=p.reel_url)
            AND NOT EXISTS(SELECT 1 FROM active_quests a WHERE a.reel_url=p.reel_url)""")
        result=[]
        for pid,url,raw in rows:
            if url in excluded:
                continue
            data=json.loads(raw)
            for group,corrected in db.execute("SELECT group_name,corrected_group FROM mission_group_reviews WHERE prediction_id=? ORDER BY id",(pid,)):
                data[group]=json.loads(corrected)
            if data["identity"]["kind"]=="actionable" and (data["identity"].get("objective") or "").strip() and data["requirements"]["safety"]=="clear":
                result.append((pid,url,data))
        return result

    def _assign(self,db,pid,url,data):
        if db.execute("SELECT COUNT(*) FROM active_quests").fetchone()[0]>=3:
            raise ValueError("All quest slots occupied")
        db.execute("INSERT INTO active_quests(prediction_id,reel_url) VALUES (?,?)",(pid,url))
        db.execute("UPDATE roulette_session SET refusals=0,offered=NULL,excluded='[]' WHERE id=1")
        return {"prediction_id":pid,"url":url,"mission":data,"assigned":True}

    def draw(self):
        with closing(self.inventory.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            if db.execute("SELECT COUNT(*) FROM active_quests").fetchone()[0]>=3:
                raise ValueError("All quest slots occupied")
            refusals,offered,raw=db.execute("SELECT refusals,offered,excluded FROM roulette_session WHERE id=1").fetchone()
            eligible=self._eligible(db,json.loads(raw))
            if not eligible:
                return None
            current=next((x for x in eligible if x[0]==offered),None)
            pid,url,data=current or self.rng.choice(eligible)
            if refusals>=3:
                return self._assign(db,pid,url,data)
            db.execute("UPDATE roulette_session SET offered=? WHERE id=1",(pid,))
            return {"prediction_id":pid,"url":url,"mission":data,"assigned":False,"refusals_remaining":3-refusals}

    def refuse(self):
        with closing(self.inventory.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            refusals,offered,raw=db.execute("SELECT refusals,offered,excluded FROM roulette_session WHERE id=1").fetchone()
            if offered is None or refusals>=3:
                raise ValueError("No refusable offer")
            url=db.execute("SELECT reel_url FROM mission_predictions WHERE id=?",(offered,)).fetchone()[0]
            excluded=json.loads(raw)+[url]
            db.execute("UPDATE roulette_session SET refusals=?,offered=NULL,excluded=? WHERE id=1",(refusals+1,json.dumps(excluded)))

    def accept(self):
        with closing(self.inventory.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            offered,raw=db.execute("SELECT offered,excluded FROM roulette_session WHERE id=1").fetchone()
            current=next((x for x in self._eligible(db,json.loads(raw)) if x[0]==offered),None)
            if current is None:
                raise ValueError("No eligible offer")
            return self._assign(db,*current)

    def active(self):
        with closing(self.inventory.connect()) as db:
            return [{"id":i,"prediction_id":p,"url":u} for i,p,u in db.execute("SELECT id,prediction_id,reel_url FROM active_quests ORDER BY id")]
