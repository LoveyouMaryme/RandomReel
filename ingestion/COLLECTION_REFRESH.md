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
Dropbox is retained as an optional adapter, but the owner selected Google Drive as the primary solo-beta source. Pursue direct Meta Data Portability after the MVP. First authorize Instagram's Saved-only JSON export and inspect its actual destination and cadence. Then create a Dropbox scoped developer app for the owner and enable only files.metadata.read and files.content.read. Prefer App Folder if Instagram's export can be placed there automatically; otherwise Full Dropbox read-only requires explicit owner consent and is not the proposed public onboarding. The code restricts access to a non-root configured folder, but this restriction is not a narrower OAuth grant. A generated short-lived token is sufficient for the first API audit. Keep it in a password manager/environment, never a command literal, chat, logs or git. No OAuth refresh-token storage or public app authorization yet.

```sh
# Set DROPBOX_ACCESS_TOKEN privately in the shell and DROPBOX_EXPORT_FOLDER to the actual folder.
node ingestion/dropbox-audit.mjs list
node ingestion/dropbox-audit.mjs inspect "/actual/export/path.zip" "DO IT"
node ingestion/dropbox-audit.mjs compare "/actual/old.zip" "/actual/new.zip" "DO IT"
```

The adapter lists eligible ZIP/Saved JSON files only in the selected folder, downloads an explicit immutable revision, verifies file identity and caps downloads at 20 MB. It parses in memory, does not write Dropbox data or invoke OpenAI. For now choose the exact ZIP or collection JSON path manually; delivery layouts with multiple loose files must be validated before automatic snapshot assembly. No live credentials or export were supplied; tests use mock responses. Persisting seen IDs, automatic selection of latest complete export, backend OAuth and UI remain later steps.

## Google Drive primary source (phase 2a)
1. Select Google Drive in Instagram's export screen. Choose Saved-only JSON, all time, and recurring transfer if offered. Verify actual delivery folder and frequency.
2. Create a dedicated SideBloom Google Cloud project/service account, enable Drive API, no domain-wide delegation, and no unrelated project roles. Share ONLY the actual export folder with its email as Viewer. Do not share the entire Drive. Child access depends on inherited permissions and actual delivery location; confirm new exports land in that folder.
3. For the solo audit use the service account JSON locally via `SIDEBLOOM_DRIVE_SERVICE_ACCOUNT_JSON`, and folder ID via `SIDEBLOOM_DRIVE_FOLDER_ID`. Store credentials in a password manager/secure environment, not GitHub, chat or the mobile bundle. Prefer keyless credentials when deploying to a supported host; do not reuse other projects' keys.
4. From repo root:
```sh
npm --prefix ingestion install
node ingestion/drive-audit.mjs list
node ingestion/drive-audit.mjs inspect FILE_ID "DO IT"
node ingestion/drive-audit.mjs compare OLD_FILE_ID NEW_FILE_ID "DO IT"
```
Uses Google's authentication library and read-only Drive scope for the dedicated service account. The source restricts listing to children of the designated folder, ignores shortcuts, checks identity, ancestry, version, size and MD5 before/after download, parses in memory and invokes no AI. Explicit file selection until real delivery layout is validated. Google Drive reader and Dropbox reader use the same comparison engine. No actual connection, live credential or Render deployment yet. Public-user OAuth, durable seen-ID ledger, automatic newest complete export selection and mobile refresh remain follow-ups. Do not infer export freshness from Drive modified time alone.


## Verified delivery hierarchy (December 15)
The owner's connected Drive shows a top-level Meta-generated folder, an Instagram account/date folder, then `your_instagram_activity/saved`. Meta emailed that the next recurring transfer starts December 16. The owner can now see delivery; the connector confirmed folder creation but returned no JSON files at inspection time. File contents and actual completeness remain unverified.

