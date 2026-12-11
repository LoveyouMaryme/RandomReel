#!/usr/bin/env bash
set -euo pipefail
# Deliberately only run against the disposable GitHub-hosted emulator.
[[ "${GITHUB_ACTIONS:-}" == true ]]
[[ "$(adb shell getprop ro.kernel.qemu | tr -d '\r')" == 1 ]]
mkdir -p visual-results/maestro
trap 'adb logcat -d > visual-results/logcat.txt || true' EXIT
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
adb shell am start -W -n com.randomreel.app/.MainActivity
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
adb unroot
adb wait-for-device
maestro test --format junit --output "$PWD/visual-results/junit.xml" --test-output-dir "$PWD/visual-results/maestro" visual-results/workspace/smoke.yaml
