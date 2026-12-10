"""Local single-player prototype. Never expose this unauthenticated server publicly."""
import argparse
from contextlib import closing
from dataclasses import asdict
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.responses import HTMLResponse, Response
from src.thumbnails import ThumbnailCache, image_type
from src.infrastructure.SQLiteInventory import SQLiteInventory
from src.infrastructure.SQLiteRoulette import Roulette
from src.infrastructure.SQLiteQuestLifecycle import QuestLifecycle
from src.infrastructure.SQLiteMissionClassifications import SQLiteMissionClassifications

def create_app(path):
    inv=SQLiteInventory(path)
    roulette=Roulette(inv)
    journal=QuestLifecycle(inv)
    classifications=SQLiteMissionClassifications(inv)
    app=FastAPI()
    cache=ThumbnailCache(path)
    @app.get('/api/thumbnail/{key}')
    def thumbnail(key: str):
        if len(key)!=64 or any(c not in '0123456789abcdef' for c in key):
            raise HTTPException(404)
        try:
            data=(cache.root / key).read_bytes()
            return Response(data, media_type='image/'+image_type(data))
        except (OSError, ValueError):
            raise HTTPException(404)
    @app.get("/",response_class=HTMLResponse)
    def home():
        return Path(__file__).with_name("prototype.html").read_text()
    @app.get("/api/state")
    def state():
        with closing(inv.connect()) as db:
            eligible=len(roulette._eligible(db,[]))
            started={r[0] for r in db.execute("SELECT quest_id FROM quest_journal")}
            removed={r[0] for r in db.execute("SELECT reel_url FROM roulette_preferences WHERE removed=1")}
            predictions=dict(db.execute("SELECT reel_url,MAX(id) FROM mission_predictions GROUP BY reel_url"))
        active=[dict(q,started=q["id"] in started,mission=classifications.effective(q["prediction_id"])["effective"]) for q in roulette.active()]
        reels={r.url:dict(asdict(r),mission=classifications.effective(predictions[r.url])["effective"] if r.url in predictions else None) for r in inv.list_reels()}
        for url, reel in reels.items():
            if cache.existing(url):
                reel["thumbnail_url"]="/api/thumbnail/"+cache.key(url)
        return {"reels":reels,"wallet":roulette.refusal_balance(),"active":active,"cooldowns":roulette.cooldowns(),"profile":journal.progression.profile(),"eligible":eligible,"inventory":[r for url,r in reels.items() if url not in removed],"history":journal.history()}
    @app.post("/api/action/{action}")
    def action(action:str, data:dict):
        try:
            if action=="draw": return roulette.draw()
            if action=="accept": return roulette.accept()
            if action=="refuse": return roulette.refuse(remove=data.get("remove",False))
            if action=="remove": return roulette.remove_from_inventory(data["url"])
            if action=="start": return journal.start(data["id"],recording=data["recording"],kind=data["kind"],transcribe=data.get("transcribe",False))
            if action=="complete": return journal.complete(data["id"],recording=data["recording"],kind=data["kind"],outcome=data["outcome"],perceived_difficulty=data["difficulty"],independence=data["independence"],transcribe=data.get("transcribe",False))
            if action=="abandon": return journal.abandon(data["id"])
            raise HTTPException(404,"Unknown action")
        except (ValueError,KeyError,TypeError) as exc:
            raise HTTPException(400,str(exc)) from exc
    return app

if __name__=="__main__":
    import uvicorn
    p=argparse.ArgumentParser()
    p.add_argument("--db",default="data/inventory.db")
    p.add_argument("--port",type=int,default=8000)
    args=p.parse_args()
    uvicorn.run(create_app(args.db),host="127.0.0.1",port=args.port)
