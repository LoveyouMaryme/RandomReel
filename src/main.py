import argparse
import json
from dataclasses import asdict
from src.infrastructure.InstagramReelParser import InstagramBot


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("export")
    parser.add_argument("--list-collections", action="store_true")
    parser.add_argument("--collection", action="append", default=[])
    parser.add_argument("--output")
    args = parser.parse_args()
    source = InstagramBot(args.export)
    if args.list_collections:
        print("\n".join(source.list_collections()))
        return
    if not args.collection or not args.output:
        parser.error("Select at least one --collection and an --output")
    reels = source.get_saved_reels(set(args.collection))
    with open(args.output, "x", encoding="utf-8") as out:
        json.dump([asdict(r) for r in reels], out, ensure_ascii=False, default=str, indent=2)
    print(f"Imported {len(reels)} unique reels")


if __name__ == "__main__":
    main()
