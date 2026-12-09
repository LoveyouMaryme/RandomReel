# JavaScript migration

Target: JavaScript throughout RandomReel. React Native/Expo for Android and iOS, Node.js for ingestion and secure AI processing, SQLite for local gameplay. No Python runtime or Termux in the final application.

## Migration gates
1. Validate standalone mobile engine and database import against existing Python behavior.
2. Port Instagram ZIP/JSON ingestion, URL normalization and deduplication to Node.js.
3. Port classification schemas, taxonomy, review history, queue leasing, retries and AI worker. Keep API credentials server-side.
4. Port CLI and GitHub Actions, including classification preview and budget reporting.
5. Verify equivalent tests and existing database compatibility before retiring Python runtime and source modules.

Keep Python code and tests temporarily as migration reference. Do not delete user data or merge PR 11 as part of this migration. JavaScript gameplay is the intended source of truth after parity validation.
