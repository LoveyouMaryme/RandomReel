from src.application.AIClassification import repair_prediction

def test_repair_is_nonmutating_and_preserves_safety():
    original={"progression":{"primary_attribute":"manual","secondary_attributes":["manual","creative","creative"]},"requirements":{"cost":{"minimum":1,"maximum":2},"currency":None,"safety":"unknown"}}
    repaired=repair_prediction(original)
    assert repaired["progression"]["secondary_attributes"]==["creative"]
    assert repaired["requirements"]["cost"] is None
    assert repaired["requirements"]["safety"]=="unknown"
    assert original["requirements"]["cost"] is not None
