from src.domain.Mastery import Mastery, personalized_difficulty

def test_mastery_requires_repeated_evidence():
    m=Mastery()
    assert personalized_difficulty(3,[m])==3
    for _ in range(10):
        m=m.observe("success",5,"independent")
    assert m.score>0.7
    assert personalized_difficulty(3,[m])==2
    assert personalized_difficulty(3,[m,Mastery()])==3
    assert m.observe("abandoned",3,"guided")==m

def test_struggling_increases_difficulty():
    m=Mastery()
    for _ in range(5):
        m=m.observe("failed",3,"assisted")
    assert personalized_difficulty(3,[m])==4
    assert personalized_difficulty(5,[m])==5
