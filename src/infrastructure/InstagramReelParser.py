import json
import re
from dataclasses import replace
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit
from zipfile import ZipFile

from src.domain.Reel import Reel


def clean(value):
    if not isinstance(value, str):
        return ""
    try:
        return value.encode("latin1").decode("utf8")
    except (UnicodeEncodeError, UnicodeDecodeError):
        return value


def fields(nodes):
    return {n["label"]: clean(n.get("value", n.get("href", "")))
            for n in nodes if "label" in n}


def group(nodes, title):
    return next((n.get("dict", []) for n in nodes if n.get("title") == title), [])


def parse_reel(nodes, timestamp=None, collection=None):
    f = fields(nodes)
    u = urlsplit(f.get("URL", ""))
    if u.scheme not in ("https", "http") or u.hostname not in ("instagram.com", "www.instagram.com"):
        return None
    match = re.fullmatch(r"/reels?/([A-Za-z0-9_-]+)/?", u.path)
    if not match:
        return None
    owner = group(nodes, "Owner")
    tags = tuple(dict.fromkeys(t for n in group(nodes, "Hashtags")
                               if (t := fields(n.get("dict", [])).get("Name"))))
    creator = fields(owner[0].get("dict", [])) if owner else {}
    return Reel(creator.get("Username") or creator.get("Name", ""),
                f.get("Title", ""), f.get("Caption", ""),
                "https://www.instagram.com/reel/" + match[1] + "/",
                datetime.fromtimestamp(timestamp, timezone.utc) if timestamp is not None else None,
                hashtags=tags, collections=(collection,) if collection else ())


class InstagramBot:
    def __init__(self, path):
        self.path = Path(path)

    def _read(self):
        if self.path.suffix.lower() == ".zip":
            with ZipFile(self.path) as archive:
                return [json.loads(archive.read(n)) for n in archive.namelist()
                        if Path(n).name in ("saved_posts.json", "saved_collections.json")]
        return [json.loads(self.path.read_text(encoding="utf-8"))]

    def _inventory(self):
        reels = {}
        names = set()
        def add(reel):
            if reel is None:
                return
            old = reels.get(reel.url)
            if old:
                reel = replace(old, creator=old.creator or reel.creator,
                               title=old.title or reel.title,
                               description=old.description or reel.description,
                               created_at=old.created_at or reel.created_at,
                               hashtags=tuple(sorted(set(old.hashtags + reel.hashtags))),
                               collections=tuple(sorted(set(old.collections + reel.collections))))
            reels[reel.url] = reel
        for records in self._read():
            if not isinstance(records, list):
                raise ValueError("Expected an Instagram export list")
            for record in records:
                nodes = record.get("label_values", [])
                name = fields(nodes).get("Name")
                if name and any(n.get("title") == "Media" for n in nodes):
                    names.add(name)
                    for entry in group(nodes, "Media"):
                        add(parse_reel(entry.get("dict", []), collection=name))
                else:
                    add(parse_reel(nodes, record.get("timestamp")))
        return reels, names

    def list_collections(self):
        return sorted(self._inventory()[1])

    def get_saved_reels(self, collections):
        reels, names = self._inventory()
        unknown = set(collections) - names
        if unknown:
            raise ValueError("Unknown collections: " + ", ".join(sorted(unknown)))
        return [r for r in reels.values() if set(r.collections) & set(collections)]
