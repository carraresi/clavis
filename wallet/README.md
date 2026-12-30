# Clavis Wallet · Developer Preview 0.2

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

Open [the wallet](http://localhost:3000/). Keep this terminal running. From a second terminal in this directory run `npm run test:browser`. Set `CHROMIUM` to a local Chromium executable if it differs from /usr/bin/chromium. Rebuild after editing. Root-level `npm start` still opens the educational simulator on 4173.

## Try a passkey

Open the preview directly in a modern browser on HTTPS or localhost. Keep the same origin and browser profile between sessions. An IP address, embedded frame or in-app browser may prevent WebAuthn. Choose **Create with passkey**. Use only a disposable test identity. Your provider may store or sync a passkey named Clavis test. Expect a registration prompt and a separate verification prompt. No Clavis account is needed.

1. Save and check the two backup files before leaving the browser. The passkey only unlocks an encrypted record in this browser profile.
2. Select **Lock**, reload, then **Unlock with passkey**. Compare both addresses. Each protected tab also locks after five idle minutes. Exporting a backup requires another verification.
3. If the device lacks PRF, choose **Try a temporary wallet**. Reloading discards this session. A failed registration can leave an unused entry in your passkey manager. Clavis never silently falls back to plaintext storage.

Clearing site data, losing the passkey or moving to a different origin can make the local wallet inaccessible. Keep both backup files separately even if your provider syncs passkeys.

## Try recovery

1. Open Recovery. Record the two test addresses privately and independently of the files. A temporary session disappears on reload.
2. Select Back up wallet. Save the encrypted wallet, move it out of Downloads, then save the key somewhere else. Avoid synced folders. Anyone holding both can recover this identity. Losing either file can prevent recovery.
3. In a fresh profile, choose Restore from backup. Select wallet first and key second. Check both full addresses against your records. A valid pair can belong to someone else.
4. Cancel if either differs. Choose Open restored wallet for a temporary session. In a profile without a saved wallet, choose Save with passkey and register a new passkey. Lock, unlock and compare both addresses again. A saved vault cannot be overwritten.
5. For a separate implementation check, run the following locally with disposable files only.

```sh
node verify.js /path/to/clavis-test-wallet.json /other/path/to/clavis-test-key.json
```

The verifier derives both public addresses without WDK, a Clavis account or an RPC. The standalone Node decoder uses its own implementation of the file format. A match confirms consistency with the supplied reference addresses. It cannot establish who owns the files, prove a spend or identify a substituted pair. See [the format and limitations](ARCHITECTURE.md).

## Teste em português

Selecione PT-BR e Criar com chave de acesso. Pode haver duas confirmações. Sem suporte ao PRF, escolha a carteira temporária. Abra Recuperação. Anote os dois endereços de teste em separado. Salve a carteira criptografada e guarde a chave em outro lugar. Em outro navegador, selecione Restaurar backup. Escolha primeiro a carteira e depois a chave. Compare os dois endereços com suas anotações antes de abrir a carteira restaurada. Em um perfil vazio, selecione Salvar com chave de acesso. A chave sozinha não recupera dados apagados. Nunca envie dinheiro ou compartilhe os arquivos.

## What the payment screen does

The initial zero is a local placeholder. No balances or prices are fetched. Receive shows an address and QR for inspection only. Review payment uses a fresh disposable recipient. Switch assets and amounts. Bitcoin quotes use a fictional input. USDT uses an example gas fee in ETH. There is no deployed token, signing flow, deposit detection, broadcast or receipt.

[Engineering notes and priorities](ARCHITECTURE.md) · [Apache 2.0](../LICENSE)
