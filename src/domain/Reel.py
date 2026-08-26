from dataclasses import dataclass
from datetime import datetime

@dataclass
class Reel:
    creator: str
    title: str
    description: str
    url: str
    created_at: datetime
    thumbnail_url = str
    
