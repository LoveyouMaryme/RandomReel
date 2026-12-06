"""Cheap, non-authoritative screening followed by diverse random sampling."""
import random
import re
from collections import defaultdict

ACTION_WORDS = {"make", "build", "cook", "bake", "learn", "practice", "tutorial",
                "recipe", "diy", "workout", "how", "faire", "recette", "apprendre"}


def sample_reels(reels, limit=20, rng=None):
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
