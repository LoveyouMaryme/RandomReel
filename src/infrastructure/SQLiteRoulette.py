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
            CREATE TABLE IF NOT EXISTS refusal_wallet (
                id INTEGER PRIMARY KEY CHECK(id=1), balance INTEGER NOT NULL DEFAULT 3,
                capacity INTEGER NOT NULL DEFAULT 3, completion_progress INTEGER NOT NULL DEFAULT 0
            );
            INSERT OR IGNORE INTO refusal_wallet VALUES(1,3,3,0);
            CREATE TABLE IF NOT EXISTS roulette_preferences (
                reel_url TEXT PRIMARY KEY REFERENCES reels(url),
                refusals INTEGER NOT NULL DEFAULT 0,
                removed INTEGER NOT NULL DEFAULT 0
            );
            CREATE TABLE IF NOT EXISTS quest_slot_cooldowns (
                id INTEGER PRIMARY KEY,
                expires_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS active_quests (
                id INTEGER PRIMARY KEY, prediction_id INTEGER NOT NULL REFERENCES mission_predictions(id),
                reel_url TEXT NOT NULL UNIQUE, assigned_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            );
            """)

    def _eligible(self, db, excluded):
        rows=db.execute("""SELECT p.id,p.reel_url,p.prediction FROM mission_predictions p
            WHERE p.id=(SELECT MAX(q.id) FROM mission_predictions q WHERE q.reel_url=p.reel_url)
            AND NOT EXISTS(SELECT 1 FROM roulette_preferences pref WHERE pref.reel_url=p.reel_url AND pref.removed=1)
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

    def _occupied(self, db):
        return db.execute("SELECT (SELECT COUNT(*) FROM active_quests)+(SELECT COUNT(*) FROM quest_slot_cooldowns WHERE expires_at>CURRENT_TIMESTAMP)").fetchone()[0]

    def cooldowns(self):
        with closing(self.inventory.connect()) as db:
            return [row[0] for row in db.execute("SELECT expires_at FROM quest_slot_cooldowns WHERE expires_at>CURRENT_TIMESTAMP ORDER BY expires_at")]

    def _assign(self,db,pid,url,data):
        if self._occupied(db)>=3:
            raise ValueError("All quest slots occupied")
        db.execute("CREATE TABLE IF NOT EXISTS quest_id_sequence (id INTEGER PRIMARY KEY AUTOINCREMENT)")
        db.execute("INSERT INTO quest_id_sequence DEFAULT VALUES")
        quest_id=db.execute("SELECT last_insert_rowid()").fetchone()[0]
        db.execute("INSERT INTO active_quests(id,prediction_id,reel_url) VALUES (?,?,?)",(quest_id,pid,url))
        db.execute("UPDATE roulette_session SET refusals=0,offered=NULL,excluded='[]' WHERE id=1")
        return {"quest_id":quest_id,"prediction_id":pid,"url":url,"mission":data,"assigned":True}

    def draw(self):
        with closing(self.inventory.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            if self._occupied(db)>=3:
                raise ValueError("All quest slots occupied")
            refusals,offered,raw=db.execute("SELECT refusals,offered,excluded FROM roulette_session WHERE id=1").fetchone()
            eligible=self._eligible(db,json.loads(raw))
            if not eligible:
                return None
            current=next((x for x in eligible if x[0]==offered),None)
            counts=dict(db.execute("SELECT reel_url,refusals FROM roulette_preferences"))
            weights=[max(0.000001,0.7**counts.get(x[1],0)) for x in eligible]
            pid,url,data=current or self.rng.choices(eligible,weights=weights,k=1)[0]
            balance=db.execute('SELECT balance FROM refusal_wallet WHERE id=1').fetchone()[0]
            if balance==0:
                return self._assign(db,pid,url,data)
            db.execute("UPDATE roulette_session SET offered=? WHERE id=1",(pid,))
            return {"prediction_id":pid,"url":url,"mission":data,"assigned":False,"refusals_remaining":balance}

    def refuse(self, *, remove=False):
        with closing(self.inventory.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            refusals,offered,raw=db.execute("SELECT refusals,offered,excluded FROM roulette_session WHERE id=1").fetchone()
            balance=db.execute('SELECT balance FROM refusal_wallet WHERE id=1').fetchone()[0]
            if offered is None or balance==0:
                raise ValueError("No refusable offer")
            url=db.execute("SELECT reel_url FROM mission_predictions WHERE id=?",(offered,)).fetchone()[0]
            db.execute("""INSERT INTO roulette_preferences(reel_url,refusals,removed) VALUES (?,1,?)
                ON CONFLICT(reel_url) DO UPDATE SET refusals=refusals+1,removed=MAX(removed,excluded.removed)""",(url,int(remove)))
            db.execute('UPDATE refusal_wallet SET balance=balance-1 WHERE id=1')
            excluded=json.loads(raw)+[url]
            db.execute("UPDATE roulette_session SET refusals=?,offered=NULL,excluded=? WHERE id=1",(refusals+1,json.dumps(excluded)))

    def remove_from_inventory(self,url):
        from src.domain.ReelIdentity import canonical_reel_url
        url=canonical_reel_url(url)
        with closing(self.inventory.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            if db.execute("SELECT 1 FROM active_quests WHERE reel_url=?",(url,)).fetchone():
                raise ValueError("Cannot remove an active quest")
            if db.execute("SELECT 1 FROM roulette_session s JOIN mission_predictions p ON p.id=s.offered WHERE p.reel_url=?",(url,)).fetchone():
                raise ValueError("Use roulette refusal to remove the current offer")
            db.execute("""INSERT INTO roulette_preferences(reel_url,removed) VALUES (?,1)
                ON CONFLICT(reel_url) DO UPDATE SET removed=1""",(url,))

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

    def refusal_balance(self):
        with closing(self.inventory.connect()) as db:
            balance,capacity,progress=db.execute("SELECT balance,capacity,completion_progress FROM refusal_wallet WHERE id=1").fetchone()
            return {"balance":balance,"capacity":capacity,"completion_progress":progress}
