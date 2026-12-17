# Clavis payments · WDK engineering checks

**Local testing only. Do not send funds or enter a recovery phrase.** This package uses real WDK modules with disposable accounts. It never saves the test identities. It has no production configuration, public RPC, customer login, passkey enrolment or mobile release.

The only planned operations are **Receive** and **Send** for bitcoin, USDT and tokenised gold. The mobile app also needs sign-in, a local lock, backup and recovery. No swaps, investments, lending, fiat purchases or returns are in scope. The existing browser exercises remain independent.

## Run

Use Node.js 22 or 24 on a platform supported by the Anvil package. From this directory run the following commands.

```sh
npm ci --ignore-scripts
npm test
```

The default offline tests require no API keys, wallet credentials, RPC settings, cloud service or funded account. Installation downloads pinned packages. The token test launches a local Anvil process on a random loopback port with no prefunded accounts and no fork. It runs only in the development environment. The overrides pin patched transitive dependencies for the wallet provider and the development compiler.

## What the tests establish

| Check | Evidence | Still to prove |
| --- | --- | --- |
| Practice handoff | Only `en` or `pt-BR` reaches the create-or-restore choice. The test rejects transferring a state object. | Verified app links and native screens. No production button is enabled. |
| Recovery | WDK Utils encrypts a fresh mnemonic in memory. A fresh WDK instance decrypts it, derives the original address and signs a payment. Wrong secrets and altered ciphertext fail. | Recovery on another device and in a compatible independent wallet, without a Clavis session. |
| Bitcoin | The WDK Bitcoin module derives a native SegWit regtest address at `m/84'/1'/0'/0/0`. It quotes a fee, builds and signs a 25,000 sat payment and decodes the recipient output. | The separate Core test below checks inclusion. The in-memory client can report only a pending spend. |
| Digital dollars and gold | The WDK EVM module uses `m/44'/60'/0'/0/0` on local chain 31337. It signs two ERC-20 transfers and checks receipts and both balances. | These are local six-decimal fixtures. They do not reproduce the issuers’ contracts, restrictions, liquidity or fees. No production chain has been chosen. |

The dollar check moves 25 units. The gold check moves 0.005 units. These are test quantities with no value. The recipient has tokens but lacks native gas. The reverse transfer must stop before signing. A second confirmation of the original review must also fail.

Only the SDK controls keys and signs wallet payments. Solidity, OpenZeppelin and Anvil build the local token fixtures. The test harness keeps a temporary recovery secret in the same process solely to verify the round trip. It cannot provide durable backup, hardware isolation or reliable erasure of JavaScript strings.

## Reproduce the recovery and transfer checks

- The recovery process test creates a disposable encrypted WDK Utils backup in process A. Process B has no inherited environment or original wallet. It checks the two address references and proves control with new signatures. An occupied slot, altered backup, wrong secret or different valid wallet must not replace anything. This format is separate from the native pilot.
- The local token tests generate and validate an EIP-681 request against a known receiver, network, token and amount. Before signing they recheck the sender, network, fee cap and balance. A receipt must match the original transfer event and both balance changes. An ambiguous submission blocks automatic replay. The in-memory hold cannot survive app termination.
- The Bitcoin check validates a BIP-21 request and signs with an offline fixture. To run the additional full-node check, set `CLAVIS_REGTEST_BITCOIND` to the absolute path of a verified Bitcoin Core executable named `bitcoind`. The PR workflow downloads the Linux 31.1 archive, verifies a pinned [release digest](https://github.com/bitcoin-core/guix.sigs/blob/main/31.1/fanquake/all.SHA256SUMS) and extracts only that binary. The test starts a fresh private regtest node without peers or a Core wallet. It funds a disposable WDK account, checks the mempool and verifies one and six confirmations, balances and the fee. A run without this executable explicitly skips the node test.
- From this directory, run `node --experimental-strip-types --test ../scripts/rehearsal.spec.mjs` with Node 24 to replay the mobile exercise amounts on the local WDK fixtures. This test alone cannot activate mobile payments.

## First mobile pilot

1. **Enter from practice.** Offer “Set up my wallet” or “Configurar minha carteira”. Explain that practice balances have no cash value. Let the user choose a new wallet or recovery. A newly created wallet starts empty. A restored wallet must show balances read from its network. Never import the demo seed, balance, contacts, exercises, completion flags or history. Keep wallet activity out of CRM, analytics and consulting enquiries.
2. **Separate account and wallet access.** Evaluate [WDK React Native Core](https://docs.wdk.tether.io/tools/react-native-core/) in a dedicated native build. The app supplies authentication. Test email sign-in and platform passkeys for the Clavis account separately from wallet unlock. A new login must never replace a wallet, reveal recovery data or authorise a payment. Require explicit wallet selection, a local unlock, background locking and fresh approval to send.
3. **Prove recovery before deposits.** Create the wallet on device A. Restore on device B from a user-controlled backup. Compare the correct network, account path and known address for each asset. Repeat without the sign-in provider. Test the wrong backup, a lost passkey and a locked device. Never ask a user to send their recovery material to support. Evaluate [WDK Cloud Backup](https://docs.wdk.tether.io/tools/backup-cloud/) only after deciding how to protect and recover the encryption key independently.
4. **Receive and send a test payment.** Start with digital dollars. Show the network, QR and copyable address. Confirm the recipient, amount, fee asset and total before signing. Handle the case where the recipient has no native fee balance. Distinguish pending, failed and confirmed. Reconcile a timeout by transaction ID before allowing a retry. Add a Bitcoin regtest node and the test gold asset next.
5. **Decide on real networks.** Compare actual deposits and withdrawals supported by users’ counterparties, network costs, token identity, recovery compatibility and availability in the pilot region. Validate the issuer’s exact contract on each chain. Leave production disabled until the native recovery drill, security review, independent retest and release controls are complete.

The current implementation covers the engineering checks above. The [mobile pilot](../mobile/README.md) adds the account and device gates. Physical device checks and verified app links are pending.

[Bitcoin module](https://docs.wdk.tether.io/sdk/wallet-modules/wallet-btc/) · [EVM transfers](https://docs.wdk.tether.io/sdk/wallet-modules/wallet-evm/guides/transfer-tokens/) · [WDK Utils](https://docs.wdk.tether.io/tools/wdk-utils/configuration/) · [React Native quickstart](https://docs.wdk.tether.io/start-building/react-native-quickstart/)
