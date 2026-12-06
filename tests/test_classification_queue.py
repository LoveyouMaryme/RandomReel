import random
import pytest
from src.domain.Reel import Reel
from src.infrastructure.SQLiteInventory import SQLiteInventory
from src.infrastructure.SQLiteClassificationQueue import SQLiteClassificationQueue


def setup_queue(tmp_path):
    inventory = SQLiteInventory(tmp_path / "inventory.db")
    reels = [Reel("", "", "Learn how to bake bread", f"https://www.instagram.com/reel/R{i}/",
                  collections=("food" if i < 5 else "craft",)) for i in range(10)]
    reels.append(Reel("", "", "", "https://www.instagram.com/reel/Sparse/"))
    inventory.upsert(reels)
    now = [100.]
    return SQLiteClassificationQueue(inventory, clock=lambda: now[0], lease_seconds=10), reels, now


def test_discovery_diversity_and_deferred(tmp_path):
    q, reels, _ = setup_queue(tmp_path)
    chosen = q.discover(2, random.Random(4))
    assert len(chosen) == 2
    assert len({r.collections for r in reels if r.url in chosen}) == 2
    assert not set(chosen) & set(q.discover(2, random.Random(4)))
    assert q.stats()["deferred"] == 7


def test_priority_and_duplicate(tmp_path):
    q, reels, _ = setup_queue(tmp_path)
    q.discover(3)
    q.request(reels[-1].url)
    q.request(reels[-1].url)
    claim = q.claim()
    assert claim.url == reels[-1].url
    q.complete(claim)
    q.request(claim.url)
    assert q.stats()["completed"] == 1
    assert q.stats()["queued"] == 3


def test_retry_and_stale_claim(tmp_path):
    q, reels, now = setup_queue(tmp_path)
    q.request(reels[0].url)
    first = q.claim()
    now[0] += 11
    second = q.claim()
    assert second.attempts == 2
    with pytest.raises(ValueError):
        q.complete(first)
    q.fail(second, "temporary")
    assert q.claim() is None
    now[0] += 61
    third = q.claim()
    q.fail(third, "terminal")
    assert q.stats()["failed"] == 1
    assert q.retry(third.url)
    assert q.claim().attempts == 1
