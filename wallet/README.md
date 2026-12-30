# Clavis Wallet · Web lab

Create a disposable wallet, save two files and check both addresses in a fresh browser. The lab runs offline after loading. **Never send funds, import real keys or share either file.**

## Run locally

Use Node.js 24 and npm from the repository root.

```sh
cd wallet
npm ci --ignore-scripts
npm test
npm run build
npm start
```

Open [the wallet](http://127.0.0.1:3000/). Keep this terminal running. From a second terminal in this directory run `npm run test:browser`. Set `CHROMIUM` to a local Chromium executable if it differs from /usr/bin/chromium. Rebuild after editing. Root-level `npm start` still opens the educational simulator on 4173.

## Try recovery

1. Open Recovery. Record the two test addresses privately and independently of the files. Reloading starts a new empty wallet.
2. Select Back up wallet. Save the encrypted wallet, move it out of Downloads, then save the key somewhere else. Avoid synced folders. Anyone holding both can recover this identity. Losing either file can prevent recovery.
3. In another browser, choose Restore or check backup. Select wallet first and key second. Check both full addresses against your records. A valid pair can belong to someone else.
4. Cancel if either differs. Replacing the wallet discards the current session. Recheck the restored addresses under Recovery.
5. For a separate implementation check, run the following locally with disposable files only.

```sh
node verify.js /path/to/clavis-test-wallet.json /other/path/to/clavis-test-key.json
```

The verifier derives both public addresses without WDK, a Clavis account or an RPC. It shares the file decoder. A match confirms consistency with the supplied reference addresses. It cannot establish who owns the files, prove a spend or identify a substituted pair. See [the format and limitations](ARCHITECTURE.md).

## Teste em português

Selecione PT-BR e abra Recuperação. Anote os dois endereços de teste em separado. Salve a carteira criptografada e guarde a chave em outro lugar. Em outro navegador, selecione Restaurar ou verificar backup. Escolha primeiro a carteira e depois a chave. Compare os dois endereços com suas anotações antes de substituir a carteira atual. Nunca envie dinheiro ou compartilhe os arquivos.

## What the payment screen does

The initial zero is a local placeholder. No balances or prices are fetched. Receive shows an address and QR for inspection only. Review payment uses a fresh disposable recipient. Switch assets and amounts. Bitcoin quotes use a fictional input. USDT uses an example gas fee in ETH. There is no deployed token, signing flow, deposit detection, broadcast or receipt.

[Engineering notes and priorities](ARCHITECTURE.md) · [Apache 2.0](../LICENSE)
