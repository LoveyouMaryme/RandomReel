# Private beta: 5–10 friends

Status: planned; release gate before first external tester. Depends on PR #28 collection refresh and secure credential persistence. Review paused PR #25 invitation work for reuse.

## Scope
- Unique, expiring, single-use invitation codes; redeem once into individual accounts with a recovery/sign-in mechanism. Founder can revoke invitations and sessions.
- Store session credentials in native SecureStore; support logout, expiry, revocation and reauthentication. Never distribute the founder's shared beta token.
- Enforce server-side user identity and ownership on every endpoint, job, collection, inventory, backup and progress record. Separate each user's Google Drive authorization and export root; keep storage credentials server-side. No founder data visible to testers.
- Provide simple Android/iOS onboarding; no manual Render configuration or JSON credential handling by testers. Design per-user OAuth onboarding and resolve Google testing-mode token expiry before relying on recurring sync.
- Per-user AI quotas and global spending cap; default to zero paid calls until explicitly enabled. Rate limits and privacy-safe logs.
- Evaluate durable multi-user database, concurrency and backup strategy before enabling external access. Preserve founder's existing adventures and progress during migration.
- Provide account deletion and consent/revocation for connected Drive access.

## Acceptance gates
- Two distinct test accounts cannot read or modify each other's records, jobs or exports, including forged IDs.
- Invitation replay, expiry, revocation, session expiry and unauthorized requests are rejected.
- Sessions survive app restart on Android and iOS; logout removes local credentials.
- Independent import, progress, quotas and concurrent sync verified; no duplicate paid attempts.
- Founder migration and rollback tested; no shared token in distributed APK or logs.
- Onboard 5–10 invited friends only after these gates pass.

## Deferred
Public registration, subscriptions, and final identity provider choice. No implementation, deployment or paid calls in this planning PR.
