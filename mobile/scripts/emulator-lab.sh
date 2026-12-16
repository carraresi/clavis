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
# Installing a system image does not guarantee that the emulator is installed.
sdkmanager --install emulator platform-tools "$image" >/dev/null
emulator="$sdk/emulator/emulator"
test -x "$emulator"
# The headless QEMU binary still links PulseAudio at startup even with
# -no-audio. Install host libraries on the disposable Ubuntu runner only.
sudo apt-get -o Acquire::Retries=3 update -qq
sudo apt-get -o Acquire::Retries=3 install -y --no-install-recommends \
  libpulse0 libegl-mesa0 libglu1-mesa libxcb-keysyms1 libx11-xcb1 libxkbcommon-x11-0 \
  libxcb-cursor0 libxrandr2 libxcomposite1 libxcursor1 libxi6 libxtst6
"$emulator" -version
"$emulator" -accel-check
ANDROID_AVD_HOME=$(mktemp -d "$RUNNER_TEMP/clavis-avd.XXXXXX")
export ANDROID_AVD_HOME
echo no | avdmanager create avd --name clavis_lab --package "$image" --device pixel_6
"$emulator" -list-avds | grep -Fx clavis_lab
adb start-server
if adb devices | grep -q "^$ANDROID_SERIAL[[:space:]]"; then
  echo 'The test serial is already in use.' >&2
  exit 1
fi

# Keep startup diagnostics separate from the app, credentials and wallet.
log="$RUNNER_TEMP/avd.log"
"$emulator" -avd clavis_lab -port 5554 -no-window -no-boot-anim -no-audio -no-snapshot \
  -accel on -gpu swiftshader -cores 2 -memory 2048 -camera-back none -camera-front none \
  > "$log" 2>&1 &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
deadline=$((SECONDS + 240))
until timeout 5 adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r' | grep -x 1 >/dev/null; do
  if ! kill -0 "$pid" 2>/dev/null || (( SECONDS >= deadline )); then
    echo 'Android emulator failed to boot before app installation.' >&2
    tail -n 80 "$log" >&2
    exit 1
  fi
  sleep 2
done
adb emu avd name | tr -d '\r' | grep -Fx clavis_lab
adb shell input keyevent KEYCODE_WAKEUP
adb shell wm dismiss-keyguard
adb install dist/lab/Clavis-Lab.apk
id=com.rodrigocarraresi.clavis.pilot.offline
adb shell am start -W -n "$id/.MainActivity"
# Use only a disposable wallet. Never capture account screens, backup codes or key material.
python3 scripts/emulator-check.py