```sh
node ingestion/drive-audit.mjs latest USERNAME "DO IT"
```
This read-only command finds the newest matching account snapshot within the configured shared folder and combines both expected Saved JSON files using the existing parser. It reports pending if either file is absent, duplicate, or changes during read. Only metadata audit, no AI or writes. File names are based on previous manual exports and must be verified against the recurring export. The service account can access only folders explicitly shared with it; Meta creates separate top-level folders, so sharing one export does NOT automatically authorize future sibling folders. For unattended recurring discovery, validate a stable shared parent destination or separately authorize the owner's Drive with appropriate consent and least privilege. Do not grant broad access by default. The folder creation time is not the source data freshness timestamp.


## Dedicated owner Drive OAuth
The owner authorized the personal Desktop OAuth client with drive.readonly. Store the generated credentials JSON (client_id, client_secret, refresh_token) in `SIDEBLOOM_DRIVE_OAUTH_JSON` as a secret, never in source or the app. Do not set the service-account credential or folder ID for dedicated-account discovery. The root-mode reader lists only Meta export folders and the matching Instagram account/activity/saved subtree, uses existing download verification and reports aggregate metadata. Run locally before any Render deployment:

```sh
npm --prefix ingestion install
SIDEBLOOM_DRIVE_OAUTH_JSON="$(cat "$HOME/sidebloom-drive-credentials.json")" node ingestion/drive-audit.mjs latest iloveyoumaryme "DO IT"
```

A Testing-mode external OAuth refresh token can expire after seven days; owner-only testing is not durable production authorization. This change does not deploy a server or schedule automatic imports. Verify actual filenames and coverage before enabling classification.

### Discover available collections
If a selected name is not present, `node ingestion/drive-audit.mjs latest USERNAME` (without a collection argument) reports the exact exported collection names, both JSON record counts, overall metadata coverage and unassigned reel count. No captions, individual URLs or credentials are printed. An unknown collection also prints this diagnostic rather than only an error. No automatic import or inference.

## Phase 2b: persistent local sync and classification queue
Owner reported successful live Drive audit: 245 unique reels, 242 captions, 172 with hashtags, 245 creators, 241 metadata-ready by heuristic, 10 collections; DO IT absent. Proceed with implementation before the all-time export. No live AI requests yet.

```sh
# Choose an exact collection listed by the audit. Test with a separate local database.
SIDEBLOOM_DRIVE_OAUTH_JSON="$(cat "$HOME/sidebloom-drive-credentials.json")" node ingestion/collection-sync-cli.mjs refresh data/sidebloom-sync.db iloveyoumaryme "MY HOME"
node ingestion/collection-sync-cli.mjs stats data/sidebloom-sync.db
```
Refresh transactionally upserts selected metadata, records fingerprints and observations, queues eligible new URLs once, leaves missing reels intact and never calls OpenAI. Low-evidence records can become queue candidates after enrichment. Existing predictions and known imported URLs are preserved and not automatically reclassified, even after a caption change. Existing queue entries (including failed jobs) are not reset on refresh. SIDEBLOOM_SYNC_MAX_NEW_JOBS optionally caps new queue entries per refresh (0 unlimited, not a billing cap). A separate explicit worker invocation is required to classify; existing worker uses captions/titles/hashtags, not paid web search. No automated worker, no deployment, and no production durability claim: SQLite requires persistent storage, and the existing free Render service has ephemeral disk. Mobile-known URL delivery, durable hosted storage, owner quotas at inference time and mobile sync/ack remain pending. The CLI does not modify the mobile game save.

## Phase 2c: owner Drive persistence (solo beta)
Owner added drive.file alongside drive.readonly and saved refreshed OAuth JSON in Render. The same application creates its own tagged SideBloom Storage folder and immutable gzip-compressed SQLite generations. SQLite online backup + integrity checks, SHA-256/MD5 verification, readback and history checks are required before reporting success. No Drive update/delete or writes to Meta exports. Explicit initialization only; never automatically start an empty database if restore fails. Only one writer (one process, no simultaneous local/Render jobs); stale head and fork detection are not distributed locking. Keep all generations for now, monitor Drive quota; 5 MiB compressed/64 MiB raw limit before migration or resumable upload. No paid classification through these commands. A lost response may leave a generation uploaded; do not blindly retry, inspect stats/restore. No real backup created or Render deploy in automated tests.

