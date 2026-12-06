import json
from zipfile import ZipFile
import pytest
from src.infrastructure.InstagramReelParser import InstagramBot


def test_zip_import(tmp_path):
    nodes = [{"label": "URL", "value": "https://www.instagram.com/reel/Example/?igsh=abc"},
             {"label": "Caption", "value": "cafÃ©"},
             {"title": "Hashtags", "dict": [{"dict": [{"label": "Name", "value": "baking"}]}]},
             {"title": "Owner", "dict": [{"dict": [{"label": "Username", "value": "example"}]}]}]
    def collection(name):
        return {"label_values": [{"label": "Name", "value": name},
                                 {"title": "Media", "dict": [{"dict": nodes}]}]}
    path = tmp_path / "export.zip"
    with ZipFile(path, "w") as z:
        z.writestr("saved_posts.json", json.dumps([{"timestamp": 123, "label_values": nodes}]))
        z.writestr("saved_collections.json", json.dumps([collection("Try"), collection("Bake")]))
    bot = InstagramBot(path)
    assert bot.list_collections() == ["Bake", "Try"]
    assert bot.get_saved_reels(set()) == []
    reels = bot.get_saved_reels({"Try", "Bake"})
    assert len(reels) == 1
    reel = reels[0]
    assert reel.url == "https://www.instagram.com/reel/Example/"
    assert reel.description == "café"
    assert reel.creator == "example"
    assert reel.hashtags == ("baking",)
    assert reel.collections == ("Bake", "Try")
    assert reel.created_at.timestamp() == 123
    with pytest.raises(ValueError):
        bot.get_saved_reels({"Missing"})
