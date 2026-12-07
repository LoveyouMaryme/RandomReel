import argparse
import os
from collections import Counter
from src.infrastructure.SQLiteInventory import SQLiteInventory
from src.infrastructure.SQLiteClassificationQueue import SQLiteClassificationQueue
from src.infrastructure.OpenAIClassificationProvider import OpenAIClassificationProvider
from src.infrastructure.ClassificationWorker import ClassificationWorker


def main():
    p = argparse.ArgumentParser()
    p.add_argument("--db", default="data/inventory.db")
    p.add_argument("--limit", type=int, default=5)
    p.add_argument("--model", default=os.getenv("OPENAI_MODEL"))
    p.add_argument("--input-rate", type=float)
    p.add_argument("--output-rate", type=float)
    args = p.parse_args()
    if not 1 <= args.limit <= 100:
        p.error("limit must be 1-100")
    if not args.model or not os.getenv("OPENAI_API_KEY"):
        p.error("Set OPENAI_API_KEY and OPENAI_MODEL or --model")
    worker = ClassificationWorker(SQLiteClassificationQueue(SQLiteInventory(args.db)),
        OpenAIClassificationProvider(os.environ["OPENAI_API_KEY"], args.model),
        args.input_rate, args.output_rate)
    counts = Counter()
    for _ in range(args.limit):
        status = worker.run_one()
        if status is None:
            break
        counts[status] += 1
    print(dict(counts))


if __name__ == "__main__":
    main()
