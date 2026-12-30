# Web wallet engineering notes

## Starting point and ownership

The main branch at 175f7d7 hosts the educational exercises. Its field guide describes what to observe. It provides no measured conversion rate. The open PR stack adds WDK payments (#6), mobile access (#7), device recovery (#8), local payment checks (#9) and the Android pilot (#10). The separate QA branch contains additional Android work. No physical device result is assumed here.

The isolated branch starts at #10, aaec5e0. The latest two main documentation commits remain on main. Review the wallet directory against that pinned base. Android work is paused for this effort. Preserve mobile, QA, payments, workflows, root documentation and the simulator. Coordinate changes to shared icons and build paths with their owners before integration. The build reads only web/icons.js and web/clavis.svg from the simulator. No exercise data enters the wallet.

## Priorities and acceptance checks

|Order|Expected impact|Evidence to collect next|
|---|---|---|
|1. Adoption|People can recover without a login or provider.|Observe first-time users restoring in a fresh browser and refusing a different pair. Record completion and first point of confusion in both languages.|
|2. Commercial use|A payer can identify network, recipient, amount and fee asset.|Ask users to explain the debit before approval. Next connect an isolated mock USDT contract and Bitcoin Core regtest, verify receipts, and block duplicate submissions after interruption.|
|3. Rodrigo Carraresi’s technical visibility|Other developers can reproduce independent recovery.|Measure time from a clean checkout to both matching addresses. Prepare a public walkthrough only after review and approval.|

These are hypotheses. Keep contact forms, analytics and any personal branding outside the signing and recovery flows.

## Architecture and dependencies

- serve.js serves four static resources. Local launch binds loopback. The explicit preview flag binds all interfaces for an authenticated Cloud preview. CSP blocks application connections and remote scripts. There is no wallet API, session service or telemetry. Only the encrypted local vault and its metadata persist in IndexedDB.
- core.js uses Tether WDK beta.24, Bitcoin beta.19 and EVM beta.29. A fresh 24-word English BIP39 mnemonic lives in JS memory. No passphrase. Regtest uses native SegWit at `m/84'/1'/0'/0/0`. The local EVM account on chain 31337 uses `m/44'/60'/0'/0/0`. These match payments/recovery-process.js. Bitcoin always gets an explicit offline client. EVM has no RPC provider.
- A separate read-only WDK Bitcoin account uses a nonexistent 100,000 sat output patterned after payments/bitcoin.js. At 2 sat/vB the pinned build quoted 282 sat for 25,000 sat. No node verifies the input. USDT is a six-decimal test concept with no issuer contract. An EVM address can work on real networks. Never fund it. The QR includes chain 31337 but a copied raw address carries no chain information.
- esbuild bundles Buffer, events, qrcode and the SDK locally. Unsupported TCP, TLS and Ledger imports fail closed. wipe.js replaces the native sodium memory-zero call with byte-array fill. SDK instances are disposed in finally blocks. Immutable strings, copies and browser memory cannot be reliably erased.
- verify.js uses scure BIP39, BIP32, btc-signer and ethers. Playwright Core drives an installed Chromium. Prettier handles source formatting. package-lock.json pins dependencies. The ethers ws override follows payments. Run npm audit after changes and review the browser aliases on every SDK upgrade. A clean dependency audit cannot establish wallet security.

## Local vault v1

The browser is the trust boundary. The app asks the browser for a discoverable WebAuthn credential with required user verification and the PRF extension, using the current hostname as RP ID. Registration and assertion use fresh random challenges. An assertion restricted to the registered credential evaluates PRF with 32 random bytes. The browser imports the 32-byte result as a non-extractable AES-GCM key. No signature bytes serve as a key. This is local encryption. There is no remote authentication claim, server verification, biometric collection or attestation requirement.

The IndexedDB store clavis-test/vault uses add with a single wallet key to prevent silent replacement by another tab. The record contains version, credential ID, PRF salt, random 96-bit IV and ciphertext with a 128-bit tag. Associated data binds the version, exact origin and ID bytes. An unavailable authenticator, a wrong PRF result or altered ciphertext cannot open that record. A failed setup may leave an orphan credential at the provider.

After deriving the addresses the protected view keeps public addresses only. Backup export asks for a fresh assertion. Lock clears the session, dialogs and backup references. The idle clock runs separately per protected tab. Suspended tabs can delay timers until resumed. Temporary and recovered sessions keep the mnemonic in memory until protected or closed. A lost provider or origin requires both portable files. Restore into an empty profile to enroll again. The local vault and portable files use independent keys.

A malicious site update, extension, compromised browser or local user during an active session can access sensitive material. A passkey provider may sync credentials. The preview origin is temporary. Do not rely on this build for valuable assets.

## Web backup v1

The two UTF-8 JSON files use version clavis-web-test-v1. The wallet contains base64 iv and encrypted fields. The companion holds a base64 key and addresses ordered Bitcoin then EVM. Decode the 32-byte random key and 12-byte IV. Decrypt with AES-256-GCM using the trailing 16 bytes as the tag. Additional authenticated data is the UTF-8 encoding of compact JSON for [version, bitcoinAddress, evmAddress]. The plaintext is the UTF-8 mnemonic. Validate the BIP39 checksum offline and derive both paths above. Compare against independent records. Never print the words or enter them into an online tool.

This format is specific to the web lab. Android backups are incompatible. Both files together give full control. This is ordinary encryption with a separate key file. A compromised host, extension or download folder can capture both. Browser history, clipboard and synced downloads also require care. Temporary sessions have no device lock. End the session or close the tab after use. Use disposable data only. Before real use, require independent security review, verified builds, tested key isolation, separate-device recovery and explicit network and release decisions.

## Local evidence

On Node 24 and Linux Chromium, clean install, build, four wallet tests, 23 root checks and the browser flow passed. Chromium uses CTAP 2.1 virtual authenticators. Checks cover enrollment, reload, manual and idle lock, reauthorization, rejection of altered ciphertext, cancellation, authenticator removal, missing PRF and re-enrollment after recovery. Browser coverage includes desktop and narrow Portuguese layouts, fee switching, QR display, two downloads, independent verification, reversed files, cancellation and replacement in a second browser context. Unit tests reject altered and mixed pairs. This covers one browser engine on one host. Physical phones, live chains, Android compatibility and production readiness remain unverified.

See [the reference implementation review](REFERENCES.md) for reuse decisions and release checks.
