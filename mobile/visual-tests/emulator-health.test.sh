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

# Simulate a transport closing on unroot even though adbd successfully
# restarts, then verify that persistent root access fails closed.
mock_dir="$(mktemp -d)"
trap 'rm -rf "$mock_dir"' EXIT
export MOCK_ADB_UID="$mock_dir/uid"
export MOCK_ADB_FAIL="$mock_dir/fail"
cat > "$mock_dir/adb" <<'MOCK'
#!/usr/bin/env bash
case "$1" in
 wait-for-device) exit 0;;
 shell) cat "$MOCK_ADB_UID";;
 root) echo 0 > "$MOCK_ADB_UID"; exit 1;;
 unroot) [[ -e "$MOCK_ADB_FAIL" ]] || echo 2000 > "$MOCK_ADB_UID"; exit 1;;
 *) exit 1;;
esac
MOCK
chmod +x "$mock_dir/adb"
export PATH="$mock_dir:$PATH"
sleep(){ :; }
echo 2000 > "$MOCK_ADB_UID"
ensure_adb_uid 0 root
ensure_adb_uid 2000 unroot
echo 0 > "$MOCK_ADB_UID"
touch "$MOCK_ADB_FAIL"
if ensure_adb_uid 2000 unroot; then
  echo 'Unverified privilege transition was accepted' >&2
  exit 1
fi
if ensure_adb_uid 0 unroot; then exit 1; fi
echo 'ADB privilege transition tests passed'
