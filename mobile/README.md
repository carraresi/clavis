# Clavis mobile pilot

**Development devices only.** This pilot tests the boundary between signing in to Clavis and opening a wallet on your phone. The account and the local wallet have separate access checks. The mobile app cannot receive funds, send payments or restore a wallet yet.

The app presents digital dollars first, then bitcoin and tokenised gold. All amounts on these screens are examples. Only the Bitcoin regtest module is configured in the native pilot. The [local payment tests](../payments/README.md) cover the other assets separately. There is no investment flow.

## Review the screens

Use Node.js 24 and npm 11. From `mobile/` run the following commands.

```sh
npm ci --ignore-scripts
npm run preview
```

Open `dist/review/index.html` or serve that directory locally. Add `?lang=en` for English. The language switch works on every screen. The preview has no authentication client, wallet runtime or external requests. The build checks its dependency list. Login fields are read-only and the transfer screens show what to check before sharing an address or confirming a payment.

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
- **Network** — The worklet permits only Bitcoin address derivation on regtest with no usable provider. The app displays no address or QR code. There is no payment submission, seed input, analytics or CRM integration. Review WDK beta dependencies before every release.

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

## Next milestone

Prove recovery on a second phone using a disposable wallet, including a run without the original device or Clerk. Compare known addresses and derivation paths, reject an altered backup, and verify that a failed restore leaves the existing wallet untouched. Only then connect the transfer screens to the isolated payment tests. Production deposits require a separate security review and release decision.
