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


def test_abandonment_cost_and_cooldown(tmp_path):
    inv=SQLiteInventory(tmp_path/"abandon.db")
    store=SQLiteMissionClassifications(inv)
    for i in range(8):
        url=f"https://www.instagram.com/reel/Abandon{i}/"
        inv.upsert([Reel("","","",url)])
        store.predict(url,"fake",MissionClassification(MissionIdentity(ContentKind.ACTIONABLE,objective="Practice"),MissionRequirements(safety=SafetyStatus.CLEAR)))
    r=Roulette(inv)
    lifecycle=QuestLifecycle(inv)
    for expected in (2,1,0):
        r.draw()
        q=r.accept()["quest_id"]
        result=lifecycle.abandon(q)
        assert result["refusal_points_spent"]==1
        assert r.refusal_balance()["balance"]==expected
        assert result["cooldown_until"] is None
    for _ in range(3):
        q=r.draw()["quest_id"]
        assert lifecycle.abandon(q)["cooldown_until"] is not None
    assert len(r.cooldowns())==3
    assert r.refusal_balance()["completion_progress"]==0
    with pytest.raises(ValueError):
        r.draw()
    with inv.connect() as db:
        db.execute("UPDATE quest_slot_cooldowns SET expires_at=datetime('now','-1 second')")
    assert r.draw()["assigned"]
    assert all(a["outcome"]=="abandoned" for a in lifecycle.history())


def test_audio_journal_and_optional_transcription(tmp_path):
    inv=SQLiteInventory(tmp_path/"audio.db")
    store=SQLiteMissionClassifications(inv)
    url="https://www.instagram.com/reel/Audio1/"
    inv.upsert([Reel("","","",url)])
    store.predict(url,"fake",MissionClassification(MissionIdentity(ContentKind.ACTIONABLE,objective="Practice"),MissionRequirements(safety=SafetyStatus.CLEAR)))
    r=Roulette(inv)
    lifecycle=QuestLifecycle(inv)
    r.draw()
    q=r.accept()["quest_id"]
    lifecycle.start(q,recording="before.m4a",kind="audio")
    with pytest.raises(ValueError):
        lifecycle.complete(q,outcome="success",recording="after.mp4")
    lifecycle.complete(q,outcome="success",recording="after.mp4",transcribe=True,perceived_difficulty=3,independence="guided")
    row=lifecycle.history()[0]
    assert row["before_kind"]=="audio"
    assert row["before_transcription"]==0
    assert row["after_transcription"]==1
    assert row["reflection"]==""
    assert row["perceived_difficulty"]==3


def test_persistent_progression(tmp_path):
    inv=SQLiteInventory(tmp_path/"progress.db")
    store=SQLiteMissionClassifications(inv)
    url="https://www.instagram.com/reel/Progress1/"
    inv.upsert([Reel("","","",url)])
    store.predict(url,"fake",MissionClassification(MissionIdentity(ContentKind.ACTIONABLE,objective="Practice"),MissionRequirements(safety=SafetyStatus.CLEAR)))
    r=Roulette(inv)
    lifecycle=QuestLifecycle(inv)
    r.draw()
    q=r.accept()["quest_id"]
    lifecycle.start(q,recording="before",kind="audio")
    result=lifecycle.complete(q,outcome="success",recording="after",perceived_difficulty=3,independence="guided")
    assert result["reward"]["xp"]==100
    assert QuestLifecycle(inv).progression.profile()["xp"]==100
    assert QuestLifecycle(inv).progression.profile()["level"]==2
    assert lifecycle.progression.capacity(5)==4
    assert lifecycle.progression.capacity(50)==8
