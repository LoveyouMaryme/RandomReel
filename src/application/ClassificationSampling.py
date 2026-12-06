"""Cheap, non-authoritative screening followed by diverse random sampling."""
from datetime import datetime, timezone, timedelta
import random
import re
from collections import defaultdict

ACTION_WORDS = {"make", "build", "cook", "bake", "learn", "practice", "tutorial",
                "recipe", "diy", "workout", "how", "faire", "recette", "apprendre"}


def _diverse(reels, limit, rng):
    if type(limit) is not int or limit < 0:
        raise ValueError("Limit must be a nonnegative integer")
    rng = rng if rng is not None else random.Random()
    pools = defaultdict(list)
    seen = set()
    for reel in reels:
        if reel.url in seen:
            continue
        seen.add(reel.url)
        words = set(re.findall(r"\w+", " ".join((reel.title, reel.description, *reel.hashtags)).casefold()))
        # Sparse metadata is deferred, not rejected.
        if len(words) < 3:
            continue
        group = rng.choice(sorted(reel.collections or reel.hashtags or ("uncategorized",)))
        pools[group].append((bool(words & ACTION_WORDS), reel))
    for pool in pools.values():
        rng.shuffle(pool)
        pool.sort(key=lambda item: item[0])
    selected = []
    while pools and len(selected) < limit:
        groups = list(pools)
        rng.shuffle(groups)
        for group in groups:
            if len(selected) == limit:
                break
            selected.append(pools[group].pop()[1])
            if not pools[group]:
                del pools[group]
    return selected

def sample_reels(reels, limit=20, rng=None, now=None):
    if type(limit) is not int or limit < 0:
        raise ValueError("Limit must be a nonnegative integer")
    rng = rng if rng is not None else random.Random()
    now = now or datetime.now(timezone.utc)
    eligible = _diverse(reels, len(reels), rng)
    def saved(reel):
        date = reel.created_at
        return date.replace(tzinfo=timezone.utc) if date and date.tzinfo is None else date
    dated = sorted((r for r in eligible if saved(r) is not None),
                   key=lambda r: saved(r), reverse=True)
    recent = [r for r in dated if saved(r) >= now - timedelta(days=30)]
    target = (limit * 8 + 5) // 10
    recent_ids = {r.url for r in recent}
    # Expand only as far as necessary to fill the recent quota.
    for reel in dated:
        if len(recent) >= target:
            break
        if reel.url not in recent_ids:
            recent.append(reel)
            recent_ids.add(reel.url)
    older = [r for r in eligible if r.url not in recent_ids]
    chosen = _diverse(recent, target, rng) + _diverse(older, limit-target, rng)
    ids = {r.url for r in chosen}
    chosen += _diverse([r for r in eligible if r.url not in ids], limit-len(chosen), rng)
    return chosen
