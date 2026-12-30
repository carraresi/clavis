# Developer Preview 0.2 · Implementation review

## Rabby

[Rabby balance changes](https://github.com/RabbyHub/Rabby/blob/5c27f47ebd47a2326e1fc96f73c17c1274846bdd/src/ui/views/Approval/components/TxComponents/BalanceChange.tsx) and [the balance change hook](https://github.com/RabbyHub/Rabby/blob/5c27f47ebd47a2326e1fc96f73c17c1274846bdd/src/ui/hooks/useBalanceChange.ts) distinguish outgoing and incoming token movements. Clavis applies this distinction in the review screen. Check what the recipient gets, who pays the network fee, and the total debit. Keep ETH and USDT in separate units. Our examples are estimates. They do not predict contract execution.

For the next payment pilot, compare expected changes with both sides of the actual receipt using payments/transfer.js. Block confirmation on a mismatch. Avoid importing the extension background process, remote transaction analysis or branding. The [license](https://github.com/RabbyHub/Rabby/blob/5c27f47ebd47a2326e1fc96f73c17c1274846bdd/LICENSE) reserves the name and logo.

## Tether

The [WDK implementation](https://github.com/tetherto/wdk/blob/d173d89020f8c0a46e096f79c89fd7487a9ce816/src/wdk.js) supports wallet registration, account derivation and disposal. Keep those responsibilities in core.js with pinned npm releases and explicit offline transports.

The [React Native starter backup guide](https://github.com/tetherto/wdk-starter-react-native/blob/14d2439a362ffd4ca27d5544e08184f5ad103a0c/docs/CLOUD_BACKUP.md) documents per-wallet storage and the dependencies required to restore from cloud backup. Clavis keeps portable recovery separate from device unlock. Each export uses a fresh random key. New file pairs cannot be mixed. No cloud account, native worklet, shared password or Android change is required. The starter is an engineering reference, with no claim about the implementation of the consumer Tether Wallet.

## Before external distribution

- Repeat creation, export, loss of access and recovery on physical iOS and Android devices using separate providers. Include unavailable PRF and missing site data. Record completion and the first confusing step without addresses or recordings.
- Review origin lifetime, CSP, storage eviction, the two-download workflow, dependencies and browser memory exposure. Check whether people can retrieve the correct pair after multiple exports.
- Keep payment signing disabled. Use isolated regtest and a local six-decimal fixture to validate fee quotes and receipts before considering any external network.
- Obtain explicit publication approval. No deployment, production configuration or change to the educational app is part of this preview.
