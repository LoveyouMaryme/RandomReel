from src.domain.Reel import Reel
from src.domain.MissionClassification import MissionClassification, MissionIdentity, ContentKind
from src.infrastructure.SQLiteInventory import SQLiteInventory
from src.infrastructure.SQLiteMissionClassifications import SQLiteMissionClassifications
from src.application.ReviewedExamples import retrieve_examples

def test_only_reviewed_groups(tmp_path):
    inv=SQLiteInventory(tmp_path/"db.sqlite")
    url="https://www.instagram.com/reel/Test/"
    inv.upsert([Reel("", "", "Bake bread", url)])
    store=SQLiteMissionClassifications(inv)
    c=MissionClassification(MissionIdentity(ContentKind.ACTIONABLE,objective="Bake bread"))
    pid=store.predict(url,"fake",c)
    assert retrieve_examples(inv,{"description":"Bake bread"}) == []
    store.review(pid,"identity",c)
    examples=retrieve_examples(inv,{"description":"Bake bread"})
    assert len(examples)==1
    assert set(examples[0]["validated"])=={"identity"}
    assert retrieve_examples(inv,{"description":"volleyball"})==[]
