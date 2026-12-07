from contextlib import closing
from src.application.ReviewedExamples import retrieve_examples
from dataclasses import asdict
import json
from src.application.AIClassification import decode_prediction
from src.infrastructure.SQLiteMissionClassifications import SQLiteMissionClassifications
from src.infrastructure.SQLiteTaxonomy import SQLiteTaxonomy


class ClassificationWorker:
    def __init__(self, queue, provider, input_rate=None, output_rate=None):
        self.queue, self.provider = queue, provider
        self.inventory = queue.inventory
        self.taxonomy = SQLiteTaxonomy(self.inventory)
        SQLiteMissionClassifications(self.inventory)
        self.input_rate, self.output_rate = input_rate, output_rate
        with closing(self.inventory.connect()) as db, db:
            db.execute("""CREATE TABLE IF NOT EXISTS classification_raw_responses (id INTEGER PRIMARY KEY, reel_url TEXT NOT NULL REFERENCES reels(url), model TEXT NOT NULL, response TEXT NOT NULL, validation_error TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)""")
            db.execute("""CREATE TABLE IF NOT EXISTS classification_usage (
                id INTEGER PRIMARY KEY, reel_url TEXT NOT NULL REFERENCES reels(url),
                model TEXT NOT NULL, input_tokens INTEGER NOT NULL, output_tokens INTEGER NOT NULL,
                estimated_usd REAL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )""")

    def run_one(self):
        claim = self.queue.claim()
        if claim is None:
            return None
        raw_id = None
        try:
            with closing(self.inventory.connect()) as db:
                raw = db.execute("SELECT metadata FROM reels WHERE url=?", (claim.url,)).fetchone()[0]
            metadata = json.loads(raw)
            # Do not send personal collection names or saved timestamps.
            supplied = {k: metadata[k] for k in ("title", "description", "hashtags")}
            labels = [r for r in self.taxonomy.list_labels() if r["status"] in ("approved", "provisional")]
            supplied['reviewed_examples'] = retrieve_examples(self.inventory, supplied)
            result = self.provider.classify(supplied, labels)
            cost = None
            if self.input_rate is not None and self.output_rate is not None:
                cost = (result.input_tokens*self.input_rate + result.output_tokens*self.output_rate)/1_000_000
            with closing(self.inventory.connect()) as db, db:
                db.execute("INSERT INTO classification_usage(reel_url,model,input_tokens,output_tokens,estimated_usd) VALUES (?,?,?,?,?)",
                           (claim.url,result.model,result.input_tokens,result.output_tokens,cost))
                raw_id = db.execute("INSERT INTO classification_raw_responses(reel_url,model,response) VALUES (?,?,?)",(claim.url,result.model,json.dumps(result.data,ensure_ascii=False))).lastrowid
            classification = decode_prediction(result.data, self.taxonomy)
            with closing(self.inventory.connect()) as db, db:
                db.execute("BEGIN IMMEDIATE")
                if db.execute("""UPDATE classification_queue SET status='completed',token=NULL,lease_until=NULL,last_error=NULL
                    WHERE reel_url=? AND token=? AND status='processing' AND lease_until>?""",
                    (claim.url,claim.token,self.queue.clock())).rowcount != 1:
                    raise ValueError("Expired claim")
                db.execute("INSERT INTO mission_predictions(reel_url,model,input_metadata,prediction) VALUES (?,?,?,?)",
                           (claim.url,result.model,raw,json.dumps(asdict(classification),ensure_ascii=False)))
            return "completed"
        except Exception as exc:
            # Do not persist raw provider errors, which can contain private metadata.
            safe_errors = {"Invalid nonnegative range","Difficulty must be an integer from 1 to 5","Cost requires a currency","Active time cannot exceed total time","Primary attribute cannot also be secondary","Invalid confidence","Label was rejected","Unknown or rejected label","Subcategory requires an active category","Expired claim"}
            detail = str(exc) if str(exc) in safe_errors else type(exc).__name__
            if raw_id is not None:
                with closing(self.inventory.connect()) as db, db:
                    db.execute("UPDATE classification_raw_responses SET validation_error=? WHERE id=?", (detail,raw_id))
            try:
                self.queue.fail(claim, detail)
            except ValueError:
                return "expired"
            return "failed"
