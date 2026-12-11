# Android visual regression testing

This suite runs against the same release APK that Android CI already builds. Maestro runs locally on the disposable GitHub Actions emulator; no Maestro Cloud account or API key is required. No production app code or personal data is changed.

## First run: approve screenshots

1. Open the Android APK workflow run and download the **RandomReel-Visual-Review** artifact.
2. Inspect the actual emulator screenshots in the Maestro results directory (play, journal list/gallery/detail, character, quest before/during/after, assessment, selected assessment, offer).
3. Copy only explicitly approved PNGs into `mobile/visual-tests/baselines/<checkpoint>.png`, and add their checkpoint names to `approved.json`.
4. Commit these files in a reviewed PR. The next run inserts Maestro assertScreenshot checks at the corresponding capture points (99.5% similarity). Missing approved files/checkpoints are errors. Unapproved screenshots are captured but not compared.

**Never overwrite an approved image merely to make CI pass.** Intentional visual changes require user approval; review baseline changes in the PR. The suite starts with an empty manifest, so initial runs are capture-only. CI cannot infer user approval.

## Reproducibility

Pinned Maestro 2.6.1 with SHA-256 verification, Android API 35 Google APIs x86_64 emulator, fixed 1080x2400 resolution, 420 dpi, default font scale, light theme, demo clock. A synthetic SQLite fixture supplies sample quests, XP and known jobs/skills without Instagram network access. Sample reel art uses the app's existing fallback icons; real thumbnails are not tested in this initial fixture. The workflow seeds only a fresh CI emulator, never a connected personal device. The production APK is unchanged.

## Scope

Initial smoke journey checks the Play, Journal and Character pages, quest stages, assessment selections and a roulette offer. Baselines are not yet collected. Real microphone, native camera, keyboard insets, audio quality, vibration, animation timing and the complete reward sequence need additional dedicated flows or device checks. Screenshot similarity is not a replacement for behavioral assertions or small-region checks. Add those in each module's visual PR.

Run the Android APK workflow to test. The separate Maestro job starts after the APK build succeeds and uploads its results even on failure. For local flow authoring use Maestro Studio on an explicitly disposable emulator; the CI seeding script intentionally refuses to run outside GitHub Actions.
