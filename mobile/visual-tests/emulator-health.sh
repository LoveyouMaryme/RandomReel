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
