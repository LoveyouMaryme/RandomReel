import json
import os
import html
from dataclasses import asdict
from tempfile import TemporaryDirectory
from pathlib import Path
from src.infrastructure.OpenAIClassificationProvider import OpenAIClassificationProvider
from src.infrastructure.SQLiteInventory import SQLiteInventory
from src.infrastructure.SQLiteTaxonomy import SQLiteTaxonomy
from src.application.AIClassification import decode_prediction

def report(rows):
    cards=[]
    for row in rows:
        data=row.get("data",{})
        title=data.get("identity",{}).get("name") or row["caption"]
        cards.append("<article><h2>"+html.escape(title)+"</h2><p>"+html.escape(row["caption"])+"</p><p>Validation: "+html.escape(row["validation"])+" | Eligible: "+str(row.get("eligible",False))+"</p><p>Tokens: "+str(row["input_tokens"])+" input / "+str(row["output_tokens"])+" output</p><pre>"+html.escape(json.dumps(data,indent=2,ensure_ascii=False))+"</pre></article>")
    total_in=sum(r["input_tokens"] for r in rows)
    total_out=sum(r["output_tokens"] for r in rows)
    rates=[os.getenv("INPUT_RATE"),os.getenv("OUTPUT_RATE")]
    cost="Not configured" if not all(rates) else f"${(total_in*float(rates[0])+total_out*float(rates[1]))/1e6:.6f} USD (estimated)"
    Path("preview.html").write_text('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>AI preview</title><style>body{font:16px system-ui;background:#f4f5f8;color:#202432;max-width:900px;margin:auto;padding:16px}article{background:white;padding:16px;margin:16px 0;border-radius:12px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px}</style><h1>Classification preview</h1><p>'+str(len(rows))+' responses | '+str(total_in)+' input tokens | '+str(total_out)+' output tokens | '+html.escape(cost)+'</p>'+''.join(cards),encoding="utf-8")

def main():
    provider=OpenAIClassificationProvider(os.environ["OPENAI_API_KEY"],os.environ["OPENAI_MODEL"])
    examples=["Bake cinnamon rolls: knead dough, let rise, roll with cinnamon and bake.","Practice beginner volleyball forearm passing against a wall.","Make a small crochet coaster using cotton yarn.","Build a Python command line calculator with unit tests.","Funny cat reaction meme, no tutorial or activity."]
    rows=[]
    with TemporaryDirectory() as tmp:
        taxonomy=SQLiteTaxonomy(SQLiteInventory(Path(tmp)/"preview.db"))
        for caption in examples:
            result=provider.classify({"title":"","description":caption,"hashtags":[]},[])
            row={"caption":caption,**asdict(result)}
            try:
                c=decode_prediction(result.data,taxonomy)
                row.update(validation="passed",eligible=c.roulette_eligible)
            except (ValueError,TypeError,KeyError) as exc:
                row.update(validation=type(exc).__name__,eligible=False)
            rows.append(row)
            Path("preview.json").write_text(json.dumps(rows,indent=2,ensure_ascii=False),encoding="utf-8")
            report(rows)
    if any(r["validation"]!="passed" for r in rows):
        raise SystemExit("Prediction validation failed")

if __name__=="__main__":
    main()
