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
    assert r.refusal_balance()["balance"] == 0
    for _ in range(2):
        r=Roulette(inv,random.Random(1))
        assert r.draw()["assigned"]
        assert r.refusal_balance()["balance"] == 0
    assert len(r.active())==3
    with pytest.raises(ValueError):
        r.draw()


def test_removal_and_refusal_history(tmp_path):
    inv=SQLiteInventory(tmp_path/"game.db")
    store=SQLiteMissionClassifications(inv)
    urls=[f"https://www.instagram.com/reel/Remove{i}/" for i in range(6)]
    for url in urls:
        inv.upsert([Reel("","","",url)])
        store.predict(url,"fake",MissionClassification(MissionIdentity(ContentKind.ACTIONABLE,objective="Practice"),MissionRequirements(safety=SafetyStatus.CLEAR)))
    r=Roulette(inv,random.Random(1))
    r.remove_from_inventory(urls[0])
    offer=r.draw()
    assert offer["url"]!=urls[0]
    assert offer["refusals_remaining"]==3
    r.refuse(remove=True)
    second=r.draw()
    assert second["url"] not in (urls[0],offer["url"])
    assert second["refusals_remaining"]==2
    r.refuse()
    with inv.connect() as db:
        assert db.execute("SELECT refusals,removed FROM roulette_preferences WHERE reel_url=?",(offer["url"],)).fetchone()==(1,1)
        assert db.execute("SELECT refusals,removed FROM roulette_preferences WHERE reel_url=?",(second["url"],)).fetchone()==(1,0)
