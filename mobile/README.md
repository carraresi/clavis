# Clavis mobile pilot

**Development devices only.** This pilot tests the boundary between signing in to Clavis and opening a wallet on your phone. The account and the local wallet have separate access checks. Only a disposable Bitcoin regtest wallet can be backed up and restored on the native app. Receiving and sending real funds remain disabled.

The app presents digital dollars first, then bitcoin and tokenised gold. All amounts on these screens are examples. Only the Bitcoin regtest module is configured in the native pilot. The [local payment tests](../payments/README.md) cover the other assets separately. There is no investment flow.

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

## Configure a development phone

1. Use a disposable Clerk development account. Enable email codes and register the pilot app in the development instance. The pilot supports existing accounts only. Set `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` in your local environment to the development publishable key. Never include a secret key. A missing key launches the UI review and a production key fails the build.
2. Follow the [Clerk passkey guide](https://clerk.com/docs/reference/expo/passkeys) for each device platform. The pilot uses `com.rodrigocarraresi.clavis.pilot`. Register the Android package and the SHA-256 fingerprint of the signing certificate. For iOS, configure the team and bundle identifier, associated domains and signing. Verify the app association for the development instance. Only then set `EXPO_PUBLIC_CLERK_PASSKEYS=enabled` and rebuild. Without this flag or a supported device, use email.
3. Build the [WDK worklet and native app](https://docs.wdk.tether.io/start-building/react-native-quickstart/). Use `npm run android -- --device` on Android with API 29 or later. Use `npm run ios -- --device` on a Mac with Xcode and an iOS 16.4 or later device. Expo Go lacks the required native modules. Regenerate any existing native projects after configuration changes.
4. Sign in, optionally enrol a passkey, then choose to create a disposable wallet. Approve the separate OS prompt. Switch apps and return to check that the wallet is locked. Sign out and repeat with another test account on the same phone.

The pilot accepts `clavis-pilot://practice/pt-BR` or `clavis-pilot://practice/en` only as a language preference on cold start. Any other input falls back to the device language. The custom scheme carries no authority. The production simulator has no handoff button. Verified app links and a create-or-restore choice are pending.

## Access boundaries

- **Account** — Clerk handles email codes and platform passkeys. The app uses the Expo token cache and waits for an active session without pending tasks. A failed sign-out keeps the wallet hidden. An email reset cannot recreate keys.
- **Wallet** — [WDK React Native Core](https://docs.wdk.tether.io/tools/react-native-core/) manages local creation, storage, unlock and lock. The app requests device verification before creation and unlock. A hash of the case-sensitive account ID names the local wallet. This is a lookup key only. Key material comes from WDK. For a different issuer, use a fresh development installation and separate test data.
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

Use two different phones and a Clerk development instance. Never use this format for money. The account gate and wallet backup protect different things. The device pilot still needs a development session. The independent process test below does not.

1. On phone A create an empty test wallet. Unlock it and choose **Back up test wallet**. Approve the separate OS prompt. Write the first part and the wallet reference on one sheet. Write the second part on a different sheet. Keep the sheets separate. Do not copy either part to chat, cloud storage or a screenshot.
2. On phone B sign in to the pilot. Choose **Restore test wallet** in an empty slot and enter the test reference and both parts. Confirm on the device. The pilot derives the first regtest address in a temporary wallet and compares its reference before storing the wallet. Restoring returns to a locked state.
3. Verify fresh unlock and compare the reference across devices. Repeat with a wrong part and an incorrect reference. Check that an existing wallet cannot be overwritten and that moving the app to the background cancels the operation.

### Backup format and limits

Part A is WDK-encrypted entropy. Part B is its separate encryption key. Having both is sufficient to reconstruct the private material. This is not a threshold scheme. The short reference is a consistency check against the first Bitcoin regtest address. It is not an authentication factor. The prefixes identify the format only. They do not authenticate the source. Manual transcription is for engineering checks. Native memory, input methods and screen protection need independent review. JavaScript strings cannot be reliably erased.

The tests exercise disposable WDK handlers and reject wrong credentials, corrupted copies, wrong references, interruptions and occupied slots. The [independent process test](../payments/recovery-process.spec.js) separately exercises Bitcoin and local token recovery with WDK Utils and a different in-memory format. It cannot import the phone codes. Neither test certifies hardware or third-party wallet compatibility.
