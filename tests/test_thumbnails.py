from types import SimpleNamespace
from src.thumbnails import ThumbnailCache, allowed, image_type

def test_recover_and_cache(tmp_path):
    cache = ThumbnailCache(tmp_path / "test.db")
    reel = SimpleNamespace(url="https://www.instagram.com/reel/abc/", thumbnail_url="https://cdninstagram.com/expired")
    def fetch(url, limit):
        if url.endswith("expired"):
            raise OSError("expired")
        if url == reel.url:
            return b'<meta property="og:image" content="https://cdninstagram.com/new">'
        return b"\xff\xd8\xfftest"
    assert cache.retrieve(reel, fetch) == "recovered"
    assert cache.retrieve(reel, lambda *_: None) == "cached"
    assert image_type(cache.existing(reel.url).read_bytes()) == "jpeg"

def test_allowed_hosts():
    assert allowed("https://s.cdninstagram.com/a")
    assert not allowed("https://cdninstagram.com.evil.example/a")
    assert not allowed("http://instagram.com/a")
