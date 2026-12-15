# Collection Refresh — issue #27

## Phase 1: validate the source (no AI or network calls)
Quick Share PR #25 is paused. This branch starts from main, not the Quick Share branch.
Use Meta Accounts Center to request Saved-only Instagram JSON data; test recurring cloud transfer if the account offers it. Obtain two successive exports for a selected collection, saving a known new reel between them. Do not export unrelated personal data or commit any actual export.

From repo root:
```sh
npm --prefix ingestion install
node ingestion/cli.mjs collections first.zip
node ingestion/collection-refresh-cli.mjs inspect first.zip "DO IT"
node ingestion/collection-refresh-cli.mjs compare first.zip second.zip "DO IT"
npm --prefix ingestion test
```

The aggregate audit reports title/caption/tag/creator coverage, new and changed records, and missing records. It does not emit individual URLs, captions or usernames or modify any save. No paid API calls or web search. A conservative three-distinct-word title/caption gate is only a preliminary signal; tags alone are not sufficient. Test actual quality before launch. A missing collection is an error, not a deletion.

## Phase 2 (blocked by real export validation)
Verify available recurring cadence, account authorization, actual metadata quality and export freshness. Choose export source and scope. Build least-privilege connection and persistent per-user sync state; compare snapshots and existing inventory, preserve local progression, deduplicate by canonical reel URL and persist processing fingerprints. Never treat absence as removal. Only classify new or changed not-yet-imported candidates with adequate evidence, and never automatically pay for web search. Keep low-evidence items reviewable. Add an idempotent delivery/ack path to the mobile inventory, daily first-open check and manual refresh. Preserve Render owner limits and cost reporting. A refresh reads the latest available export; it cannot force a fresh export from Instagram.

Phase 1 uses synthetic fixtures only. Dropbox connection, API access, mobile refresh UI, durable sync state and classification are not implemented yet. No new hosting resources.
