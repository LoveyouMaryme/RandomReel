# Instagram ingestion (Node.js 22.13+)

Run from repository root:

```sh
npm --prefix ingestion install
node ingestion/cli.mjs collections export.zip
node ingestion/cli.mjs import export.zip data/inventory.db "DO IT"
npm --prefix ingestion test
```

Supports Instagram saved_posts.json and saved_collections.json inside ZIP or standalone JSON. Select collections explicitly. Existing reel metadata is merged transactionally; other tables are not modified. Back up the database before importing. New reels remain unclassified until the classification pipeline runs. This CLI does not import directly into the Android game save; mobile intake and full schema migration are separate work. Python remains as migration reference.

## Collection refresh preflight
See [COLLECTION_REFRESH.md](COLLECTION_REFRESH.md) for the read-only, zero-AI export audit and comparison commands. The recurring cloud export format must be validated before connecting a service.
