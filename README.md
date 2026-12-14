<img src="web/clavis.svg" width="64" height="64" alt="">

# Clavis

If you lost your phone today, could you still use your wallet?

Clavis is an open-source practice wallet. Work through a lost-phone scenario, check which wallet you recovered and spot an incorrect address before confirming a payment. The interface is available in English and **Brazilian Portuguese (pt-BR)**.

**Every balance is fictional.** Clavis doesn't create keys, accept deposits, verify real backups or connect to a blockchain. You can try it without an account.

## Run locally

Use Node.js 22 or later. There are no packages to install.

```sh
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173) in your browser. To run the checks separately, use `npm run check`.

To use Clavis offline, run `npm run build` and open `dist/Clavis.html`. The single file includes both languages and both themes.

## Try it

1. Choose bitcoin (BTC), digital dollars (USDT) or digital gold (XAUT).
2. Look at the label on your practice card. Imagine your phone is gone and Clavis is offline. Which recovery option would still work?
3. Identify the wallet. Compare Ana’s payment request with the destination and fee before confirming.
4. Choose the recovery checklist for your household or team.

The separate USDT exercise asks whether you can pay a supplier tomorrow if some of your money is on loan. Change the amount to see when you run short.

All exercises run in memory. Reloading clears your progress. The practice card is a visual clue. It cannot replace a wallet backup.

## Project status

The simulator works independently. A separate experiment with [Tether’s Wallet Development Kit](https://docs.wdk.tether.io/) is planned for test funds. The open question is whether someone can recover the same accounts and make a payment if the original app is unavailable.

[Roadmap](docs/roadmap.md) · [Field test](docs/field-test.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

## License

[Apache License 2.0](LICENSE)
