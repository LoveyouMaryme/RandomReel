# SideBloom private beta deployment

The root render.yaml defines one free Render Node web service on feat/quick-save-intake.
Do not merge this beta branch reference into main unchanged: switch the deployment branch
to main after PR approval and coordinate the Blueprint configuration with the deployed service.

## Provision
1. In Render authorize GitHub access to LoveyouMaryme/RandomReel and create a Blueprint
   from feat/quick-save-intake using render.yaml (or create a Web Service with the same
   settings). No database is needed for this beta. No paid instance is selected.
2. Supply OPENAI_API_KEY privately in Render's environment settings, using a restricted
   project key; GitHub Actions secrets cannot be read or transferred by this service.
   OPENAI_MODEL is the existing tested classifier model ID. OPENAI_SEARCH_MODEL must
   be a supported Responses API web-search model ID. Never put a key in source control.
3. Generate a random private beta token locally (for example openssl rand -hex 32).
   Set SIDEBLOOM_INTAKE_TOKEN privately in Render; do not reuse the OpenAI key.
4. Deploy manually and verify GET /health returns {"status":"ok","service":"sidebloom-intake"}.
   A request to POST /classify without a token must return 401. Neither test uses paid AI.
5. Configure the deployed HTTPS URL and private beta token once in the app's AI settings.
   Share one known public reel and inspect the resulting mission or honest needs_context state.
   Verify the same reel cannot be imported twice. Do not share real user data in CI.

## Boundaries
Free instances can sleep and restart. The app warms the service via /health before classification.
The daily limit of 10 calls and concurrency guard are per-process, not durable billing caps;
restarts reset them. Set provider project budgets and alerts; a production version needs durable
quotas, user authentication, a persistent queue, and background scheduling.
The private beta service accepts a shared access token; never compile it into the APK.
The app currently still needs one developer setup step. For a public release replace this
with authenticated or invite-based onboarding and a baked-in public HTTPS service URL,
never an embedded shared secret. Public search can fail to identify the exact reel.
No Instagram account login, saved-collection scraping or video download is added.
No live service is provisioned merely by committing this file.
