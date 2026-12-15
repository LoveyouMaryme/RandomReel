"""Best-effort public thumbnail retrieval; no credentials or video downloads."""
import argparse
import hashlib
import os
import time
from html.parser import HTMLParser
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.parse import urlsplit
from urllib.request import Request, build_opener, HTTPRedirectHandler
from src.infrastructure.SQLiteInventory import SQLiteInventory

MAX_IMAGE = 5 * 1024 * 1024
MAX_PAGE = 2 * 1024 * 1024

def allowed(url):
    p = urlsplit(url)
    host = p.hostname or ""
    return p.scheme == "https" and not p.username and not p.password and p.port in (None, 443) and any(
        host == d or host.endswith("." + d) for d in ("instagram.com", "cdninstagram.com", "fbcdn.net")
    )

class SafeRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not allowed(newurl):
            raise ValueError("Unapproved redirect")
        return super().redirect_request(req, fp, code, msg, headers, newurl)

def fetch(url, limit):
    if not allowed(url):
        raise ValueError("Unapproved URL")
    with build_opener(SafeRedirect()).open(Request(url, headers={"User-Agent": "RandomReel/1.0", "Accept": "*/*"}), timeout=12) as response:
        data = response.read(limit + 1)
        if len(data) > limit:
            raise ValueError("Response too large")
        return data

class Preview(HTMLParser):
    def __init__(self):
        super().__init__()
        self.image = None
    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta" and a.get("property") == "og:image" and a.get("content"):
            self.image = a["content"]

def image_type(data):
    if data.startswith(b"\xff\xd8\xff"):
        return "jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    raise ValueError("Not a supported image")

class ThumbnailCache:
    def __init__(self, db_path):
        self.root = Path(str(db_path) + ".thumbnails")
    def key(self, url):
        return hashlib.sha256(url.encode()).hexdigest()
    def existing(self, url):
        p = self.root / self.key(url)
        return p if p.is_file() else None
    def retrieve(self, reel, fetcher=fetch):
        if self.existing(reel.url):
            return "cached"
        def save(url):
            data = fetcher(url, MAX_IMAGE)
            image_type(data)
            self.root.mkdir(parents=True, exist_ok=True)
            with NamedTemporaryFile(dir=self.root, delete=False) as f:
                tmp = f.name
                f.write(data)
            try:
                os.replace(tmp, self.root / self.key(reel.url))
            finally:
                Path(tmp).unlink(missing_ok=True)
        if reel.thumbnail_url:
            try:
                save(reel.thumbnail_url)
                return "downloaded"
            except (OSError, ValueError):
                pass
        try:
            parser = Preview()
            parser.feed(fetcher(reel.url, MAX_PAGE).decode("utf-8", errors="replace"))
            if parser.image:
                save(parser.image)
                return "recovered"
        except (OSError, ValueError):
            pass
        return "unavailable"

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--db", default="data/inventory.db")
    p.add_argument("--limit", type=int, default=20)
    p.add_argument("--audit", action="store_true")
    args = p.parse_args()
    reels = SQLiteInventory(args.db).list_reels()
    cache = ThumbnailCache(args.db)
    print(f"Total: {len(reels)} | With URL: {sum(bool(r.thumbnail_url) for r in reels)} | Cached: {sum(bool(cache.existing(r.url)) for r in reels)}", flush=True)
    if args.audit:
        return
    pending = [r for r in reels if not cache.existing(r.url)][:max(0,args.limit)]
    counts = {}
    for i, reel in enumerate(pending, 1):
        status = cache.retrieve(reel)
        counts[status] = counts.get(status, 0) + 1
        print(f"{i}/{len(pending)}: {status}", flush=True)
        time.sleep(1)
    print(counts)

if __name__ == "__main__":
    main()
