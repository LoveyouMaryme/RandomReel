from typing import Protocol
from src.domain.Reel import Reel

class ReelSource(Protocol):
    def get_saved_reels(self, collections: set[str]) -> list[Reel]: ...
