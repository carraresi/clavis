#!/usr/bin/env bash
# Only a new, disposable Android virtual device on a GitHub-hosted runner.
set -euo pipefail
test "${GITHUB_ACTIONS:-}" = true
(cd dist/lab && sha256sum --check SHA256SUMS)
sdk="$ANDROID_HOME"
export PATH="$sdk/cmdline-tools/latest/bin:$sdk/emulator:$sdk/platform-tools:$PATH"
export ANDROID_SERIAL=emulator-5554
test -c /dev/kvm
sudo chown "$USER" /dev/kvm
image='system-images;android-35;google_apis;x86_64'
sdkmanager --install "$image" >/dev/null
echo no | avdmanager create avd --name clavis_lab --package "$image" --device pixel_6
emulator -avd clavis_lab -port 5554 -no-window -no-boot-anim -no-audio -no-snapshot \
  -gpu swiftshader_indirect -camera-back none -camera-front none > "$RUNNER_TEMP/avd.log" 2>&1 &
pid=$!
trap 'kill "$pid" || true' EXIT
timeout 120 adb wait-for-device
for i in {1..90}; do
  if adb shell getprop sys.boot_completed | grep -q '1'; then break; fi
  sleep 2
done
adb shell getprop sys.boot_completed | grep -q '1'
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb install dist/lab/Clavis-Lab.apk
id=com.rodrigocarraresi.clavis.pilot.offline
adb shell am start -W -n "$id/.MainActivity"
# Use only a disposable wallet. Never capture account screens, backup codes or key material.
python3 scripts/emulator-check.py
