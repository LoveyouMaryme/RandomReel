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

## Dropbox solo-beta experiment (phase 2a)
The owner has selected Dropbox for personal use; pursue direct Meta Data Portability only after the MVP. First authorize Instagram's Saved-only JSON export and inspect its actual destination and cadence. Then create a Dropbox scoped developer app for the owner and enable only files.metadata.read and files.content.read. Prefer App Folder if Instagram's export can be placed there automatically; otherwise Full Dropbox read-only requires explicit owner consent and is not the proposed public onboarding. The code restricts access to a non-root configured folder, but this restriction is not a narrower OAuth grant. A generated short-lived token is sufficient for the first API audit. Keep it in a password manager/environment, never a command literal, chat, logs or git. No OAuth refresh-token storage or public app authorization yet.

```sh
# Set DROPBOX_ACCESS_TOKEN privately in the shell and DROPBOX_EXPORT_FOLDER to the actual folder.
node ingestion/dropbox-audit.mjs list
node ingestion/dropbox-audit.mjs inspect "/actual/export/path.zip" "DO IT"
node ingestion/dropbox-audit.mjs compare "/actual/old.zip" "/actual/new.zip" "DO IT"
```

The adapter lists eligible ZIP/Saved JSON files only in the selected folder, downloads an explicit immutable revision, verifies file identity and caps downloads at 20 MB. It parses in memory, does not write Dropbox data or invoke OpenAI. For now choose the exact ZIP or collection JSON path manually; delivery layouts with multiple loose files must be validated before automatic snapshot assembly. No live credentials or export were supplied; tests use mock responses. Persisting seen IDs, automatic selection of latest complete export, backend OAuth and UI remain later steps.
