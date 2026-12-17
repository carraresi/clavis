#!/usr/bin/env bash
set -euo pipefail
test "$EXPO_PUBLIC_CLAVIS_DEVICE_PILOT" = 1
test -z "${EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY:-}"
tools=$(find "$ANDROID_HOME/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -1)
unsigned=android/app/build/outputs/apk/release/app-release-unsigned.apk
test -s "$unsigned"
python3 scripts/check-android-runtime.py "$unsigned" wdk/generated/worklet.bundle.js
apk=Clavis-Lab.apk
out=dist/lab
mkdir -p "$out"
temporary=$(mktemp -d)
trap 'rm -rf "$temporary"' EXIT
# Single-run disposable signature, never a store or production signing key.
export LAB_PASSWORD=$(openssl rand -hex 32)
keytool -genkeypair -alias lab -keystore "$temporary/lab.p12" -storetype PKCS12 \
  -storepass:env LAB_PASSWORD -keyalg RSA -keysize 3072 -validity 90 \
  -dname 'CN=Clavis Disposable Android Lab'
"$tools/apksigner" sign --ks "$temporary/lab.p12" --ks-pass env:LAB_PASSWORD \
  --ks-key-alias lab --v4-signing-enabled false --out "$out/$apk" "$unsigned"
unset LAB_PASSWORD
cd "$out"
"$tools/apksigner" verify --verbose --print-certs "$apk" > certificate.txt
"$tools/aapt" dump permissions "$apk" > permissions.txt
"$tools/aapt" dump badging "$apk" > "$temporary/badging"
grep -F "package: name='com.rodrigocarraresi.clavis.pilot.offline'" "$temporary/badging"
grep -F "sdkVersion:'29'" "$temporary/badging"
grep -F "android.permission.CAMERA" permissions.txt
grep -F "android.permission.USE_BIOMETRIC" permissions.txt
if grep -Eq 'android\.permission\.(INTERNET|ACCESS_NETWORK_STATE|RECORD_AUDIO|SYSTEM_ALERT_WINDOW|READ_MEDIA_IMAGES|READ_EXTERNAL_STORAGE|WRITE_EXTERNAL_STORAGE)' permissions.txt; then
  echo 'Unexpected permission' >&2
  exit 1
fi
if grep -q 'application-debuggable' "$temporary/badging"; then exit 1; fi
unzip -Z1 "$apk" > "$temporary/entries"
grep -Fx 'assets/index.android.bundle' "$temporary/entries"
for abi in arm64-v8a x86_64; do
  grep -Fx "lib/$abi/libbare-kit.so" "$temporary/entries"
done
sha256sum "$apk" | tee SHA256SUMS
cat certificate.txt permissions.txt
