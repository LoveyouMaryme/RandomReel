import argparse
import json
from src.application.Inventory import import_collection
from src.domain.Reel import Reel
from src.infrastructure.InstagramReelParser import InstagramBot
from src.infrastructure.SQLiteInventory import SQLiteInventory


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--db", default="data/inventory.db")
    sub = parser.add_subparsers(dest="command", required=True)
    imp = sub.add_parser("import")
    imp.add_argument("export")
    imp.add_argument("--collection", action="append", required=True)
    add = sub.add_parser("add")
    add.add_argument("url")
    sub.add_parser("stats")
    sub.add_parser("training-examples")
    args = parser.parse_args()
    inventory = SQLiteInventory(args.db)
    if args.command == "import":
        count = import_collection(InstagramBot(args.export), inventory, set(args.collection))
        print(f"New reels: {count}; total: {len(inventory.list_reels())}")
    elif args.command == "add":
        try:
            count = inventory.upsert([Reel("", "", "", args.url)])
        except ValueError as exc:
            parser.error(str(exc))
        print("Added reel" if count else "Reel already saved")
    elif args.command == "stats":
        reels = inventory.list_reels()
        print(json.dumps({"total": len(reels), "with_captions": sum(bool(r.description) for r in reels),
                          "with_hashtags": sum(bool(r.hashtags) for r in reels),
                          "reviewed_predictions": len(inventory.training_examples())}, indent=2))
    else:
        print(json.dumps(inventory.training_examples(), ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
