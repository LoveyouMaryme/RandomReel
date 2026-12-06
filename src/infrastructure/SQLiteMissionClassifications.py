"""Versioned prediction storage alongside the legacy classification tables."""
from contextlib import closing
from dataclasses import asdict
import json
from src.domain.ReelIdentity import canonical_reel_url
from src.domain.MissionClassification import MissionClassification


GROUPS = {"identity", "requirements", "progression"}


class SQLiteMissionClassifications:
    def __init__(self, inventory):
        self.inventory = inventory
        with closing(inventory.connect()) as db, db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS mission_predictions (
                    id INTEGER PRIMARY KEY,
                    reel_url TEXT NOT NULL REFERENCES reels(url),
                    model TEXT NOT NULL,
                    schema_version INTEGER NOT NULL DEFAULT 2,
                    input_metadata TEXT NOT NULL,
                    prediction TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
                );
                CREATE TABLE IF NOT EXISTS mission_group_reviews (
                    id INTEGER PRIMARY KEY,
                    prediction_id INTEGER NOT NULL REFERENCES mission_predictions(id),
                    group_name TEXT NOT NULL CHECK(group_name IN ('identity','requirements','progression')),
                    corrected_group TEXT NOT NULL,
                    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
                );
            """)

    def predict(self, url, model, classification: MissionClassification):
        if not model.strip():
            raise ValueError("Model identifier required")
        url = canonical_reel_url(url)
        with closing(self.inventory.connect()) as db, db:
            row = db.execute("SELECT metadata FROM reels WHERE url=?", (url,)).fetchone()
            if row is None:
                raise ValueError("Unknown Reel")
            return db.execute("INSERT INTO mission_predictions(reel_url,model,input_metadata,prediction) VALUES (?,?,?,?)",
                              (url, model, row[0], json.dumps(asdict(classification), ensure_ascii=False))).lastrowid

    def review(self, prediction_id, group, corrected: MissionClassification):
        if group not in GROUPS:
            raise ValueError("Unknown classification group")
        with closing(self.inventory.connect()) as db, db:
            return db.execute("INSERT INTO mission_group_reviews(prediction_id,group_name,corrected_group) VALUES (?,?,?)",
                              (prediction_id, group, json.dumps(asdict(corrected)[group], ensure_ascii=False))).lastrowid

    def effective(self, prediction_id):
        with closing(self.inventory.connect()) as db:
            row = db.execute("SELECT prediction FROM mission_predictions WHERE id=?", (prediction_id,)).fetchone()
            if row is None:
                raise ValueError("Unknown prediction")
            original = json.loads(row[0])
            effective = json.loads(row[0])
            validated = []
            for group, corrected in db.execute("SELECT group_name,corrected_group FROM mission_group_reviews WHERE prediction_id=? ORDER BY id", (prediction_id,)):
                effective[group] = json.loads(corrected)
                if group not in validated:
                    validated.append(group)
            return {"original": original, "effective": effective, "validated_groups": validated}
