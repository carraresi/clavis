# Web wallet engineering notes

## Starting point and ownership

The main branch at 175f7d7 hosts the educational exercises. Its field guide describes what to observe. It provides no measured conversion rate. The open PR stack adds WDK payments (#6), mobile access (#7), device recovery (#8), local payment checks (#9) and the Android pilot (#10). The separate QA branch contains additional Android work. No physical device result is assumed here.

The isolated branch starts at #10, aaec5e0. The latest two main documentation commits remain on main. Review the wallet directory against that pinned base. Android work is paused for this effort. Preserve mobile, QA, payments, workflows, root documentation and the simulator. Coordinate changes to shared icons and build paths with their owners before integration. The build reads only web/icons.js and web/clavis.svg from the simulator. No exercise data enters the wallet.

## Priorities and acceptance checks

|Order|Expected impact|Evidence to collect next|
|---|---|---|
|1. Adoption|People can recover without a login or provider.|Observe first-time users restoring in a fresh browser and refusing a different pair. Record completion and first point of confusion in both languages.|
|2. Commercial use|A payer can identify network, recipient, amount and fee asset.|Ask users to explain the debit before approval. Verify both sides of a funded testnet transfer and repeat the interrupted-submission drill.|
|3. Rodrigo Carraresi’s technical visibility|Other developers can reproduce independent recovery.|Measure time from a clean checkout to both matching addresses. Prepare a public walkthrough only after review and approval.|

These are hypotheses. Keep contact forms, analytics and any personal branding outside the signing and recovery flows.

## Architecture and dependencies

- serve.js serves four static resources. Local launch binds loopback. The explicit preview flag binds all interfaces for an authenticated Cloud preview. CSP allows connections only to the two pinned HTTPS test endpoints and prevents remote scripts. The preview proxy terminates TLS. Only localhost may run over HTTP. There is no wallet API, session service or telemetry. The encrypted vault persists in IndexedDB. Public outgoing metadata uses separate browser storage.
- core.js uses Tether WDK beta.24, Bitcoin beta.19 and EVM beta.29. A fresh 24-word English BIP39 mnemonic lives in JS memory. No passphrase. Regtest uses native SegWit at `m/84'/1'/0'/0/0`. The local EVM account on chain 31337 uses `m/44'/60'/0'/0/0`. These match payments/recovery-process.js. These are portable backup references. Offline derivation has no RPC provider.
- testnets.js uses bitcoinjs-lib for network-aware encoding and transaction decoding. It re-encodes the existing regtest witness program as a Signet address. Tests compare it with WDK testnet derivation. Never infer a chain from an address alone. Bitcoin test networks share tb addresses and Ethereum accounts have the same address on multiple chains.
- The old 100,000 sat fixture in core.js remains a regression test. It cannot fund the payment screen.
- esbuild bundles Buffer, events, qrcode, jsqr and the SDK locally. Unsupported TCP, TLS and Ledger imports fail closed. wipe.js replaces the native sodium memory-zero call with byte-array fill. SDK instances are disposed in finally blocks. Immutable strings, copies and browser memory cannot be reliably erased.
- verify.js uses scure BIP39, BIP32, btc-signer and ethers. Playwright Core drives an installed Chromium. Prettier handles source formatting. package-lock.json pins dependencies. This workspace pins ws 8.23.4 under ethers. Run npm audit after changes and review the browser aliases on every SDK upgrade. A clean dependency audit cannot establish wallet security.

## Payment boundary

The browser queries [mempool.space Signet](https://mempool.space/signet/api/block-height/0) and [PublicNode Sepolia](https://ethereum-sepolia-rpc.publicnode.com) directly. Requests omit credentials, time out after 12 seconds and reject redirects. The caller cannot supply RPC URLs or arbitrary contracts. The app checks the genesis hash on both networks. Sepolia also requires chain 11155111, a pinned runtime code hash, six decimals and the [Aave address book](https://github.com/bgd-labs/aave-address-book/blob/main/src/AaveV3Sepolia.sol) USDT_UNDERLYING address. No contract was deployed for this project. A single provider per chain remains a source of availability and data-integrity risk.

- Signet accepts native P2WPKH and a strict BIP21 subset. Use 1,000 to 1,000,000 sat. WDK selects confirmed outputs and quotes the recommended half-hour rate. Caps are 50 sat/vB and 5,000 sat total. Before submission Clavis decodes the signed transaction and checks inputs, recipient, change and exact fee.
- Sepolia accepts an address or a restricted EIP-681 request for the pinned Aave test asset. The test limit is 10,000 units. Contract recipients, zero address, self transfers and pending sender nonces are refused. Payments only encode transfer(address,uint256). The legacy gas price uses twice the RPC suggestion and gas limit adds up to 20% headroom. The maximum is 150,000 gas and 0.001 Sepolia ETH. The review shows the ceiling. WDK quotes the call. The decoded signed transaction must match chain, sender, nonce, contract, calldata, gas and zero native value.
- A separate Receive action requests exactly one test USDT. It checks token ownership and the pinned faucet runtime, simulates mint(token, sender, 1000000) and requires a separate approval. The same fee and signing controls apply. A successful receipt requires a mint from the zero address to the requester. This action cannot choose a different recipient.
- QR photos stay in the browser. jsQR reads PNG, JPEG or WebP files up to 12 MiB. The wallet accepts only a request for the selected network or an ID in the corresponding field. Decoding never opens links or signs a transaction. Compare the recipient and amount independently.
- Approval expires after 90 seconds. The app rechecks funds, network and fees before WDK signing. A protected wallet requires a fresh passkey assertion. An explicit button authorizes temporary sessions. Closing a review cannot cancel an already submitted transaction.
- journal.js serializes sends per asset and sender through Web Locks. Before POST it saves the expected transaction hash and unknown status. The last 25 outgoing records per account and asset include public addresses, amounts and status in unencrypted localStorage. No raw signed bytes are persisted. Pending or uncertain attempts block another send until resolved. No automatic retry. Unknown or permanently dropped transactions may stay blocked. This protection does not span different profiles, cleared storage or devices.
- Status checks match a Signet output or the Sepolia receipt and exact Transfer event. Confirmed means included according to the provider. Reorgs and economic finality remain outside this preview. Incoming checks accept a transaction ID on the selected network. Bitcoin requires an output to this wallet and no input from this wallet. A direct ERC-20 receipt must have one matching event from the transaction sender. An unavailable receipt never counts as confirmation. A session map deduplicates by network and ID. Recheck the amount against the request manually. Incoming balances refresh manually. The local journal is not a full chain index.

## Roadmap

Verify funded two-wallet send and receive on both public test networks and repeat on physical phones. Next evaluate swaps and bridges. DeFi follows separately. Keep mainnet disabled.

## Local vault v1

The browser is the trust boundary. The app asks the browser for a discoverable WebAuthn credential with required user verification and the PRF extension, using the current hostname as RP ID. Registration and assertion use fresh random challenges. An assertion restricted to the registered credential evaluates PRF with 32 random bytes. The browser imports the 32-byte result as a non-extractable AES-GCM key. No signature bytes serve as a key. This is local encryption. There is no remote authentication claim, server verification, biometric collection or attestation requirement.

The IndexedDB store clavis-test/vault uses add with a single wallet key to prevent silent replacement by another tab. The record contains version, credential ID, PRF salt, random 96-bit IV and ciphertext with a 128-bit tag. Associated data binds the version, exact origin and ID bytes. An unavailable authenticator, a wrong PRF result or altered ciphertext cannot open that record. A failed setup may leave an orphan credential at the provider.

After deriving the addresses the protected view keeps public addresses only. Backup export asks for a fresh assertion. Lock clears the session, dialogs and backup references. The idle clock runs separately per protected tab. Suspended tabs can delay timers until resumed. Temporary and recovered sessions keep the mnemonic in memory until protected or closed. A lost provider or origin requires both portable files. Restore into an empty profile to enroll again. The local vault and portable files use independent keys.

A malicious site update, extension, compromised browser or local user during an active session can access sensitive material. A passkey provider may sync credentials. The preview origin is temporary. Do not rely on this build for valuable assets.

## Web backup v1

The two UTF-8 JSON files use version clavis-web-test-v1. The wallet contains base64 iv and encrypted fields. The companion holds a base64 key and addresses ordered Bitcoin then EVM. Decode the 32-byte random key and 12-byte IV. Decrypt with AES-256-GCM using the trailing 16 bytes as the tag. Additional authenticated data is the UTF-8 encoding of compact JSON for [version, bitcoinAddress, evmAddress]. The plaintext is the UTF-8 mnemonic. Validate the BIP39 checksum offline and derive both paths above. Compare against independent records. Never print the words or enter them into an online tool.

This format is specific to the web lab. Android backups are incompatible. Both files together give full control. This is ordinary encryption with a separate key file. A compromised host, extension or download folder can capture both. Browser history, clipboard and synced downloads also require care. Temporary sessions have no device lock. End the session or close the tab after use. Use disposable data only. Before real use, require independent security review, verified builds, tested key isolation, separate-device recovery and explicit network and release decisions.

## Local evidence

On Node 24 and Linux Chromium, clean install, build, 17 wallet tests, 23 root checks and the browser flow passed. Chromium uses CTAP 2.1 virtual authenticators. Checks cover enrollment, reload, manual and idle lock, reauthorization, rejection of altered ciphertext, cancellation, authenticator removal, missing PRF and re-enrollment after recovery. Browser coverage includes desktop and narrow Portuguese layouts, a two-wallet Signet review using fixture outputs, QR display, two downloads, independent verification, reversed files, cancellation and replacement in a second browser context. Unit tests reject altered and mixed pairs. This covers one browser engine on one host. Read-only public checks verified network identity, token bytecode and empty balances. Sepolia fee review used controlled balance and gas responses. The [0.3.2 payment run](PAYMENT-CHECK.md) additionally verified WDK signing, local submission, recovery from a lost response and inclusion on Bitcoin Core regtest and Anvil. See [public checks](PUBLIC-CHECK.md) for the historical samples and the remaining funded run. Physical phones and production readiness remain unverified.

See [the reference implementation review](REFERENCES.md) for reuse decisions and release checks.
