<img src="web/clavis.svg" width="64" height="64" alt="">

# Clavis

Open a gift in bitcoin, send digital dollars to Ana or see how much of your balance you can still spend after investing. Clavis is an open-source practice wallet in **international English** and **Brazilian Portuguese (pt-BR)**.

**All balances, prices and returns are fictional.** The simulator never creates keys, accepts deposits, verifies a real backup or connects to a blockchain. You can try it without an account.

## Run the simulator locally

Use Node.js 22 or later. There are no packages to install.

```sh
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173) in your browser. To run the checks separately, use `npm run check`.

For an offline copy, run `npm run build` and open `dist/Clavis.html`. The file includes both languages, both themes and all exercises.

## Try it

1. Open Rodrigo’s bitcoin gift. Your starting balance of US$950 rises to US$1,000.
2. Select **Send** and try both sides of the invitation. You can cancel until Ana accepts. No message is sent.
3. Select **Invest**, skip ahead 30 days and withdraw. Check **Activity** to see how the balance changed.
4. Open **Security** and try the recovery exercise with a separate fictional wallet.
5. Open **My exercises** and prepare a backup plan for yourself, a family or a business. Mark anything you still need to test. Download the checklist to take away.

The standalone demo keeps its balances and activity in memory. Reloading starts a new session. It remembers your language choice when browser storage is available.

A website embedding Clavis can use the five completion flags to resume practice and show a fixed gift invitation. The portable edition works offline without sharing, authentication or analytics.

**Security** and the backup plan include an optional link to Rodrigo Carraresi’s consulting enquiry form. Opening the link takes you to the website in the selected language, with a personal, family or business enquiry selected. That step requires an internet connection. No account data, balances or activity are attached. A visitor can do every exercise without opening the website.

## Project status

**[Clavis Lab for Android](mobile/README.md#try-clavis-lab-on-android)** lets you practise changing phones without an internet connection. Restore a disposable WDK test wallet on a second phone with two QR codes or a paper backup. Never use real funds.

The [mobile account pilot](mobile/README.md) separates email or passkey sign-in from device verification and a local WDK wallet. You can review the screens in both languages without credentials. The native app can back up and restore a disposable Bitcoin regtest wallet. The screen review lets you practise sending and receiving. Payments with the device wallet remain disabled.

The [WDK payments experiment](payments/README.md) runs separately from the simulator. It tests recovery and signed transfers with disposable keys, a local token network and a disposable Bitcoin regtest node in CI. It cannot accept deposits. Its scope is sending, receiving and recovering access. No investment features are planned for the payments app.

[Roadmap](docs/roadmap.md) · [Field test](docs/field-test.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

## License

[Apache License 2.0](LICENSE)
