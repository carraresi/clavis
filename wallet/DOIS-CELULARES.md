# Teste em dois celulares · Clavis 0.3.2

Use apenas ativos sem valor da Signet e da Sepolia. O USDT de teste da Aave não tem resgate na Tether. Não use uma carteira real. Os serviços públicos podem associar endereços e IPs.

## Prepare A e B

Abra o mesmo link HTTPS privado no Chrome do Android ou Safari do iPhone, fora de outros aplicativos. Se necessário, entre na conta do ChatGPT autorizada a ver a prévia. Confira a versão 0.3.2. Escolha PT-BR.

Em cada aparelho, crie uma carteira de teste com chave de acesso. Em **Recuperação**, salve e confira o backup. Guarde o arquivo da chave separado da carteira criptografada. A chave de acesso depende do domínio. Uma carteira temporária pode perder a sessão ao trocar de aplicativo. Prefira uma carteira protegida para este teste.

Compare os endereços em **Receber**. A e B devem ser diferentes em cada rede. Se coincidirem, pare. Não restaure o mesmo backup nos dois aparelhos.

## Abasteça apenas A

1. Em **Receber → Bitcoin**, copie o endereço que começa com tb1q. Solicite de 5.000 a 10.000 sat no [distribuidor da Signet](https://bitcoinsignetfaucet.com/) e faça a verificação humana. Aguarde a confirmação. Confira o saldo em **Consultar saldos**.
2. Em **Receber → USDT · Aave**, copie o endereço 0x de A. Solicite ETH da Sepolia no [Google Cloud](https://cloud.google.com/application/web3/faucet/ethereum/sepolia). O Google exige login. O ETH paga duas taxas, uma pelo pedido de tokens e outra pela transferência. A Clavis limita cada taxa a 0,001 ETH de teste.
3. Quando o ETH aparecer, volte a **Receber → USDT · Aave → Obter 1 USDT de teste da Aave**. Confira seu endereço e a taxa antes de tocar em **Assinar pedido na Sepolia**. Em **Atividade**, consulte o status. Atualize os saldos e aguarde 1 USDT de teste. O ID deste pedido não é o ID do pagamento a B.

Os distribuidores podem limitar pedidos. Nunca pague por esses ativos nem forneça arquivos, frases ou chaves. É possível testar cada rede assim que o saldo correspondente estiver disponível.

## Envie um pagamento de cada vez

1. Em B, abra **Receber → Bitcoin**, digite **1000** e toque em **Atualizar QR**. Em outra rodada, escolha **USDT · Aave** e digite **0,1**.
2. Em A, abra **Enviar** na mesma rede. Cole o texto de **Copiar pedido de pagamento** ou fotografe o QR de B e escolha **Ler QR de uma foto**. Use PNG, JPEG ou WebP até 12 MiB. Se o aparelho salvar em HEIC, use o texto.
3. Confira a rede, o endereço completo de B, o valor e a taxa. Se tudo estiver certo, assine uma vez. Em **Atividade**, use **Consultar status**. Copie o ID da transferência ou selecione **Mostrar ID em QR**.
4. Em B, abra **Receber → Verificar recebimento**, escolha a rede e cole o ID ou leia a foto do QR de A. Toque em **Consultar pagamento**. Aguarde **Confirmado** e consulte os saldos nos dois aparelhos. B não paga taxa.

B deve ganhar 1.000 sat e 0,1 USDT de teste. Se A começou com 1 USDT, restarão 0,9. A taxa do token sai do ETH. Confira cada ID em **Ver transação**. Se o envio estiver pendente ou incerto, consulte o mesmo ID mais tarde. Não reenvie.

Para conferir o resultado com outra pessoa, compartilhe somente os dois IDs públicos de pagamento, sabendo que eles revelam as movimentações e os endereços. Nunca compartilhe backups ou chaves.
