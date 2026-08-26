from ..src.infrastructure.InstagramReelParser import InstagramBot
import json

def parse_json_instagram_test():
    with open("tests\fixtures\saved_reels_insta.json") as f:
        data = json.load(f)

    reelBot = InstagramBot
    reel = reelBot.parse_json_instagram_test(data)

    assert reel.url == "https://www.instagram.com/reel/DZ2k0HNh5YV/"
    assert reel.description == "BTS recommended this book so I checked it out."
    assert reel.title == ""
    assert reel.created_at == 1787335134
