<div align="center">
  <img src="web/clavis.svg" width="64" height="64" alt="">
  <h1>Clavis</h1>
  <p><strong>Practice self-custody with fictional funds.</strong></p>
  <p>
    <a href="#five-things-to-try">Walkthrough</a> ·
    <a href="docs/pt-BR.md">Português do Brasil</a> ·
    <a href="docs/field-test.md">Field test</a> ·
    <a href="docs/roadmap.md">Roadmap</a> ·
    <a href="CONTRIBUTING.md">Contribute</a>
  </p>
</div>

Open a gift in bitcoin, send digital dollars to Ana or see how much of your balance you can still spend after investing. Clavis is an open-source practice wallet in **international English** and **Brazilian Portuguese (pt-BR)**.

**All balances, prices and returns are fictional.** The simulator never creates keys, accepts deposits, verifies a real backup or connects to a blockchain. You can try it without an account.

## Run the simulator locally

Use Node.js 22 or later. There are no packages to install.

```sh
npm start
```

Open [127.0.0.1:4173](http://127.0.0.1:4173) in your browser. To run the checks separately, use `npm run check`.

For an offline copy, run `npm run build` and open `dist/Clavis.html`. The file includes both languages, both themes and all exercises.

## Five things to try

<p align="center">
  <img src="docs/images/en-375-home.png" width="42%" alt="Clavis in English with a fictional balance of US$950 and a bitcoin gift">
  &nbsp;
  <img src="docs/images/pt-BR-320-home.png" width="36%" alt="Clavis in Brazilian Portuguese in dark mode with the same gift">
</p>

| Exercise | What to try |
| --- | --- |
| Receive bitcoin | Open Rodrigo’s gift. Watch your balance go from US$950 to US$1,000. |
| Send digital dollars | Send Ana US$25. Cancel once, then try again and accept as Ana. No message leaves the simulator. |
| Invest | Invest US$100. How much can you spend now? Skip ahead 30 days, withdraw and check **Activity**. |
| Recover a wallet | Open **Security**. Imagine you’ve lost your phone. How would you know you recovered the right wallet? |
| Make a backup plan | Open **My exercises**. Choose a personal, family or business plan and download your checklist. |

## What stays on your device

The standalone demo keeps its balances and activity in memory. Reloading starts a new session. It remembers your language choice when browser storage is available.

A website embedding Clavis can use the five completion flags to resume practice and show a fixed gift invitation. The portable edition works offline without sharing, authentication or analytics.

**Security** and the backup plan include an optional link to Rodrigo Carraresi’s consulting enquiry form. Opening the link takes you to the website in the selected language, with a personal, family or business enquiry selected. That step requires an internet connection. No account data, balances or activity are attached. A visitor can do every exercise without opening the website.

## Project status

**[Clavis Lab for Android](mobile/README.md#try-clavis-lab-on-android)** lets you practise changing phones without an internet connection. Restore a disposable WDK test wallet on a second phone with two QR codes or a paper backup. Never use real funds.

The [mobile account pilot](mobile/README.md) separates email or passkey sign-in from device verification and a local WDK wallet. You can review the screens in both languages without credentials. The native app can back up and restore a disposable Bitcoin regtest wallet. The screen review lets you practise sending and receiving. Payments with the device wallet remain disabled.

The [WDK payments experiment](payments/README.md) runs separately from the simulator. It tests recovery and signed transfers with disposable keys, a local token network and a disposable Bitcoin regtest node in CI. It cannot accept deposits. Its scope is sending, receiving and recovering access. No investment features are planned for the payments app.

## Find your way around

| If you want to… | Start here |
| --- | --- |
| Run a session with a first-time user | [Field test](docs/field-test.md) |
| Explore the simulator | [Web app](web/) · [Translations](web/locales/) |
| Build or test a change | [Contributor guide](CONTRIBUTING.md) · [Scripts](scripts/) · [Tests](test/) |
| Report a security concern | [Security policy](SECURITY.md) |

[Apache License 2.0](LICENSE)
