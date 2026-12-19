# Independent treasure rewards (MVP)

Rewards celebrate effort, not player level. First coupon at 800 earned XP, then every additional 1600 XP. Carry overflow; never subtract character XP. Persist awards and redemption atomically; deduplicate completion events. No expiry or inactivity penalties.

## UI
- Header: coupon counter beside diamonds, opens dedicated Rewards page even at zero.
- Character: featured treasure in the Your treasures section after Your discoveries.
- Explore: counter only, no reward banner. No new bottom navigation tab.
- Rewards: featured gift image, sage progress bar, milestone trail 0/25/50/75/100; smaller 50% marker; gold gift endpoint. Manual wishlist, Instagram collection imports separate from adventures, selection without progress loss, coupon wallet and redemption history. Earn even with empty wishlist. One coupon per gift initially.
- Completion: advance gift progress after character XP; 25% soft chime/sparkles, 50% silent check, 75% warmer chime/pulse, 100% magical gift opening and coupon flying to header. Only full award warrants separate celebration. Level-up: compact optional reminder. Five-level prestige remains separate.

## Validation
Test first and recurring thresholds, overflow, multiple crossings, deduplication, restart/sync, redemption, empty wishlist, changing target, Android/iOS, reduced motion and sound settings. Thresholds are beta hypotheses. Avoid pressure to purchase; free experiences supported.
