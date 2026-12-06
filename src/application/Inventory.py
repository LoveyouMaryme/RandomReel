from typing import Protocol
from src.domain.Reel import Reel
from src.domain.Classification import Classification


class Inventory(Protocol):
    def upsert(self, reels: list[Reel]) -> int: ...
    def list_reels(self) -> list[Reel]: ...
    def record_prediction(self, url: str, label: Classification, model: str) -> int: ...
    def record_review(self, prediction_id: int, label: Classification) -> int: ...


class Classifier(Protocol):
    def classify(self, reel: Reel) -> Classification: ...


def import_collection(source, inventory: Inventory, collections: set[str]) -> int:
    return inventory.upsert(source.get_saved_reels(collections))


def classify_reel(reel: Reel, inventory: Inventory, classifier: Classifier, model: str) -> int:
    return inventory.record_prediction(reel.url, classifier.classify(reel), model)