```sh
# Use newly authorized storage credentials, never print them.
export SIDEBLOOM_DRIVE_OAUTH_JSON="$(cat "$HOME/sidebloom-drive-storage-credentials.json")"
node ingestion/drive-backup-cli.mjs init
node ingestion/drive-backup-cli.mjs stats
node ingestion/drive-backup-cli.mjs refresh iloveyoumaryme "MY HOME"
unset SIDEBLOOM_DRIVE_OAUTH_JSON
```

Init creates a NEW empty cloud inventory only if no generation exists. This is a separate database, not a migration of prior local/mobile progress. Refresh queues metadata only. Hosted orchestration, safe paid-job checkpointing, migration of known existing adventures, quotas, mobile API and daily trigger remain separate work. Google Testing-mode expiry still applies.

## Live persistence validation and controlled classification
Owner successfully initialized generation 1, imported four gift reels into generation 2, restored twice, then refreshed same collection into generation 3 (0 new jobs, 4 existing jobs, 0 paid requests). Added explicit paid worker command, disabled by default; use one writer only. `SIDEBLOOM_ENABLE_PAID_CLASSIFICATION=1 node ingestion/drive-backup-cli.mjs work 1` requires existing OpenAI credentials in the environment. Checkpoints before each provider call and after each outcome. Stop on any failure; interrupted claims are marked failed for manual review, not automatically retried. Paid request and backup cannot be atomically committed across services, so an interrupted attempt may still incur cost. No actual paid request in CI. Render orchestration, persistent daily budget, mobile delivery and testing-mode OAuth expiry still pending. Do not run local and hosted workers concurrently.

## Hosted one-reel smoke test (not deployed)
The owner can repurpose the existing free Render service after approving the switch from paused Quick Save to collection refresh. Branch feat/collection-refresh, build command `npm --prefix ingestion install && npm --prefix ingestion test`, start command `node ingestion/collection-service.mjs`, /health. No public classification or data endpoints. Existing Drive and OpenAI environment credentials are reused. Explicitly set SIDEBLOOM_COLLECTION_SMOKE_ID=gift-first-20261215 and SIDEBLOOM_ENABLE_PAID_CLASSIFICATION=1 only when authorizing one paid attempt. The smoke ID is durably reserved before inference; the worker checkpoints before and after the attempt. Same ID never repeats on restart, including uncertain outcomes. Disable the smoke flags after reviewing logs. Do not run local writers while hosted processing is enabled. This temporary service does not yet provide the mobile collection API or scheduled sync; switching branches interrupts Quick Save's old API. No deployment or paid calls from CI.

## Multiple recurring schedules (owner beta)
Cloud refresh now scans all account-matching Meta folders, ignores incomplete pairs, verifies versions before accepting each complete pair, and durably records processed file signatures. The account-specific cumulative inventory keeps older collections and reel memberships, unions hashtags, and uses newest nonempty scalar metadata per field even if older folders arrive late. No automatic removal based on omissions. Only requested collections enter the classification queue; `collections USERNAME` saves the inventory cache without queuing AI. Original read-only latest audit still reports the latest individual transfer. One writer only, no concurrent hosted and local refresh. Invalid/corrupt downloads fail closed; 100 new export pairs maximum per run, existing Drive backup size limits remain. Cached historical memberships are not authoritative for unsaves or user deletion. Owner confirmed live first inference: 1 completed, 3 queued, generation 6. No additional paid calls requested by this change.

