# Taking Root: independence milestones (MVP)

## Objective
Recognize self-initiated real-life adventures, not dependency on the roulette. This is a launch-scope feature, independent of character level and execution independence.

## Player experience
- Keep Surprise me (roulette) available.
- Add Choose my own adventure as a secondary action on Play.
- Allow a player to choose an eligible saved reel directly or create a simple custom adventure (title, objective, relevant attribute, difficulty and estimated duration). Use the same safety, active-slot, before/after, reflection and assessment rules as other adventures.
- Manual choice does not spend a refusal point. It cannot bypass active-slot limits or replace an outstanding roulette offer to evade refusal rules. Clearly resolve an existing offer using existing rules before starting another adventure.
- Equivalent effort earns equivalent XP, irrespective of origin. No initiative XP multiplier.
- Show initiative progress as a subtle inline indicator in the inventory (bag) header, not on Character. Show the earned milestone, next milestone, and lifetime self-initiated count.
- Celebrate newly earned milestones once, using the existing reward experience. No recurring deadlines, streaks, decay, or character-level prerequisites.

## Permanent milestones
| Completed self-initiated adventures | Achievement |
|---:|---|
| 1 | First Steps |
| 5 | Taking Root |
| 15 | Finding Your Way |
| 30 | Growing Wild |
| 50 | Free to Bloom |

After 50, keep counting lifetime self-initiated adventures without adding new milestone tiers. Roulette remains available indefinitely.

## Data and rules
- Persist immutable origin on acceptance: roulette, manual_reel, self_created, or unknown for legacy data.
- Preserve origin in active quests and completed history, across app restarts and backups.
- Count each distinct completed adventure once; successful, partial and genuinely attempted unsuccessful outcomes qualify. Abandoned/refused/merely accepted adventures do not.
- Unknown legacy origins do not count retroactively. No inferred backfill. Preserve all existing XP, history and media.
- Sandbox and Adventure remain separate.
- Track initiative separately from the existing execution independence assessment; assistance, accessibility accommodations and group activities do not disqualify self-initiated adventures.
- Derive or persist earned achievements idempotently; opening the app or replaying reward screens must not duplicate celebration.

## Acceptance tests
- Roulette, manually selected eligible reel and custom adventure persist correct origins.
- Same mission and assessment yield identical XP regardless of origin.
- Manual start respects capacity, safety and pending-offer/refusal rules; cannot duplicate an active reel.
- Completion at thresholds 1, 5, 15, 30 and 50 grants the correct milestone exactly once; failed genuine attempts count, abandon does not.
- Legacy saves load unchanged and unknown origins contribute zero initiative credit.
- Restart, backup/restore and sandbox separation preserve correct counts.
- Maestro covers both starting paths, completion, inventory milestone display and existing roulette flow. Android and iOS-compatible controls; no secrets or new paid AI calls required for basic manual creation.

## Scope and sequencing
Required for MVP release. Implement in a separate feature PR after the progression engine contract is settled, then align inventory and reward visuals with the Growth Experience epic. Do not change the XP curve, skill mastery, gift system, collection sync, or backend in this PR. Exact custom-adventure validation and visual layout are implementation decisions to review before marking ready. This initial draft records the approved scope, not working application code.
