from dataclasses import dataclass
from datetime import datetime

@dataclass(frozen=True)
class Reel:
    creator: str
    title: str
    description: str
    url: str
    created_at: datetime | None = None
    thumbnail_url: str | None = None
    hashtags: tuple[str, ...] = ()
    collections: tuple[str, ...] = ()
