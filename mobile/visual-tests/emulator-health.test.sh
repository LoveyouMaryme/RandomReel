#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/emulator-health.sh"
launcher='mCurrentFocus=Window{123 u0 Application Not Responding: com.google.android.apps.nexuslauncher}'
app='mCurrentFocus=Window{123 u0 com.randomreel.app/com.randomreel.app.MainActivity}'
app_anr='mCurrentFocus=Window{123 u0 Application Not Responding: com.randomreel.app}'
failure='[Failed] RandomReel visual smoke journey (34s) (Assertion is false: "Active quests" is visible)'
launcher_anr_focus "$launcher"
sidebloom_focus "$app"
retryable_launcher_failure "$failure" "$launcher" 'ANR in com.google.android.apps.nexuslauncher'
if launcher_anr_focus "$app_anr"; then exit 1; fi
if sidebloom_focus "$launcher"; then exit 1; fi
if retryable_launcher_failure "$failure" "$app" 'ANR in com.google.android.apps.nexuslauncher'; then exit 1; fi
if retryable_launcher_failure 'Assertion is false: "Level 3" is visible' "$launcher" ''; then exit 1; fi
for error in 'ANR in com.randomreel.app' 'Process: com.randomreel.app, PID: 123' 'Unable to load script'; do
  if retryable_launcher_failure "$failure" "$launcher" "$error"; then exit 1; fi
done
echo 'Emulator health policy tests passed'
