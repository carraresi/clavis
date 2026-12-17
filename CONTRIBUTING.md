# Contributing to Clavis

Pick a small change that makes a particular decision easier for someone using a wallet for the first time. A good issue describes the screen, what you expected and what happened. Use the fictional examples that ship with Clavis.

## Find the right file

| Change | Location |
| --- | --- |
| Wallet balances, gifts, transfers and simulated returns | [web/wallet.js](web/wallet.js) |
| Wallet screens and links | [web/mobile.js](web/mobile.js) |
| Recovery exercise and practice payment fees | [web/practice.js](web/practice.js) |
| English and Brazilian Portuguese | [web/locales](web/locales) |
| Recovery screens and icons | [web/view.js](web/view.js) and [web/icons.js](web/icons.js) |
| Exercise progress, backup plans and checklist screens | [web/journey.js](web/journey.js) and [web/journey-view.js](web/journey-view.js) |
| Local server and offline build | [scripts/server.js](scripts/server.js) and [scripts/standalone.js](scripts/standalone.js) |
| Keyboard focus, language and theme | [web/main.js](web/main.js) |
| Layout | [web/styles.css](web/styles.css) |
| Checks | [test](test) |

Use English for code, primary documentation, issues and pull requests. Keep the [Portuguese quick start](docs/pt-BR.md) in sync when setup or exercise steps change. Write interface text in both English and Brazilian Portuguese. Keep names, amounts, warnings and button outcomes consistent. Read each translation aloud. Use the term a wallet owner would look for on the screen.

## Before opening a pull request

- Run `npm run check` with Node.js 22 or later.
- Start the app with `npm start`. Follow the [field test](docs/field-test.md) for the screens you changed. Mention any checks you couldn't run.
- For a behavior change, add a test that would have failed before the change.
- Explain one user-visible outcome and how to reproduce it. Use fictional data in screenshots.

Keep the simulator self-contained. All exercises run locally. Keep the optional proposal link separate from the exercises. Never include wallet details in the link. If your change needs real keys, funds, personal data or a remote API, discuss the design separately before writing code.

## Optional Chrome checks

To check the interface at 320, 375, 430 and 1280 pixels, use Chrome and run the commands below. Playwright is only needed for this test. The app itself has no runtime dependencies.

```sh
npm run build
npm install --ignore-scripts --no-save --package-lock=false playwright-core@1.58.2
node scripts/browser.js
```

The browser test checks the local server and the offline file. It saves screenshots to `dist/layout/` for manual review.
