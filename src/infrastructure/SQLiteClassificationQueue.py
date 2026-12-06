"""Durable, single-inventory classification queue with leased claims."""
from contextlib import closing
from dataclasses import dataclass
from datetime import datetime, timezone
import time
import uuid
from src.domain.ReelIdentity import canonical_reel_url
from src.application.ClassificationSampling import sample_reels
from src.infrastructure.SQLiteInventory import decode_reel


@dataclass(frozen=True)
class Claim:
    url: str
    token: str
    attempts: int


class SQLiteClassificationQueue:
    def __init__(self, inventory, clock=time.time, max_attempts=3, lease_seconds=300):
        if max_attempts < 1 or lease_seconds <= 0:
            raise ValueError("Invalid retry or lease configuration")
        self.inventory = inventory
        self.clock = clock
        self.max_attempts = max_attempts
        self.lease_seconds = lease_seconds
        with closing(inventory.connect()) as db, db:
            db.executescript("""
                CREATE TABLE IF NOT EXISTS classification_queue (
                    reel_url TEXT PRIMARY KEY REFERENCES reels(url),
                    status TEXT NOT NULL CHECK(status IN ('queued','processing','completed','failed')),
                    priority INTEGER NOT NULL,
                    attempts INTEGER NOT NULL DEFAULT 0,
                    available_at REAL NOT NULL,
                    lease_until REAL,
                    token TEXT,
                    last_error TEXT
                );
                CREATE INDEX IF NOT EXISTS classification_queue_ready
                ON classification_queue(status,priority,available_at);
            """)

    def _enqueue(self, db, url, priority):
        return db.execute("""
            INSERT INTO classification_queue(reel_url,status,priority,available_at)
            VALUES (?,'queued',?,?)
            ON CONFLICT(reel_url) DO UPDATE SET priority=MAX(priority,excluded.priority)
            WHERE status='queued'
        """, (url, priority, self.clock())).rowcount

    def request(self, url):
        """Explicit requests get priority, without duplicating existing jobs."""
        url = canonical_reel_url(url)
        with closing(self.inventory.connect()) as db, db:
            self._enqueue(db, url, 100)

    def discover(self, limit=20, rng=None):
        """Schedule only a bounded sample; unscheduled inventory stays deferred."""
        with closing(self.inventory.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            rows = db.execute("""
                SELECT metadata FROM reels WHERE NOT EXISTS
                (SELECT 1 FROM classification_queue q WHERE q.reel_url=reels.url)
                ORDER BY url
            """)
            selected = sample_reels([decode_reel(row[0]) for row in rows], limit, rng, datetime.fromtimestamp(self.clock(), timezone.utc))
            for reel in selected:
                self._enqueue(db, reel.url, 10)
            return [reel.url for reel in selected]

    def claim(self):
        now = self.clock()
        with closing(self.inventory.connect()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            db.execute("""
                UPDATE classification_queue SET
                    status=CASE WHEN attempts>=? THEN 'failed' ELSE 'queued' END,
                    token=NULL, lease_until=NULL, available_at=?, last_error='Lease expired'
                WHERE status='processing' AND lease_until<=?
            """, (self.max_attempts, now, now))
            row = db.execute("""
                SELECT reel_url,attempts FROM classification_queue
                WHERE status='queued' AND available_at<=? AND attempts<?
                ORDER BY priority DESC,available_at,reel_url LIMIT 1
            """, (now, self.max_attempts)).fetchone()
            if row is None:
                return None
            token = uuid.uuid4().hex
            db.execute("""
                UPDATE classification_queue SET status='processing',attempts=attempts+1,
                token=?,lease_until=? WHERE reel_url=?
            """, (token, now+self.lease_seconds, row[0]))
            return Claim(row[0], token, row[1]+1)

    def complete(self, claim):
        self._finish(claim, "completed", None, self.clock())

    def fail(self, claim, error):
        terminal = claim.attempts >= self.max_attempts
        self._finish(claim, "failed" if terminal else "queued", str(error)[:500],
                     self.clock()+min(3600, 30*2**min(claim.attempts-1, 7)))

    def _finish(self, claim, status, error, available):
        with closing(self.inventory.connect()) as db, db:
            if db.execute("""
                UPDATE classification_queue SET status=?,last_error=?,available_at=?,
                token=NULL,lease_until=NULL
                WHERE reel_url=? AND token=? AND status='processing' AND lease_until>?
            """, (status,error,available,claim.url,claim.token,self.clock())).rowcount != 1:
                raise ValueError("Claim expired or no longer owned")

    def retry(self, url):
        with closing(self.inventory.connect()) as db, db:
            return db.execute("""
                UPDATE classification_queue SET status='queued',attempts=0,priority=100,
                available_at=?,last_error=NULL WHERE reel_url=? AND status='failed'
            """, (self.clock(),canonical_reel_url(url))).rowcount == 1

    def stats(self):
        with closing(self.inventory.connect()) as db:
            result = dict.fromkeys(("queued","processing","completed","failed","deferred"),0)
            result.update(dict(db.execute("SELECT status,COUNT(*) FROM classification_queue GROUP BY status")))
            result["deferred"] = db.execute("""
                SELECT COUNT(*) FROM reels WHERE NOT EXISTS
                (SELECT 1 FROM classification_queue q WHERE q.reel_url=reels.url)
            """).fetchone()[0]
            return result
