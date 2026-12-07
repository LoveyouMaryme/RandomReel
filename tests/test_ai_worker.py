from src.domain.Reel import Reel
from src.application.AIClassification import AIResult
from src.infrastructure.SQLiteInventory import SQLiteInventory
from src.infrastructure.SQLiteClassificationQueue import SQLiteClassificationQueue
from src.infrastructure.ClassificationWorker import ClassificationWorker


class FakeProvider:
    def classify(self, metadata, labels):
        assert "collections" not in metadata
        return AIResult({"identity":{"kind":"actionable","objective":"Bake bread","category":"Cooking"},
                         "requirements":{"safety":"clear","difficulty":2},
                         "progression":{"skills":["Baking"],"primary_attribute":"manual"}},
                        "fake",100,50)


def test_worker(tmp_path):
    inventory = SQLiteInventory(tmp_path/"inventory.db")
    url = "https://www.instagram.com/reel/Test/"
    inventory.upsert([Reel("", "", "Bake bread", url)])
    queue = SQLiteClassificationQueue(inventory)
    queue.request(url)
    worker = ClassificationWorker(queue,FakeProvider(),1,2)
    assert worker.run_one() == "completed"
    assert worker.run_one() is None
    with inventory.connect() as db:
        assert db.execute("SELECT COUNT(*) FROM mission_predictions").fetchone()[0] == 1
        assert db.execute("SELECT estimated_usd FROM classification_usage").fetchone()[0] == .0002
    assert queue.stats()["completed"] == 1
