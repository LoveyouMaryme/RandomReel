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
