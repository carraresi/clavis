# Public network checks · 0.3.2

**A new funded payment between two Clavis wallets still needs verification on each network.** The following checks made no public submissions.

After the [local setup](README.md), keep the wallet running on localhost:3000. Run these opt-in checks from wallet/ with Node 24 and Chromium.

| Command | Observed result |
|---|---|
| npm run test:networks | Signet genesis, Sepolia chain identity and Aave test token verified |
| npm run test:public-browser | Two fresh profiles queried both networks. Each showed zero. The payer read the recipient’s QR for 1,000 sat and 0.1 test USDT. Insufficient balance blocked both before approval. |
| npm run test:public | Sender status and recipient checks agreed on the two existing transactions below. The Aave faucet simulation returned 1 test USDT. |

These checks disclose public addresses and IP information to the providers. Historical execution requires an RPC with historical state. Preview access, RPC access and faucet availability are separate dependencies.

- [Signet, block 337543](https://mempool.space/signet/tx/7344183a14d917b419d488f64968327d5fc1782cca295e70c6a08ae3ca20c4c3) — decoded the raw transaction, recomputed its ID and checked the 8,493 sat output and block membership.
- [Sepolia, block 12447947](https://sepolia.etherscan.io/tx/0x8c378da526d688c2bb19cf78ccb349cf755ae523d2972c9bc28848dfdda0fdef) — checked the 2 test USDT call, Transfer event and block membership. Replaying the call at the previous height returned success. The provider estimated 142,008 gas. The wallet now caps added headroom at 150,000 total and rejects estimates above that ceiling.
- [Aave Sepolia address book](https://github.com/bgd-labs/aave-address-book/blob/main/src/AaveV3Sepolia.sol) — checked the token owner and pinned faucet bytecode before simulating a self-request. Simulation neither pays gas nor credits a wallet.

For the [physical phone run](DOIS-CELULARES.md), compare both balances before and after. The recipient should gain 1,000 sat and 0.1 test USDT. The payer spends those amounts plus BTC fees and Sepolia gas. Record each payment ID and verify the included output or token event independently. Keep recovery files private. The [isolated signing run](PAYMENT-CHECK.md) covers the local submission path.
