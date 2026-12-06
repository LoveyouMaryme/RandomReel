import json
import sqlite3
from contextlib import closing
from dataclasses import asdict, replace
from datetime import datetime
from pathlib import Path

from src.domain.Reel import Reel
from src.domain.ReelIdentity import canonical_reel_url
from src.domain.Classification import Classification


SCHEMA = """
CREATE TABLE IF NOT EXISTS reels (
    url TEXT PRIMARY KEY,
    metadata TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS predictions (
    id INTEGER PRIMARY KEY,
    reel_url TEXT NOT NULL REFERENCES reels(url),
    model TEXT NOT NULL,
    input_metadata TEXT NOT NULL,
    label TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS reviews (
    id INTEGER PRIMARY KEY,
    prediction_id INTEGER NOT NULL REFERENCES predictions(id),
    label TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
"""


def encode_reel(reel):
    return json.dumps(asdict(reel), ensure_ascii=False, default=str)


def decode_reel(raw):
    data = json.loads(raw)
    data["created_at"] = datetime.fromisoformat(data["created_at"]) if data["created_at"] else None
    for key in ("hashtags", "collections"):
        data[key] = tuple(data[key])
    return Reel(**data)


class SQLiteInventory:
    def __init__(self, path):
        self.path = Path(path)
        self.path.parent.mkdir(parents=True, exist_ok=True)
        with closing(self.connect()) as db, db:
            db.executescript(SCHEMA)

    def connect(self):
        db = sqlite3.connect(self.path)
        db.execute("PRAGMA foreign_keys = ON")
        return db

    def upsert(self, reels):
        inserted = 0
        with closing(self.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            for reel in reels:
                reel = replace(reel, url=canonical_reel_url(reel.url))
                row = db.execute("SELECT metadata FROM reels WHERE url=?", (reel.url,)).fetchone()
                if row:
                    old = decode_reel(row[0])
                    reel = Reel(
                        reel.creator or old.creator, reel.title or old.title,
                        reel.description or old.description, reel.url,
                        reel.created_at or old.created_at,
                        reel.thumbnail_url or old.thumbnail_url,
                        tuple(sorted(set(old.hashtags + reel.hashtags))),
                        tuple(sorted(set(old.collections + reel.collections))),
                    )
                else:
                    inserted += 1
                db.execute("INSERT INTO reels VALUES (?, ?) ON CONFLICT(url) DO UPDATE SET metadata=excluded.metadata",
                           (reel.url, encode_reel(reel)))
        return inserted

    def list_reels(self):
        with closing(self.connect()) as db:
            return [decode_reel(row[0]) for row in db.execute("SELECT metadata FROM reels ORDER BY url")]

    def record_prediction(self, url, label: Classification, model):
        url = canonical_reel_url(url)
        if not model.strip():
            raise ValueError("Model identifier is required")
        with closing(self.connect()) as db, db:
            row = db.execute("SELECT metadata FROM reels WHERE url=?", (url,)).fetchone()
            if row is None:
                raise ValueError("Unknown reel")
            return db.execute("INSERT INTO predictions(reel_url, model, input_metadata, label) VALUES (?, ?, ?, ?)",
                              (url, model, row[0], json.dumps(asdict(label), ensure_ascii=False))).lastrowid

    def record_review(self, prediction_id, label: Classification):
        with closing(self.connect()) as db, db:
            return db.execute("INSERT INTO reviews(prediction_id, label) VALUES (?, ?)",
                              (prediction_id, json.dumps(asdict(label), ensure_ascii=False))).lastrowid

    def training_examples(self):
        with closing(self.connect()) as db:
            rows = db.execute("""
                SELECT p.id, p.model, p.input_metadata, p.label, r.label
                FROM predictions p JOIN reviews r ON r.prediction_id=p.id
                WHERE r.id=(SELECT MAX(id) FROM reviews WHERE prediction_id=p.id)
                ORDER BY p.id
            """)
            return [{"prediction_id": i, "model": model, "input": json.loads(raw),
                     "prediction": json.loads(pred), "validated": json.loads(review)}
                    for i, model, raw, pred, review in rows]
