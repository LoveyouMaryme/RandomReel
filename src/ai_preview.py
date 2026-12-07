import json
import os
from dataclasses import asdict
from src.infrastructure.OpenAIClassificationProvider import OpenAIClassificationProvider

def main():
    provider = OpenAIClassificationProvider(os.environ["OPENAI_API_KEY"], os.environ["OPENAI_MODEL"])
    examples = [
        "Bake cinnamon rolls: knead dough, let rise, roll with cinnamon and bake.",
        "Practice beginner volleyball forearm passing against a wall.",
        "Make a small crochet coaster using cotton yarn.",
        "Build a Python command line calculator with unit tests.",
        "Funny cat reaction meme, no tutorial or activity."
    ]
    report = []
    for caption in examples:
        result = provider.classify({"title":"","description":caption,"hashtags":[]}, [])
        report.append({"caption":caption, **asdict(result)})
        with open("preview.json","w",encoding="utf-8") as f:
            json.dump(report,f,indent=2,ensure_ascii=False)

if __name__ == "__main__":
    main()
