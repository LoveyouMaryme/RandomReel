import re
import json
from contextlib import closing

def words(value):
    return set(re.findall(r"\w+", value.casefold()))

def retrieve_examples(inventory, metadata, limit=3):
    query = words(" ".join([metadata.get("title") or "", metadata.get("description") or "", " ".join(metadata.get("hashtags") or [])]))
    candidates = {}
    with closing(inventory.connect()) as db:
        rows = db.execute("""SELECT p.id,p.input_metadata,r.group_name,r.corrected_group
            FROM mission_predictions p JOIN mission_group_reviews r ON p.id=r.prediction_id
            ORDER BY r.id""")
        for pid, raw, group, corrected in rows:
            item = candidates.setdefault(pid, {"metadata":json.loads(raw),"validated":{}})
            item["validated"][group] = json.loads(corrected)
    ranked = []
    for pid,item in candidates.items():
        m = item["metadata"]
        safe = {k:m.get(k) for k in ("title","description","hashtags")}
        terms = words(" ".join([safe["title"] or "",safe["description"] or "", " ".join(safe["hashtags"] or [])]))
        score = len(query & terms)/max(1,len(query | terms))
        if score:
            ranked.append((score,pid,{"metadata":safe,"validated":item["validated"]}))
    return [item for _,_,item in sorted(ranked,key=lambda x:(x[0],x[1]),reverse=True)[:limit]]
