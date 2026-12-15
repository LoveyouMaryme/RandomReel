#!/usr/bin/env bash
set -euo pipefail
# Deliberately only run against the disposable GitHub-hosted emulator.
[[ "${GITHUB_ACTIONS:-}" == true ]]
[[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]]
mkdir -p visual-results/maestro
source mobile/visual-tests/emulator-health.sh
trap 'adb logcat -d > visual-results/logcat.txt || true; adb shell dumpsys window > visual-results/final-windows.txt || true' EXIT

# Wait for the framework and package manager, not only the boot-complete flag.
boot_ready=false
for i in $(seq 1 30); do
  bootanim="$(adb shell getprop init.svc.bootanim | tr -d '\r')"
  if [[ "$(adb shell getprop sys.boot_completed | tr -d '\r')" == 1 ]] &&
     [[ "$bootanim" == stopped || -z "$bootanim" ]] &&
     adb shell cmd package resolve-activity --brief -a android.intent.action.MAIN -c android.intent.category.HOME | grep -q '/'; then
    boot_ready=true; break
  fi
  sleep 2
done
[[ "$boot_ready" == true ]]
sleep 10

# Only intervene on a positively identified launcher ANR, on this disposable emulator.
recover_launcher() {
  local focus="$1"
  launcher_anr_focus "$focus" || return 1
  echo 'Recovering from confirmed Pixel Launcher ANR'
  adb shell am force-stop --user 0 com.google.android.apps.nexuslauncher
  sleep 2
}
ensure_foreground() {
  local focus stable=0 recovered=false
  adb shell am start -W -n com.randomreel.app/.MainActivity
  for i in $(seq 1 30); do
    focus="$(adb shell dumpsys window | tr -d '\r')"
    if launcher_anr_focus "$focus"; then
      [[ "$recovered" == false ]] || return 1
      recover_launcher "$focus"
      recovered=true; stable=0
      adb shell am start -W -n com.randomreel.app/.MainActivity
    elif sidebloom_focus "$focus"; then
      stable=$((stable+1))
      [[ "$stable" -lt 3 ]] || return 0
    else
      stable=0
    fi
    sleep 2
  done
  echo 'SideBloom never reached stable foreground focus' >&2
  return 1
}
maestro --version
adb install -r visual-apk/app-release.apk
adb shell wm size 1080x2400
adb shell wm density 420
adb shell settings put system font_scale 1.0
adb shell cmd uimode night no
adb shell settings put global sysui_demo_allowed 1
adb shell am broadcast -a com.android.systemui.demo -e command enter
adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0900
adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
node mobile/visual-tests/fixture.mjs "$RUNNER_TEMP/randomreel-fixture.db"
# Start the unmodified release APK once, so Expo creates its own SQLite directory.
ensure_foreground
adb root
adb wait-for-device
[[ "$(adb shell id -u | tr -d '\r')" == 0 ]]
db=''
for i in $(seq 1 40); do
  db="$(adb shell 'find /data/user/0/com.randomreel.app -name randomreel-mobile.db -type f 2>/dev/null | head -n 1' | tr -d '\r')"
  [[ -n "$db" ]] && break
  sleep 1
done
[[ "$db" == /data/user/0/com.randomreel.app/*/randomreel-mobile.db ]]
adb shell am force-stop com.randomreel.app
adb push "$RUNNER_TEMP/randomreel-fixture.db" /data/local/tmp/randomreel-fixture.db
# Preserve the app-created database inode, owner and SELinux label.
adb shell "cat /data/local/tmp/randomreel-fixture.db > '$db' && rm -f '$db-wal' '$db-shm' '$db-journal' /data/local/tmp/randomreel-fixture.db"
# Exercise the exported share receiver on the installed release APK.
adb shell cmd package query-activities --brief -a android.intent.action.SEND -t text/plain | grep -q 'com.randomreel.app/.QuickSaveActivity'
# Start from another task with SideBloom stopped, as a real external share would.
adb shell input keyevent KEYCODE_HOME
adb shell am force-stop com.randomreel.app
adb shell am start -W -a android.intent.action.SEND -t text/plain -n com.randomreel.app/.QuickSaveActivity --es android.intent.extra.TEXT 'https://www.instagram.com/reel/SideBloomTest25/?igsh=synthetic'
sleep 1
adb shell dumpsys window > visual-results/quick-save-return-window.txt
if sidebloom_focus "$(cat visual-results/quick-save-return-window.txt)"; then
  echo 'Quick Save unexpectedly opened the main SideBloom activity' >&2
  exit 1
fi
adb shell am start -W -a android.intent.action.SEND -t text/plain -n com.randomreel.app/.QuickSaveActivity --es android.intent.extra.TEXT 'https://m.instagram.com/reels/SideBloomTest25/'
inbox=/data/user/0/com.randomreel.app/files/sidebloom-intake
adb shell "cat '$inbox/SideBloomTest25.json'" | tr -d '\r' > visual-results/quick-save.json
node -e 'const a=require("./visual-results/quick-save.json");if(a.url!=="https://www.instagram.com/reel/SideBloomTest25/")process.exit(1)'
[[ "$(adb shell "find '$inbox' -name 'SideBloomTest25.json' | wc -l" | tr -d '\r' | xargs)" == 1 ]]
# Leave the synthetic link for the UI smoke test to review and discard.
adb unroot
adb wait-for-device
ensure_foreground
adb logcat -d > visual-results/preflight-logcat.txt
# Keep startup diagnostics, then isolate logs for this attempt.
adb logcat -c
run_maestro() {
  local dir="$1"
  mkdir -p "$dir"
  maestro test --format junit --output "$dir/junit.xml" --test-output-dir "$dir/maestro" visual-results/workspace/smoke.yaml 2>&1 | tee "$dir/console.txt"
}
if run_maestro "$PWD/visual-results/attempt-1"; then
  cp visual-results/attempt-1/junit.xml visual-results/junit.xml
else
  first_status=$?
  adb logcat -d > visual-results/attempt-1/logcat.txt
  adb shell dumpsys window > visual-results/attempt-1/windows.txt
  cp visual-results/attempt-1/junit.xml visual-results/junit.xml 2>/dev/null || true
  focus="$(cat visual-results/attempt-1/windows.txt)"
  if ! retryable_launcher_failure "$(cat visual-results/attempt-1/console.txt)" "$focus" "$(cat visual-results/attempt-1/logcat.txt)"; then
    exit "$first_status"
  fi
  echo '::warning::Retrying once after confirmed Pixel Launcher ANR at the initial assertion'
  # No quest interactions occurred: the first assertion failed. Preserve the
  # seeded database and restart only the process; do not clear app data.
  recover_launcher "$focus"
  adb shell am force-stop com.randomreel.app
  ensure_foreground
  adb logcat -c
  if run_maestro "$PWD/visual-results/attempt-2"; then
    cp visual-results/attempt-2/junit.xml visual-results/junit.xml
  else
    second_status=$?
    cp visual-results/attempt-2/junit.xml visual-results/junit.xml 2>/dev/null || true
    exit "$second_status"
  fi
fi
