from dataclasses import replace
import pytest
from src.domain.Reel import Reel
from src.domain.Classification import Classification, Actionability, Attribute
from src.infrastructure.SQLiteInventory import SQLiteInventory
from src.application.Inventory import classify_reel


def test_incremental_import(tmp_path):
    path = tmp_path / "inventory.db"
    db = SQLiteInventory(path)
    reel = Reel("maker", "", "Make a hat", "https://www.instagram.com/reel/Example/", collections=("Try",))
    assert db.upsert([reel]) == 1
    assert db.upsert([replace(reel, collections=("Craft",), description="")]) == 0
    saved = SQLiteInventory(path).list_reels()
    assert len(saved) == 1
    assert saved[0].description == "Make a hat"
    assert saved[0].collections == ("Craft", "Try")


def test_feedback_preserves_prediction(tmp_path):
    db = SQLiteInventory(tmp_path / "inventory.db")
    reel = Reel("maker", "", "Make a hat", "https://www.instagram.com/reel/Example/")
    db.upsert([reel])
    predicted = Classification(Actionability.ACTIONABLE, "Make a hat", attributes=(Attribute.CREATIVE,), confidence=.7)
    class FakeClassifier:
        def classify(self, reel):
            return predicted
    pid = classify_reel(reel, db, FakeClassifier(), "fake-v1")
    assert db.training_examples() == []
    db.record_review(pid, replace(predicted, attributes=(Attribute.MANUAL,), confidence=None))
    db.record_review(pid, replace(predicted, attributes=(Attribute.MANUAL, Attribute.CREATIVE), confidence=None))
    db.upsert([replace(reel, description="Updated")])
    examples = db.training_examples()
    assert len(examples) == 1
    assert examples[0]["prediction"]["attributes"] == ["creative"]
    assert examples[0]["validated"]["attributes"] == ["manual", "creative"]
    assert examples[0]["input"]["description"] == "Make a hat"


def test_invalid_classification():
    with pytest.raises(ValueError):
        Classification(Actionability.ACTIONABLE)
    with pytest.raises(ValueError):
        Classification(Actionability.UNCERTAIN, confidence=1.1)
