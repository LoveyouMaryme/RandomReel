#!/usr/bin/env bash
# Narrow recognition: an ANR dialog owned by the emulator's Pixel Launcher,
# not a SideBloom crash, another app's dialog, or an old background ANR log.
launcher_anr_focus() {
  grep -E 'mCurrentFocus=.*Application Not Responding: com\.google\.android\.apps\.nexuslauncher([ }]|$)' <<< "$1" >/dev/null
}
sidebloom_focus() {
  grep -E 'mCurrentFocus=.*com\.randomreel\.app/[^ }]*MainActivity([ }]|$)' <<< "$1" >/dev/null
}
retryable_launcher_failure() {
  local output="$1" focus="$2" logs="$3"
  grep -F 'Assertion is false: "Active quests" is visible' <<< "$output" >/dev/null &&
    launcher_anr_focus "$focus" &&
    ! grep -E 'ANR in com\.randomreel\.app([ :(/]|$)|Process: com\.randomreel\.app([, :]|$)|Unable to load script' <<< "$logs" >/dev/null
}

# adbd restarts on privilege changes. A closed transport can be the result
# of a successful restart; verify the actual shell UID before proceeding.
ensure_adb_uid() {
  local target="$1" command="$2" attempt uid
  [[ "$target" == 0 && "$command" == root || "$target" == 2000 && "$command" == unroot ]] || return 1
  for attempt in 1 2 3 4 5; do
    if timeout 15s adb wait-for-device; then
      uid="$(timeout 10s adb shell id -u 2>/dev/null | tr -d '\r' || true)"
      [[ "$uid" != "$target" ]] || return 0
      timeout 15s adb "$command" || echo "adbd $command transport interrupted; checking actual UID" >&2
    fi
    sleep 2
  done
  if timeout 15s adb wait-for-device; then
    uid="$(timeout 10s adb shell id -u 2>/dev/null | tr -d '\r' || true)"
    [[ "$uid" != "$target" ]] || return 0
  fi
  echo "Could not verify adb shell UID $target after $command" >&2
  return 1
}