## Nightly / manual owner sync
Workflow `collection-sync.yml` uses 22:00 America/Toronto and workflow_dispatch only; no app-launch request, no push trigger. GitHub schedule and dispatch require the workflow on the default branch. Enable after merge: repository variables SIDEBLOOM_SYNC_ENABLED=1, SIDEBLOOM_SYNC_ACCOUNT (owner username), SIDEBLOOM_SYNC_COLLECTIONS_JSON (array of exact names, including spaces), SIDEBLOOM_SYNC_DAILY_AI_LIMIT=0 (default, metadata-only; optional 1–10 shared daily attempts for scheduled/manual runs), SIDEBLOOM_SYNC_OPENAI_MODEL if paid enabled; repository secrets SIDEBLOOM_DRIVE_OAUTH_JSON (existing owner credential), SIDEBLOOM_SYNC_OPENAI_API_KEY (only if paid enabled). Do not put credentials in git or chat. The same GitHub concurrency group serializes manual/nightly runs; do not run local writer or enable Render smoke while scheduled writing is enabled, as Drive is not a distributed lock. Read-only `node ingestion/scheduled-sync-cli.mjs status USERNAME` restores a snapshot and returns the last successful sync, next scheduled 22:00 (not guaranteed start time), timezone and today's reserved attempt count. Missing collections fail closed; only selected queue items eligible for scheduled classification. Failed/unknown paid attempts consume their reservation and do not retry automatically. No public API or mobile refresh button yet; the manual trigger is Actions > SideBloom collection sync > Run workflow after merge. GitHub may delay cron dispatch; OAuth testing expiry and Actions quota still apply. No new paid request or live deployment in this commit.

## Owner mobile beta
The authenticated Render collection API is the sole writer for manual and nightly refresh (GitHub now calls this endpoint instead of writing Drive itself). Use existing SIDEBLOOM_INTAKE_TOKEN (minimum 24 characters), SIDEBLOOM_SYNC_ACCOUNT, exact fallback SIDEBLOOM_SYNC_COLLECTIONS_JSON and SIDEBLOOM_SYNC_DAILY_AI_LIMIT=0 in Render. Enter the token in the phone session, never in the APK or source; no launch network call. Select collections under Character > Inventory, then Refresh selected collections. Last selection stored in Drive DB. Mobile appends predictions by canonical reel ID, preserves local game, remaps remote job/skill IDs to avoid collisions; known classified URLs supplied to server. Existing classifications only, no new paid inference until allowance explicitly enabled. GitHub schedule still disabled until merge and SIDEBLOOM_SYNC_ENABLED=1 plus SIDEBLOOM_SYNC_TOKEN secret matching Render token. Do not run direct local writers concurrently with hosted refresh. Jobs held in process memory; reconnect for saved state after interruption. No multi-user security or distributed locking yet.

### Collection picker and late/missing listings

`POST /v1/collection/discover` uses the existing beta authentication and writer lock. It discovers Saved exports and checkpoints newly accepted metadata only. It never queues or classifies an adventure and does not change selections. The mobile picker stores visible list names locally; hidden lists can be restored in its searchable manager without changing sync selections.

If Drive can open a known Meta export directly but hasn't returned it in its root search, set the optional `SIDEBLOOM_DRIVE_EXPORT_IDS` comma-separated list of known folder IDs. These are a fallback, not a required filter; automatic root discovery still runs. Direct metadata must confirm that the folder is a Meta export inside the authenticated Drive's root before any files are inspected. Missing or mismatched IDs are skipped and no access is broadened.

Operator checks: `SIDEBLOOM_DISCOVERY_PROBE=1` enables an aggregate-only build probe. `SIDEBLOOM_DISCOVER_ON_START=1` runs the same zero-AI catalog refresh once per process startup; set it back to 0 after the intended run.

When the Meta export and the SideBloom Drive backups are in different Google accounts, keep `SIDEBLOOM_DRIVE_OAUTH_JSON` unchanged and add `SIDEBLOOM_EXPORT_DRIVE_OAUTH_JSON` with a read-only grant from the account receiving Meta exports. The hosted catalog reads with the latter and continues to restore/save checkpoints using the former. Optional `SIDEBLOOM_EXPORT_EXPECTED_ROOT` checks that the export credential belongs to the intended Drive. With no second credential set, the existing single-account behavior is unchanged.
