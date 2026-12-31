# Clavis Wallet 0.3.2 · Two-wallet payment check

Two isolated Chromium profiles ran the same built wallet at desktop and phone widths. Each registered its own virtual passkey. Bitcoin Core and Anvil validated the signed transactions on local chains. No payment was sent to public Signet or Sepolia. This run does not establish public inclusion, provider reliability or physical device compatibility.

## Results

| Check | Bitcoin Core 31.1 regtest | Anvil with the pinned test USDT runtime |
|---|---|---|
| Sender before | 5,000,000,000 sat | 100 test USDT |
| Recipient before | 0 sat | 0 test USDT |
| Requested and received | 25,000 sat | 25 test USDT |
| Sender after | 4,999,974,718 sat | 75 test USDT |
| Actual sender fee in a recorded run | 282 sat | 0.000206632 local ETH |
| Evidence | Mempool acceptance, inclusion in a newly mined block and matching outputs | Successful receipt, exact Transfer event, balance deltas and gas debit |
| Submission count | 1 | 1 |

After the payments above, the payer requests one additional test USDT from the local Aave faucet replica. Its confirmed balance rises from 75 to 76. This is a separate submission.

The test compares both browser balances with the nodes. The EVM fee is calculated from gas used and effective gas price. Gas can vary with calldata. The recipient starts with no gas and pays none.

1. The receiver generates a QR with an amount. The harness decodes the image with jsQR, compares the result to the copy action and imports the image in Send. The receiver imports the resulting transaction ID QR to verify the payment.
2. The payer reviews the full recipient, credit and fee. The test clicks the approval control in an isolated profile. WDK signs in the browser. The app checks the decoded transaction before submission.
3. Anvil accepts the token transfer. The transport deliberately drops the response. The payer sees an uncertain submission and can still copy its ID.
4. For each asset the payer reloads, unlocks and retries the same request. The pending record stops it before a second submission. The Bitcoin receiver sees pending before mining and confirmed after mining.
5. Both profiles check the same ID. The receiver verifies payment and the payer cannot claim its own outgoing transaction as income. Bitcoin change is excluded. Rechecking a payment updates a single session entry.

## Reproduce on Linux x86-64

Use Node 24, Chromium and a verified Bitcoin Core binary. The pinned SHA-256 below matches the repository's regtest workflow. Run from the repository root with a fresh working directory for the download.

```sh
set -eu
lab="$(mktemp -d)"
archive=bitcoin-31.1-x86_64-linux-gnu.tar.gz
curl -fsSL --proto '=https' --proto-redir '=https' "https://bitcoincore.org/bin/bitcoin-core-31.1/$archive" -o "$lab/$archive"
echo "b80d9c3e04da78fb6f0569685673418cf686fadba9042d926d13fb87ff503f9e  $lab/$archive" | sha256sum --check -
tar -C "$lab" -xzf "$lab/$archive" bitcoin-31.1/bin/bitcoind
npm ci --prefix payments --ignore-scripts
cd wallet
npm ci --ignore-scripts
npm run build
CLAVIS_REGTEST_BITCOIND="$lab/bitcoin-31.1/bin/bitcoind" npm run test:payments
```

Set CHROMIUM to the installed executable if it differs from /usr/bin/chromium. Before any wallet is created, the harness reads the public ERC-20 and faucet runtimes via eth_getCode over HTTPS and checks their Keccak-256 hashes. For an offline rerun, set CLAVIS_TOKEN_RUNTIME and CLAVIS_FAUCET_RUNTIME to separate local text files containing the corresponding 0x-prefixed bytecode. The identical hash check applies. No app credentials or pre-existing wallet are required.

## Test boundaries

- Playwright serves the built files in memory at a reserved test origin. It intercepts all browser requests and rejects unknown routes. External DNS is disabled for this browser. Clipboard operations use a test-only buffer.
- Bitcoin Core runs without peers or a Core wallet. The adapter translates tb and bcrt encodings for the same witness program, supplies the Signet genesis response and a fixed 2 sat/vB rate. Core creates and matures the funding output, checks the signed payment, mines a block and reports unspent outputs.
- Anvil starts without a fork or prefunded accounts. The isolated node uses the Sepolia chain ID. The adapter supplies the Sepolia genesis response. Test setup inserts both verified runtimes, initializes token ownership and six decimals and funds the payer's local token balance and gas. This reproduces the transfer code path without copying live chain state or issuing any public token.
- Never forward these requests or reuse these test identities. The harness is excluded from the browser bundle. The preview itself uses the public test endpoints and can request test tokens only through the reviewed Aave contract call.
