# Standalone Android migration
The app uses local SQLite and an in-process JavaScript game engine. Import a private Python inventory database from the Inventory tab. Import replaces local state. Written reflections are supported; audio/video recording, thumbnails, roulette animation, parity tests and device validation remain pending. No Termux or Metro required by the intended release APK.


## Quick Save (PR #25)
Share a public Instagram reel as text to SideBloom from Android's system share sheet. The dedicated native activity stores a canonical link and any supplied description in a private per-reel atomic JSON file and finishes immediately. No Instagram network request or React activity launch is needed. The Play header + button and Inventory Add adventure open the inbox. Pending links are kept separate from roulette until the user reviews the title, hobby, duration, difficulty and suitability; explicitly shared action text may provide a local suggestion. No video downloading, caption scraping or AI backend is introduced. Existing imported legacy thumbnails are unchanged; newly saved links use hobby art. The inbox belongs to Adventure mode; Sandbox can create manual test adventures only. Imported links are deduplicated against collection and history, and saved receipts remain local to deduplicate repeat shares. iOS native sharing and authorized background classification are not implemented yet. Test the Android share sheet with the actual Instagram app, including when SideBloom is closed; CI uses a synthetic share intent.

### LLM classification for Quick Save (private beta)
Run the shared classifier behind an authenticated HTTPS reverse proxy:
```sh
# Set these privately on the server, not in the APK or Git repository:
# OPENAI_API_KEY, OPENAI_MODEL (same model as existing AI preview)
# OPENAI_SEARCH_MODEL (a Responses API web-search capable model)
# SIDEBLOOM_INTAKE_TOKEN (random 32+ character secret)
node ingestion/intake-service.mjs
```
Service binds to localhost:8080 by default; terminate TLS at a reverse proxy and restrict access. Configure the HTTPS base URL and service token in Adventure inbox > AI settings. The token is kept in SecureStore. This is a single-user beta service with a daily 40-request in-memory limit and one concurrent request, not a production multi-tenant auth/billing solution. No OpenAI key goes into the APK.
The resolver searches publicly indexed information using OpenAI web search and requires a citation to the exact reel. It does not use Instagram embeds as a content-extraction API, download videos or bypass login. If exact content is unavailable and no shared description is provided, the link stays pending. Search can be disabled by omitting OPENAI_SEARCH_MODEL. The existing structured classifier handles available evidence. Complete actionable clear-safety missions join the pool automatically; incomplete, non-actionable or flagged results remain in the inbox. Classification runs when the app is active and resumes saved links on next open; Android native background submission while the main app is closed and iOS Share Extension are not implemented here. Service deployment and live credentialed test are required. Unit tests mock paid API calls.

### Android Quick Save setup
Install the release APK. In Instagram, open a reel, tap its share icon, then the external sharing option (Share to / More, wording varies). Choose SideBloom, which uses the Dreamy Bloom launcher icon. The receiver shows a system toast and closes without opening the app. Android may let you pin the share target through a long press; placement is controlled by the OS. No Instagram credentials or additional Android permissions are requested for this text-share receiver. The release smoke test checks registered intent resolution, external-task return, canonical link persistence, and duplicate suppression. Instagram itself is not installed on the CI emulator. Test on a real phone before merging. Scheduled collection sync is deferred.
