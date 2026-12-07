import random
import pytest
from src.domain.Reel import Reel
from src.domain.MissionClassification import MissionClassification,MissionIdentity,MissionRequirements,ContentKind,SafetyStatus
from src.infrastructure.SQLiteInventory import SQLiteInventory
from src.infrastructure.SQLiteMissionClassifications import SQLiteMissionClassifications
from src.infrastructure.SQLiteRoulette import Roulette

def test_persistent_refusals_and_slots(tmp_path):
    inv=SQLiteInventory(tmp_path/"game.db")
    store=SQLiteMissionClassifications(inv)
    for i in range(8):
        url=f"https://www.instagram.com/reel/Test{i}/"
        inv.upsert([Reel("","","",url)])
        store.predict(url,"fake",MissionClassification(MissionIdentity(ContentKind.ACTIONABLE,objective="Practice"),MissionRequirements(safety=SafetyStatus.CLEAR)))
    r=Roulette(inv,random.Random(1))
    refused=set()
    for _ in range(3):
        offer=r.draw()
        assert offer["url"] not in refused
        assert r.draw()==offer
        refused.add(offer["url"])
        r.refuse()
        r=Roulette(inv,random.Random(1))
    offer=r.draw()
    assert offer["assigned"] and offer["url"] not in refused
    for _ in range(2):
        r.draw()
        r.accept()
    assert len(r.active())==3
    with pytest.raises(ValueError):
        r.draw()
