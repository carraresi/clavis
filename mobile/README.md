# Clavis mobile pilot

**Development devices only.** This pilot tests the boundary between signing in to Clavis and opening a wallet on your phone. The account and the local wallet have separate access checks. Only a disposable Bitcoin regtest wallet can be backed up and restored on the native app. Receiving and sending real funds remain disabled.

The app presents digital dollars first, then bitcoin and tokenised gold. All amounts on these screens are examples. Only the Bitcoin regtest module is configured in the native pilot. The [local payment tests](../payments/README.md) cover the other assets separately. There is no investment flow.

## Android runtime compatibility

The Android lab uses react-native-bare-kit 0.15.6 (Bare 1.33.4). The npm overrides keep native worklet dependencies within that runtime’s API. For this offline Android build, use `EXPO_PUBLIC_CLAVIS_DEVICE_PILOT=1 node scripts/bundle-offline.mjs` in a clean, isolated npm install. The script defers bare-worker’s nested worker preparation until construction, because eager traversal loses the Android addon mapping on this runtime. It checks the exact dependency source, restores it after packaging and verifies the generated module. The address lab does not use nested workers. Revisit this workaround before enabling any features that require them. Before signing, the build compares each linked Android addon's imports against the runtime shipped for both supported architectures. After installing, the emulator checks that reopening the app after process termination requires authentication again. Repeat both checks when updating the runtime or WDK.

## Try Clavis Lab on Android

[Guia em português para testar em dois celulares](TESTE-ANDROID.md)

The offline lab has its own application ID, `com.rodrigocarraresi.clavis.pilot.offline`. It has no website session or internet permission. The account pilot below uses a separate ID and storage. Neither app imports money, history or credentials from the simulator.

