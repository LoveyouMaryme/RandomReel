import argparse
import json
from src.infrastructure.SQLiteInventory import SQLiteInventory
from src.infrastructure.SQLiteClassificationQueue import SQLiteClassificationQueue


def main():
    parser = argparse.ArgumentParser(description="Manage classification discovery")
    parser.add_argument("--db", default="data/inventory.db")
    commands = parser.add_subparsers(dest="command", required=True)
    discover = commands.add_parser("discover")
    discover.add_argument("--limit", type=int, default=20)
    for name in ("request", "retry"):
        commands.add_parser(name).add_argument("url")
    commands.add_parser("stats")
    args = parser.parse_args()
    queue = SQLiteClassificationQueue(SQLiteInventory(args.db))
    if args.command == "discover":
        print(json.dumps(queue.discover(args.limit), indent=2))
    elif args.command == "request":
        queue.request(args.url)
    elif args.command == "retry":
        print(queue.retry(args.url))
    print(json.dumps(queue.stats(), indent=2))


if __name__ == "__main__":
    main()
