# Roadmap

The first test is simple. Can someone explain how to regain access when both the phone and the usual wallet app are unavailable?

## 1. Test the simulator

The current release uses fictional balances for native bitcoin, USDT and tokenized gold (XAUT). You can receive a bitcoin gift, try both sides of a transfer and explore a fictional return on digital dollars. Separate exercises cover wallet recovery, checking a payment and a bill that falls due while funds are on loan.

Run the [field test](field-test.md) in both languages. Revise any screen that makes people think a wallet label, email code or support agent can restore the keys in this scenario. Publish an anonymized summary of the confusing steps.

### Backlog for the workshop

Use fictional cards for people, devices and backup locations. Remove one card at a time. Can the family still recover its savings? Can the team still make payroll? Record what needs testing for each purpose. Run this exercise offline with made-up labels and no personal data.

The [SERECOLIPRINGO specification by GRIFORTIS](https://github.com/GRIFORTIS/serecolipringo/blob/5378142838c5cd6bc74f45e186139e2227df3217/SPEC.md) inspired the separate questions and the explicit “Not sure” option. The current three-question checklist is an original teaching exercise. It does not implement the full framework or certify a wallet.

## 2. Try recovery with test funds

Keep this experiment separate from the simulator. Use a disposable development wallet on a Bitcoin test network and mock tokens on a local Ethereum network. Keep the two environments easy to tell apart.

| Question | Evidence to collect |
| --- | --- |
| Can a user recover bitcoin elsewhere? | Restore the same test account in a compatible second implementation. Compare a known address, then spend test coins. |
| Can a user recover the Ethereum account? | Document the chain, account type, derivation and any smart account settings. Recover the actual account and transfer both mock assets. |
| What if the fee provider disappears? | Test a token transfer with no native fee balance, no sponsor and only gold in the account. Record all dependencies and costs. |
| What if the sign-in service disappears? | Recover on a fresh device without using email, the original app or its servers. Confirm that resetting a login alone gives no authority to spend. |

Use the [WDK Bitcoin module](https://docs.wdk.tether.io/sdk/wallet-modules/wallet-btc/) and [mobile integration guide](https://docs.wdk.tether.io/tools/react-native-core/) as starting points. Compare [standard Ethereum accounts](https://docs.wdk.tether.io/sdk/wallet-modules/wallet-evm/) with [smart accounts](https://docs.wdk.tether.io/sdk/wallet-modules/wallet-evm-erc-4337/). Select an account type only after reproducing the recovery and fee tests.

## 3. Decide whether to support real funds

First document what existing wallets cannot do for the people in the pilot. If another wallet meets their needs, the simulator can remain an independent teaching tool.

Before considering real deposits, document the threat model, backup format, recovery instructions, release signing and incident response. Review each dependency and get an independent security assessment. Resolve serious findings, retest and publish the scope of the review.

## 4. Study optional USDT lending separately

The cash exercise has no live lending integration. If recovery and spending work independently, evaluate [Morpho](https://docs.wdk.tether.io/sdk/lending-modules/lending-morpho-evm/) on a local fork. Check the underlying token, vault controls, liquidity, fees and failure modes. Show available cash separately from funds on loan. Rehearse withdrawals when liquidity is limited or the usual interface is offline.

Lending would require a separate decision and review. Bitcoin and gold stay out of this experiment.
