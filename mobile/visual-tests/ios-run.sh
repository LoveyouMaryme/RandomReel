#!/usr/bin/env bash
set -euo pipefail
# Run only on a disposable GitHub-hosted simulator, never on a personal device.
[[ "${GITHUB_ACTIONS:-}" == true ]]
[[ "${RUNNER_OS:-}" == macOS ]]
out="$PWD/ios-visual-results"
mkdir -p "$out"
app_id=com.randomreel.app
products="$RUNNER_TEMP/sidebloom-ios/Build/Products/Release-iphonesimulator"
app="$(find "$products" -maxdepth 1 -type d -name '*.app' -print)"
test -d "$app"
xcrun simctl list devices available -j > "$out/devices.json"
udid="$(python3 - "$out/devices.json" <<'PY'
import json, sys, re
devices = json.load(open(sys.argv[1]))['devices']
choices = []
for runtime, rows in devices.items():
    if not re.search(r'\.iOS-26(?:-|$)', runtime):
        continue
    version = tuple(map(int, re.findall(r'\d+', runtime)))
    for d in rows:
        if d.get('isAvailable') and d['name'].startswith('iPhone'):
            choices.append((version, d['name'] == 'iPhone 17', d['name'], d['udid']))
if not choices:
    raise SystemExit('No available iOS 26 iPhone simulator')
print(max(choices)[-1])
PY
)"
echo "Testing disposable simulator $udid"
cleanup() {
  xcrun simctl io "$udid" screenshot "$out/final-screen.png" || true
  xcrun simctl spawn "$udid" log show --last 15m --predicate 'process == "SideBloom" OR process == "SpringBoard"' > "$out/simulator.log" 2>&1 || true
  xcrun simctl shutdown "$udid" || true
}
trap cleanup EXIT
xcrun simctl shutdown "$udid" 2>/dev/null || true
xcrun simctl erase "$udid"
xcrun simctl boot "$udid"
xcrun simctl bootstatus "$udid" -b
xcrun simctl status_bar "$udid" override --time '9:41' --dataNetwork wifi --wifiMode active --wifiBars 3 --cellularMode active --cellularBars 4 --batteryState discharging --batteryLevel 100
xcrun simctl ui "$udid" appearance light
xcrun simctl install "$udid" "$app"
xcrun simctl launch "$udid" "$app_id"
data="$(xcrun simctl get_app_container "$udid" "$app_id" data)"
[[ "$data" == */CoreSimulator/Devices/"$udid"/data/Containers/Data/Application/* ]]
db=''
for i in $(seq 1 45); do
  db="$(find "$data" -name randomreel-mobile.db -type f -print)"
  [[ -n "$db" ]] && break
  sleep 2
done
[[ -f "$db" ]]
xcrun simctl terminate "$udid" "$app_id"
node mobile/visual-tests/fixture.mjs "$RUNNER_TEMP/sidebloom-ios-fixture.db"
# Seed only this freshly erased simulator using the same synthetic fixture as Android.
cp "$RUNNER_TEMP/sidebloom-ios-fixture.db" "$db"
rm -f "$db-wal" "$db-shm" "$db-journal"
maestro --version
maestro --device "$udid" test --format junit --output "$out/junit.xml" --test-output-dir "$out/maestro" mobile/visual-tests/ios-smoke.yaml 2>&1 | tee "$out/console.txt"
