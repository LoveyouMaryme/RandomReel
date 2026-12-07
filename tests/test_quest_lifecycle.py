import pytest
from src.domain.Reel import Reel
from src.domain.MissionClassification import MissionClassification,MissionIdentity,MissionRequirements,ContentKind,SafetyStatus
from src.infrastructure.SQLiteInventory import SQLiteInventory
from src.infrastructure.SQLiteMissionClassifications import SQLiteMissionClassifications
from src.infrastructure.SQLiteRoulette import Roulette
from src.infrastructure.SQLiteQuestLifecycle import QuestLifecycle

def test_completion_recovery_and_history(tmp_path):
    inv=SQLiteInventory(tmp_path/"game.db")
    store=SQLiteMissionClassifications(inv)
    for i in range(6):
        url=f"https://www.instagram.com/reel/Life{i}/"
        inv.upsert([Reel("","","",url)])
        store.predict(url,"fake",MissionClassification(MissionIdentity(ContentKind.ACTIONABLE,objective="Practice"),MissionRequirements(safety=SafetyStatus.CLEAR)))
    r=Roulette(inv)
    lifecycle=QuestLifecycle(inv)
    r.draw()
    r.refuse()
    ids=set()
    for outcome in ("success","partial","failed"):
        r.draw()
        q=r.accept()["quest_id"]
        assert q not in ids
        ids.add(q)
        with pytest.raises(ValueError):
            lifecycle.complete(q,outcome=outcome,after_video="after",reflection="reflection",lessons="lesson")
        lifecycle.start(q,before_video="before",initial_ability="beginner",expectations="learn",plan="practice")
        result=lifecycle.complete(q,outcome=outcome,after_video="after",reflection="reflection",lessons="lesson")
        with pytest.raises(ValueError):
            lifecycle.complete(q,outcome=outcome,after_video="after",reflection="reflection",lessons="lesson")
        assert not r.active()
    assert result["refusal_points_earned"]==1
    assert r.refusal_balance()["balance"]==3
    assert len(lifecycle.history())==3
