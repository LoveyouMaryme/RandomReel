# PR22: SideBloom rewards design

## Approved design and device-review revisions

Love selected reward layout **B** and the sliding milestone notification design on December 12, 2026. Implementation authorized after design review. Sound tuning remains provisional pending device feedback; do not merge before approval.

### PR22: Rewards
- One cream reward card: "Adventure complete!", large gold +XP, overall level and XP progress, then compact attribute rows. Use the existing SideBloom forest green, cream and gold palette.
- Overall progress bar 12px high, full available width. Attribute progress bars 4px high, shorter inside compact rows with a circular icon at left, attribute name and level, XP progress caption and gold gain at right. Keep all bars gold with neutral beige tracks; text remains neutral.
- Animate overall progress first, then each affected attribute in sequence with a chime. Use real earned values and existing level thresholds, including boundary crossings. No job/hobby XP bars or numerical gains on this card; "hobby" in the compact rows means the five attributes, not jobs.
- Keep overall player level-up as the existing separate golden crown celebration. Preserve progression calculations, saved rewards, refusal recovery, and journal navigation.
- Job/skill discoveries and actual level-ups appear as small top notifications instead of separate modal cards: NEW SKILL DISCOVERED, SKILL LEVEL UP, NEW JOB UNLOCKED, JOB LEVEL UP. Show the real name, level for level-ups, appropriate icon, neutral text, cream card, subtle gold accent. Slide down, chime, hold briefly, slide back up; queue multiple milestones sequentially. Respect audio and reduced-motion settings. Do not invent a skill level-up or alter mastery rules; verify the existing skill milestone model before implementation.

- Hobby (attribute) level-ups use a dedicated full-screen celebration, not a banner, as approved by Love. Reuse the dark forest/gold player-level celebration, spinning large pastel attribute icon instead of crown, gold particles and smaller hobby crescendo, HOBBY LEVEL UP, hobby name, attained level and checkmark. One screen per changed hobby after the summary and any player/slot celebration; skills/jobs retain the queued sliding banners on the summary. Detect actual threshold crossings from before/after XP. Preserve XP, skill mastery, persisted job/skill discoveries, overall crown flow and reduced-motion handling. No duplicate hobby banner.

### Device-review revisions
- Overall level label left of 12px bar, small right-aligned XP below; no next-level label. All reward counters use current-level progress and capacity (e.g. 180 / 300 XP at Level 2 with lifetime XP 280). No progression changes.
- Existing XP muted gold #B49458; earned portion lighter gold #EBD18B; remaining neutral #E2DBCE. At a threshold fill to the boundary, reset to new level, then show earned remainder only.
- Refusal recovery (approved revision): show a small top-right wallet only when a refusal point is actually restored. Existing points are muted gold diamonds, empty points gold outlines, recovered point starts as an empty outline, then fills upward with lighter gold over 480ms when XP finishes, bounces once over 850ms, and three tiny staggered gold stars shimmer continuously on 2.4s cycles until the reward card closes. Stop animations on unmount; reduced-motion displays the final fill without bouncing or shimmer. Chime only once, never per shimmer. No visible text or numbers, no separate row or notification. Keep the delicate recovery chime without vibration, real wallet capacity, accessible balance and recovery announcement, reduced-motion support. Capacity increases retain the separate slot celebration.
- Reward-only sounds (approved hybrid revision): cozy plucked ascending notes for both overall and hobby XP, with quieter hobby volume. One melody per complete XP gain, sharing the total 1250ms overall / 850ms hobby animation budget across all level segments; do not restart or resolve at a level boundary. Trigger exactly one warm completion chord after final bar state, leave its 275ms tail before advancing. Start animation after audio seek/play request, with actual device latency still to validate. Moving pale-gold leading highlight and emphasized tabular XP counter only while filling. Reduced motion skips the fill melody and uses the single resolution. No vibration for either fill or resolution. Confirmation is silent with one light haptic (approved final revision). Hobby full-page cozy melody ~1.25s + gentle pulse; player crown crystalline magical crescendo ~1.95s + stronger celebration; discovery/job level banners soft chime without vibration. Sound/vibration switches respected. Keep earlier Play/Assessment sounds unchanged. Sound descriptors adjustable; device review required.
- Keep current player/slot then hobby celebration order if both earned; no automatic merge.

### Shared visual rule for future PRs
Use attribute colors **only for icons and their pastel icon containers**, including related skills/jobs. Keep XP bars, progress tracks, labels, numbers, surfaces and other elements neutral/gold as before. Do not recolor previously approved modules without explicit approval. Apply this rule when designing later Journal, Character, Inventory and other relevant modules.

| Attribute | Icon background | Icon foreground |
|---|---|---|
| Social | #F1E0E5 | #A36C80 |
| Physical | #F4E1D1 | #B47B4D |
| Creativity | #E9E1F1 | #8971A5 |
| Intellectual | #E0E9EE | #52788B |
| Manual | #E0EBDD | #46754A |

Use the related skill/job's established primary attribute where available. If the relationship is unavailable or ambiguous, confirm mapping or use a neutral icon; do not fabricate taxonomy associations. Suggested icon metaphors: people, movement, palette, mind, hand; retain existing approved icons when available.

### Wallet test stability
- The Android smoke test accepts the wallet in any valid phase on arrival, then requires the final restored state. Maestro's tap can settle after the brief initial empty state, especially with emulator animations disabled. Pure reward tests still check the initial empty and recovered balance; no visual baseline or app animation is changed.

### Emulator reliability
- Wait for boot animation and package manager readiness, allow a 10s settling period, and require three consecutive foreground checks. Recover only from an explicitly focused Pixel Launcher ANR. Retry Maestro once only if the initial Active quests assertion failed, the launcher ANR is still focused, and no SideBloom ANR, app process crash, or bundle-load error is in the attempt logs. Preserve both attempts and preflight logs; never suppress app failures or change approved visual assertions.

### Acceptance checklist
- [ ] Combined reward card matches option B; overall bar visibly larger than secondary bars.
- [ ] No job XP details; milestone notifications use shared icon colors only.
- [ ] Multiple attributes and notifications display without overlap; real values and level crossings tested.
- [ ] Existing overall crown, journal navigation, reward persistence and game calculations unchanged.
- [ ] CI, Maestro reward flow/checkpoints, and actual Android device validation.
- [ ] Play, Active Quest, Assessment and other approved screens unchanged.
- [ ] Love approves the final implementation before squash merge.

Implementation remains a draft pending CI, Android and Love's approval.
