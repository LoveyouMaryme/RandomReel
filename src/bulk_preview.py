import os,json,html
from pathlib import Path
from collections import Counter
from contextlib import closing
from src.infrastructure.InstagramReelParser import InstagramBot
from src.infrastructure.SQLiteInventory import SQLiteInventory
from src.infrastructure.SQLiteClassificationQueue import SQLiteClassificationQueue
from src.infrastructure.ClassificationWorker import ClassificationWorker
from src.infrastructure.OpenAIClassificationProvider import OpenAIClassificationProvider

def main():
    inv=SQLiteInventory("bulk.db")
    reels=InstagramBot("bulk-source.json").get_saved_reels({"DO IT"})
    if not reels:
        raise ValueError("Collection empty")
    inv.upsert(reels)
    queue=SQLiteClassificationQueue(inv,max_attempts=1)
    for reel in reels:
        queue.request(reel.url)
    provider=OpenAIClassificationProvider(os.environ["OPENAI_API_KEY"],os.environ["OPENAI_MODEL"])
    worker=ClassificationWorker(queue,provider,0.10,0.50)
    def report():
        with closing(inv.connect()) as db:
            usage=db.execute("SELECT COALESCE(SUM(input_tokens),0),COALESCE(SUM(output_tokens),0),COALESCE(SUM(estimated_usd),0) FROM classification_usage").fetchone()
            rows=[{"url":u,**json.loads(p)} for u,p in db.execute("SELECT reel_url,prediction FROM mission_predictions")]
            labels=[dict(zip(("id","kind","name","status"),r)) for r in db.execute("SELECT id,kind,name,status FROM taxonomy_labels")]
            failures=[dict(zip(("url","error"),r)) for r in db.execute("SELECT reel_url,last_error FROM classification_queue WHERE status='failed'")]
        summary={"inventory":len(reels),"queue":queue.stats(),"input_tokens":usage[0],"output_tokens":usage[1],"estimated_usd":usage[2],"kind":dict(Counter(r["identity"]["kind"] for r in rows)),"difficulty":dict(Counter(str(r["requirements"]["difficulty"]) for r in rows)),"attribute":dict(Counter(str(r["progression"]["primary_attribute"]) for r in rows)),"safety":dict(Counter(r["requirements"]["safety"] for r in rows)),"eligible":sum(r["identity"]["kind"]=="actionable" and bool((r["identity"]["objective"] or "").strip()) and r["requirements"]["safety"]=="clear" for r in rows)}
        data={"summary":summary,"predictions":rows,"taxonomy":labels,"failures":failures}
        Path("bulk-report.json").write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding="utf-8")
        Path("bulk-report.html").write_text('<!doctype html><meta charset="utf-8"><title>Bulk classification</title><style>body{font:16px system-ui;max-width:900px;margin:auto;padding:20px}pre{white-space:pre-wrap;overflow-wrap:anywhere}</style><h1>Bulk classification</h1><pre>'+html.escape(json.dumps(summary,indent=2))+'</pre>'+''.join('<details><summary>'+html.escape(r["identity"]["name"] or r["url"])+'</summary><pre>'+html.escape(json.dumps(r,ensure_ascii=False,indent=2))+'</pre></details>' for r in rows),encoding="utf-8")
        return usage[2]
    budget=float(os.environ.get("BULK_BUDGET","0.30"))
    for i in range(len(reels)):
        if report()>=budget:
            break
        if worker.run_one() is None:
            break
        print(f"Processed {i+1}/{len(reels)}",flush=True)
    report()

if __name__=="__main__":
    main()
