# Clavis Wallet · Testnet Preview 0.3.2

Send and receive test assets on Bitcoin Signet and Ethereum Sepolia. Clavis uses Tether WDK locally. **No mainnet, real funds, real keys or production use.** The Sepolia token is an Aave test asset. It has no monetary value or redemption rights.

[Teste em dois celulares](DOIS-CELULARES.md) · [Public network checks](PUBLIC-CHECK.md)

## Try a payment between two browsers

1. Open separate profiles for the payer and recipient. Create disposable wallets. Save and check backups first.
2. On the receiving side, select **Receive** and choose Bitcoin or USDT · Aave. Enter an optional amount, select **Update QR**, then **Copy payment request**. Only share a test address or payment request. Never share recovery files.
3. The payer needs Signet coins or [Aave test USDT on Sepolia](https://sepolia.etherscan.io/token/0xaA8E23Fb1079EA71e0a56F48a2aA51851D8433D0) plus Sepolia ETH for gas. Fund the payer with [Signet sats](https://bitcoinsignetfaucet.com/) and [Sepolia ETH](https://cloud.google.com/application/web3/faucet/ethereum/sepolia). Under **Receive → USDT · Aave**, select **Get 1 test USDT from Aave**, check the address and maximum fee, then **Sign request on Sepolia**. Wait for confirmation and refresh balances. Save enough test ETH for the payment. **Check balances** reads both networks on demand. An em dash means no current reading.
4. Choose **Send** on the same network and paste the request or select **Read QR from photo**. A bare address requires a separate amount. Bitcoin amounts use whole satoshis. The test token supports six decimals. Check the full address and network independently of the QR.
5. Choose **Review payment**. Check the credit, fee and total. Close to cancel. Only **Sign and send** initiates signing and submission. A protected wallet asks for its passkey again. Temporary wallets use the explicit button alone.
6. Use **Activity → Check status** and the explorer to inspect the outgoing transaction. If the result is uncertain, do not repeat it from another device. Choose **Copy transaction ID** and share only the public ID with the recipient.
7. On the receiving side, open **Receive → Verify incoming payment** or **Activity → Verify incoming payment**. Select the network, paste the ID or read the sender’s transaction ID QR from a photo and compare the amount against the original request. Refresh balances separately. Recheck pending IDs after inclusion. Only manually checked receipts appear during the current session. Check that the ID has not already been used for a different order.

[Two-wallet validation report and reproduction steps](PAYMENT-CHECK.md)

**Privacy.** Public network queries disclose test addresses and IP information to mempool.space or PublicNode. Fee estimation may disclose recipient and amount. Signed test transactions are public. Outgoing metadata persists unencrypted in this browser, including for temporary wallets. See [security and limits](ARCHITECTURE.md).

## Run locally

Use Node.js 24 and npm from the repository root.

```sh
cd wallet
npm ci --ignore-scripts
npm test
npm run build
npm start
```

Open [the wallet](http://localhost:3000/). Keep this terminal running. From a second terminal in this directory run `npm run test:browser`. Set `CHROMIUM` to a local Chromium executable if it differs from /usr/bin/chromium. Rebuild after editing. Run `npm run test:networks` for an optional read-only check of the public endpoints without wallet addresses. Root-level `npm start` still opens the educational simulator on 4173.

## Try a passkey

Open the preview directly in a modern browser on HTTPS or localhost. Keep the same origin and browser profile between sessions. An IP address, embedded frame or in-app browser may prevent WebAuthn. Choose **Create with passkey**. Use only a disposable test identity. Your provider may store or sync a passkey named Clavis test. Expect a registration prompt and a separate verification prompt. No Clavis account is needed.

1. Save and check the two backup files before leaving the browser. The passkey only unlocks an encrypted record in this browser profile.
2. Select **Lock**, reload, then **Unlock with passkey**. Compare both addresses. Each protected tab also locks after five idle minutes. Exporting a backup requires another verification.
3. If the device lacks PRF, choose **Try a temporary wallet**. Reloading discards this session. A failed registration can leave an unused entry in your passkey manager. Clavis never silently falls back to plaintext storage.

Clearing site data, losing the passkey or moving to a different origin can make the local wallet inaccessible. Keep both backup files separately even if your provider syncs passkeys.

## Try recovery

1. Open Recovery. Record the Signet and Sepolia addresses privately and independently of the files. A temporary session disappears on reload.
2. Select Back up wallet. Save the encrypted wallet, move it out of Downloads, then save the key somewhere else. Avoid synced folders. Anyone holding both can recover this identity. Losing either file can prevent recovery.
3. In a fresh profile, choose Restore from backup. Select wallet first and key second. Check both full addresses against your records. A valid pair can belong to someone else.
4. Cancel if either differs. Choose Open restored wallet for a temporary session. In a profile without a saved wallet, choose Save with passkey and register a new passkey. Lock, unlock and compare both addresses again. A saved vault cannot be overwritten.
5. For a separate implementation check, run the following locally with disposable files only.

```sh
node verify.js /path/to/clavis-test-wallet.json /other/path/to/clavis-test-key.json
```

The verifier derives the original regtest and Ethereum backup references without WDK, a Clavis account or an RPC. Signet reuses the regtest witness program with the tb prefix. The standalone Node decoder uses its own implementation of the file format. A match confirms consistency with the supplied reference addresses. It cannot establish who owns the files, prove a spend or identify a substituted pair. See [the format and limitations](ARCHITECTURE.md).

## Teste em português

Selecione PT-BR e Criar com chave de acesso. Pode haver duas confirmações. Sem suporte ao PRF, escolha a carteira temporária. Abra Recuperação. Anote os dois endereços de teste em separado. Salve a carteira criptografada e guarde a chave em outro lugar. Em outro navegador, selecione Restaurar backup. Escolha primeiro a carteira e depois a chave. Compare os dois endereços com suas anotações antes de abrir a carteira restaurada. Em um perfil vazio, selecione Salvar com chave de acesso. A chave sozinha não recupera dados apagados. Nunca envie dinheiro ou compartilhe os arquivos.

Em **Receber**, selecione a rede, informe o valor opcional e atualize o QR. Copie o pedido e cole em **Enviar** na outra carteira. Confira a rede, o endereço, o valor e a taxa. Para o token de teste da Aave, são necessários ETH da Sepolia para a taxa. Em **Atividade**, copie o ID da transação. Na carteira de destino, abra **Receber → Verificar recebimento**, escolha a rede e cole o ID. Compare o valor com o pedido e consulte o saldo. Se houver dúvida, não reenvie.

[Engineering notes and priorities](ARCHITECTURE.md) · [Apache 2.0](../LICENSE)
