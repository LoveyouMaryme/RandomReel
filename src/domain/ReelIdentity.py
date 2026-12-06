import re
from urllib.parse import urlsplit


def canonical_reel_url(value: str) -> str:
    """Normalize direct Instagram Reel links without changing shortcode case."""
    u = urlsplit(value.strip())
    if (u.scheme not in ("http", "https")
            or u.hostname not in ("instagram.com", "www.instagram.com", "m.instagram.com")
            or u.username is not None or u.password is not None
            or u.port not in (None, 80, 443)):
        raise ValueError("Expected a direct Instagram Reel URL")
    match = re.fullmatch(r"/reels?/([A-Za-z0-9_-]+)/?", u.path)
    if not match:
        raise ValueError("Expected a direct Instagram Reel URL")
    return f"https://www.instagram.com/reel/{match[1]}/"
