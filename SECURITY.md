# Security

The Clavis web app simulates wallet decisions. It does not generate keys, sign transactions, store backups or connect to a wallet. A successful exercise says nothing about whether a real backup works.

Do not enter or share recovery words, passwords, private keys, wallet addresses or account screenshots. Use only the example data from the simulator.

## Local WDK checks

The [payments package](payments/README.md) creates temporary keys for automated tests only. Never reuse them, fund a test address, supply your own recovery data or point the tests at a public network. Local encrypted test data is disposable. JavaScript strings may remain in memory. Keep memory dumps, transaction payloads and private logs out of public reports.

## Reporting a concern

For an ordinary bug with fictional data, open an issue and describe what you saw. If the problem could expose information or affect someone’s funds, use **Security → Report a vulnerability** on GitHub if available. Otherwise, use a private contact method listed on the maintainer’s GitHub profile. Keep sensitive details out of public issues.

Include the revision, browser version, affected screen and the smallest example that shows the problem. Remove all personal information before sharing it.
