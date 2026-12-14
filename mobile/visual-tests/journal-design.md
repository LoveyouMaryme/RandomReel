# PR23: SideBloom Journal design

## PR23 design draft — Journal scrapbook and memory timeline

Planning only. Preserve the approved Play, Assessment and Rewards designs. PR22 is a separate draft; coordinate/rebase before implementation. No runtime changes until implementation is requested.

### Active adventure — explicitly approved naming
Rename the existing user-facing Before / During / After stages to **Intention / Journey / Reflection**, with sunrise / compass / book icons respectively. Preserve existing stage keys, persistence, optional initial reflection, locking, assessment gating, keyboard positioning, native media and abandonment rules. Intention locks after confirmation; Reflection unlocks after assessment. This is a scoped extension of PR20, not a redesign. Update visible copy, accessibility labels and relevant tests consistently. Journey and Reflection should allow optional multi-select photo/video import; users may capture media with their normal phone camera and add it later. Reuse the adaptive gallery described below. Reflection remains distinct from editable memories.

### Completed Journal — agreed direction
- Scrapbook-style detail page with **Memories / Reflections / Growth** tabs. Memories is the default.
- Cover defaults to the original Instagram thumbnail unless the user uploads/selects a personal cover. Original reel remains accessible in the first timeline event, regardless of cover.
- Memories: flexible vertical timeline beginning with Adventure accepted (actual acceptance date when available, original reel thumbnail and playback/link), ending with Adventure completed (actual completion date). Do not invent missing legacy timestamps; use neutral missing-date treatment. No repeated completion banner or XP reward.
- Between milestones, display photos/videos in compact galleries, written memories and audio in existing pastel media panels. Users can add multiple photos/videos, audio or notes after completion; support reordering and optional captions without changing acceptance/completion or earned XP. Do not represent upload time as capture time. Preserve locked reflections and assessment.
- Reflections: original Intention and final Reflection, read-only, preserving original media types and contents.
- Growth: reuse actual PR21 assessment icons for outcome, difficulty and independence, without default text labels; accessible names and tap-to-reveal explanation. Remove redundant Adventure complete/+XP banner. Show overall XP once in shared header; attribute contributions in compact neutral/gold rows, actual discoveries only if recorded for that adventure; no job XP bars or invented milestone history.
- Shared PR22 icon color rule: Social #F1E0E5/#A36C80, Physical #F4E1D1/#B47B4D, Creativity #E9E1F1/#8971A5, Intellectual #E0E9EE/#52788B, Manual #E0EBDD/#46754A. Colors for attribute/related job/skill icons and icon containers only; neutral text/surfaces, gold XP. Preserve existing media and assessment palettes. Use established attribute associations, not fabricated mappings.

### Adaptive gallery — agreed layouts
| Media count | Layout |
|---|---|
| 1 | Full width |
| 2 | Side by side |
| 3 | One large tile + two smaller stacked on the side |
| 4 | 2 x 2 square |
| 5 | One large tile + four small tiles in a 2 x 2 square beside it |
| 6 | 3 columns x 2 rows |
| 7+ | Six thumbnail previews; sixth has translucent +N overlay for additional items (N = total minus six) |

For 3 and 5, video takes the large spot when present; if several videos, first video wins, otherwise first item by display order. Keep underlying gallery order stable and open the tapped item correctly despite hero placement. Consecutive photos/videos may be grouped without swallowing text/audio memories. Full-screen viewer: tap photos to enlarge, pinch zoom, swipe between items, tap video for actual playback with controls, play icon and duration where known. Reuse gallery in Journey, Reflection and Journal. Preserve original media files; validate imports and avoid accidental duplication.

### Proposed Journal index (review with Love before implementing details)
SideBloom header, existing bottom navigation, adventure/XP summary, list/gallery toggle, original Instagram thumbnails in list and gallery, date, attribute icon and XP. Search by adventure name and month grouping newest first, colored attribute-icon filters, preserve existing job/attribute contribution navigation. These index refinements originated as the earlier prototype; confirm specifics before locking. No automatic captions or web images in production.

### Validation / scope
- [ ] Rename active stages without changing stored stage identifiers or breaking locked Intention / gated Reflection.
- [ ] Test adaptive layouts for 1–7+ media, mixed video/photo hero priority, overflow, tapped-item identity, full-screen viewer, multiple imports, ordering and post-completion edits.
- [ ] Test accepted/completed timeline anchors and legacy entries with missing dates, cover fallback/selection and original reel access.
- [ ] Test read-only reflections, assessment icon explanations, actual growth data, unchanged XP after memory edits.
- [ ] Test journal search/filter/view persistence and empty states if approved.
- [ ] CI and Maestro screenshots/interaction regression, actual Android device review (native picker/playback/zoom require device validation).
- [ ] Keep previously approved designs unchanged except explicitly approved active-stage naming and memory additions. Obtain Love's approval before merge.

Documentation-only draft.
