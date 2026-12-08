import pytest
from src.domain.Progression import ProgressionRules

def test_rewards_and_levels():
    rules=ProgressionRules()
    assert [rules.reward(x) for x in ("success","partial","failed","abandoned")]==[100,75,50,0]
    assert [rules.level(x) for x in (0,99,100,399,400,900)]==[1,1,2,2,3,4]
    with pytest.raises(ValueError):
        rules.reward("unknown")
    with pytest.raises(ValueError):
        rules.level(-1)


def test_contextual_rewards_are_bounded():
    rules=ProgressionRules()
    assert rules.reward("success",difficulty=4)>rules.reward("success",difficulty=2)
    assert rules.reward("success",difficulty=2,personal_difficulty=4)==130
    assert rules.reward("success",difficulty=2,personal_difficulty=1)==100
    assert rules.reward("success",active_minutes=10000,estimated_minutes=60)==125
    assert rules.reward("success",active_minutes=10000)==100
    assert rules.reward("abandoned",difficulty=5,active_minutes=120,estimated_minutes=120)==0
    with pytest.raises(ValueError):
        rules.reward("success",difficulty=6)