1. Use two Android phones with screen locks. Android 11 or later is recommended. Android 10 requires a strong biometric. The APK includes arm64-v8a and x86_64.
2. Open a successful **Android recovery lab** run in [GitHub Actions](https://github.com/carraresi/clavis/actions). Download **Clavis-Lab-Android** while signed in. Extract it and verify the APK checksum against the signing step of that same run. Use the same APK on both phones.
3. Choose **Test recovery**. **Practise payments** opens a separate simulator. You can complete the recovery test in airplane mode. The app asks for camera access only if you choose to scan.

The download expires after 14 days. Each run uses a disposable signing key. A later build cannot update an earlier one in place. Uninstalling removes local wallet data. Check recovery on a second device before removing a build you still need. Never import a real wallet, send money or disable device security checks.

The [build workflow](../.github/workflows/android-lab.yml) sets `EXPO_PUBLIC_CLAVIS_DEVICE_PILOT=1` in a clean environment. It rejects Clerk keys, builds a standalone release and checks its signature, package, permissions, native libraries and embedded bundle. Four disposable Android emulators run independent checks on the same APK.

- **File** tests a password-protected export using Android's system picker, byte-for-byte readback, recovery after clearing only the disposable emulator app's storage, and reauthentication after process restart.
- **PIN** checks creation, re-opening and background locking.
- **Fingerprint** enrolls a simulated fingerprint in Android Settings, verifies that another fingerprint leaves the challenge open and unlocks with the enrolled one.
- **Restore** creates a regtest wallet in a separate Node process, encodes and decodes the two QR images in memory and rejects a mixed pair. The source exits before the emulator enters the decoded parts through the paper form. The app verifies the reference, restores, locks, reopens after a process restart and displays both backup screens. The test switches apps to check that the wallet locks again. The decoder is checksum-verified and never bundled into the app.

Physical checks remain necessary for biometrics, storage, camera use and recovery between devices.

## Save a protected Android lab file

Use **Save backup** with a unique password of 15–128 characters. Keep the password separate. Choose a file location outside the phone, or transfer the encrypted file yourself. Android can offer a configured Drive provider. If using email, attach only the encrypted file to a message to yourself. Download the attachment on a fresh lab device before choosing **Restore test wallet → Open backup file**. The file and password together recover the test wallet. An email code or a local device PIN alone cannot recover it. Clavis cannot reset a lost backup password.

The offline APK never signs into cloud storage or sends mail. The system document picker handles a single document. The app verifies the saved bytes immediately. This does not verify remote sync. Confirm the separate copy on another device before relying on it. The account pilot still uses separate test credentials, QR or paper. Never use production assets.

The version 1 lab envelope protects the complete CV8R test record and reference with AES-256-GCM, a fresh 16-byte salt and 12-byte nonce, and PBKDF2-HMAC-SHA256 with 600,000 iterations. The fixed header is authenticated. Input is bounded to 512 bytes. The Android bridge decrypts only after device approval on an empty slot. WDK checks the derived regtest reference before saving. An attacker holding a file can try passwords offline. This pilot needs independent review, including password strength, device performance, provider behavior, JS memory and recovery portability. It does not implement WDK Cloud Backup or Rabby's format.

## Review the screens

Use Node.js 24 and npm 11. From `mobile/` run the following commands.

```sh
npm ci --ignore-scripts
npm run preview
```

Open `dist/review/index.html` or serve that directory locally. Add `?lang=en` for English. The language switch works on every screen. The preview has no authentication client, wallet runtime or external requests. The build checks its dependency list. Login fields are read-only. In **Explore the wallet**, match the sample reference after switching phones, receive 25 practice dollars from Alex, then choose **Send a gift**. Select Maya, tap **Half** and review the fee before confirming. Switching languages leaves your exercise in place. Exit or reload to clear the in-memory activity.

The four digits illustrate checking an identity. They cannot restore a wallet or authorise payments. The QR encodes inert sample text. All balances, fees and receipts on these screens are simulated. The rehearsal uses integer units. The example token fee comes from a test ETH allocation and the example bitcoin fee comes from the bitcoin balance. The [test runner](../scripts/rehearsal.spec.mjs) replays selected amounts with the isolated WDK fixtures. No app requests reach that runner.

## Check the native code

```sh
npm run wdk:bundle
npm run check
npm test
npm run bundle:check
```

The last command checks Metro exports for Android and iOS. Neither export verifies a native build, device storage or passkey support. Regenerate the WDK worklet after changing the lockfile, WDK packages or allowlist. Keep generated files out of version control.

## Configure the separate Clerk development app

Leave `EXPO_PUBLIC_CLAVIS_DEVICE_PILOT` unset for these steps. The lab APK cannot sign in to Clerk.

1. Use a disposable Clerk development account. Enable email codes and register the pilot app in the development instance. The pilot supports existing accounts only. Set `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` in your local environment to the development publishable key. Never include a secret key. A missing key launches the UI review and a production key fails the build.
2. Follow the [Clerk passkey guide](https://clerk.com/docs/reference/expo/passkeys) for each device platform. The pilot uses `com.rodrigocarraresi.clavis.pilot`. Register the Android package and the SHA-256 fingerprint of the signing certificate. For iOS, configure the team and bundle identifier, associated domains and signing. Verify the app association for the development instance. Only then set `EXPO_PUBLIC_CLERK_PASSKEYS=enabled` and rebuild. Without this flag or a supported device, use email.
3. Build the [WDK worklet and native app](https://docs.wdk.tether.io/start-building/react-native-quickstart/). Use `npm run android -- --device` on Android with API 29 or later. Use `npm run ios -- --device` on a Mac with Xcode and an iOS 16.4 or later device. Expo Go lacks the required native modules. Regenerate any existing native projects after configuration changes.
4. Sign in, optionally enrol a passkey, then choose to create a disposable wallet. Approve the separate OS prompt. Switch apps and return to check that the wallet is locked. Sign out and repeat with another test account on the same phone.

The pilot accepts `clavis-pilot://practice/pt-BR` or `clavis-pilot://practice/en` only as a language preference on cold start. Any other input falls back to the device language. The custom scheme carries no authority. The production simulator has no handoff button. Verified app links are pending.

## Access boundaries

- **Account** — Clerk handles email codes and platform passkeys. The app uses the Expo token cache and waits for an active session without pending tasks. A failed sign-out keeps the wallet hidden. An email reset cannot recreate keys.
- **Wallet** — [WDK React Native Core](https://docs.wdk.tether.io/tools/react-native-core/) manages local creation, storage, unlock and lock. The app requests device verification before creation and unlock. In the account app, a hash of the case-sensitive account ID names the local wallet. Clavis Lab reserves one local test slot. This is a lookup key only. Key material comes from WDK. For a different issuer, use a fresh development installation and separate test data.
- **Lifecycle** — Backgrounding, signing out or changing accounts closes access. Outstanding prompts cannot open a different session. App-level gating does not prove hardware-backed key isolation. Inspect device storage, native logs, screen capture, task switching and backup behaviour before a wider pilot.
- **Network** — The worklet permits only Bitcoin address derivation on regtest with no usable provider. The device account displays no address or payable QR code. There is no payment submission, seed input, analytics or CRM integration. Review WDK beta dependencies before every release.

## Device checklist

| Test | Required outcome |
| --- | --- |
| Cancel an email code, passkey or device prompt | No wallet opens. Email remains available when a passkey fails. |
| Lock the screen or switch apps during a prompt | A late response cannot restore access. A fresh check is required. |
| Sign out, change accounts and restart | Account B cannot see A’s wallet. Returning to A prompts to unlock the original wallet. |
| Change language while unlocked | The wallet stays associated with the same account. The next prompt uses the new language. |
| Disable device verification or interrupt local storage | No silent replacement wallet and no authorisation by email alone. |
| Sign in on a second device | No automatic restoration. No account data, practice balance or history becomes a wallet balance. |

Record device model, OS, build, language and outcome. Never include account identifiers, credentials, recovery words or private keys in test evidence.

## Restore a disposable Bitcoin wallet

Use Clavis Lab on both phones or use the account pilot on both with a disposable development session. Set up the second phone with an empty slot. Never share a photo, screen recording, recovery material or wallet reference.

1. On phone A choose **Create test wallet**. Approve the device prompt. Select **Transfer or back up**, then **Show QR A** and approve the second prompt.
2. On phone B choose **Restore test wallet** before creating anything. Tap **Scan QR A**. Compare the reference on both phones. Cancel if the references differ.
3. On phone A select **Show part B**. On phone B choose **Match confirmed. Scan QR B**. Scan the second code and check the reference again. Tap **Confirm and restore** and approve the device prompt.
4. Look for **Wallet restored** on phone B. The app checks the first regtest address in a temporary wallet, saves the wallet and locks it. Unlock it again. Switch apps, return and check that you must unlock it once more. Phone A still holds its original copy.
5. With another empty test slot, repeat with camera permission denied. Use **Create paper backup** on A and **Use paper codes** on B. Write each part on a separate sheet. Copy the reference, preserve letter case and omit the printed prefixes when entering the parts. Keep the sheets separate. Each displayed part closes after two minutes. Manual entry times out after two minutes without edits.

Repeat with a mismatched pair, an incorrect reference and an interrupted prompt. Check that no existing wallet is replaced. Record only the build, operating system, language and outcome.

### Backup format and limits

Part A is WDK-encrypted entropy. Part B is its separate encryption key. Having both is sufficient to reconstruct the private material. This is not a threshold scheme. The short reference is a consistency check against the first Bitcoin regtest address. It is not an authentication factor. The prefixes identify the format only. They do not authenticate the source. Manual transcription is for engineering checks. Native memory, input methods and screen protection need independent review. JavaScript strings cannot be reliably erased.

The tests exercise disposable WDK handlers and reject wrong credentials, corrupted copies, wrong references, interruptions and occupied slots. The [independent process test](../payments/recovery-process.spec.js) separately exercises Bitcoin and local token recovery with WDK Utils and a different in-memory format. It cannot import the phone codes. Neither test certifies hardware or third-party wallet compatibility.
