import QR from 'qrcode'
import { readPhoto } from './qr-photo.js'
import {
  balances,
  incoming,
  prepare,
  prepareClaim,
  faucet,
  parseRequest,
  token,
  display,
  feeText,
  explorer,
  paymentAddress,
  requestUri,
  units,
} from './testnets.js'
import { sendOnce, history, reconcile, unresolved } from './journal.js'

export const networks = ['Bitcoin Signet', 'Ethereum Sepolia']
const names = ['Bitcoin', 'USDT · Aave']
export function payments({
  wallet,
  unlock,
  t,
  btn,
  icon,
  show,
  render,
  modal,
}) {
  let asset = 0,
    mode,
    review,
    qrValue,
    loading = false
  const totals = []
  const received = new Map()
  const from = (i) => paymentAddress(wallet().addresses, i)
  const tabs = () =>
    '<div class="tabs">' +
    names
      .map((n, i) => btn('pick' + i, n, i === asset ? 'active' : ''))
      .join('') +
    '</div>'
  const network = (i) =>
    `<small class="network">${icon('shield', 16)}${networks[i]} · ${t('Test only', 'Somente teste')}</small>`
  const note = (i) =>
    i
      ? t(
          'Aave test token. Never send real USDT. Sepolia ETH pays the fee.',
          'Token de teste da Aave. Nunca envie USDT real. A taxa é paga em ETH da Sepolia.',
        )
      : t(
          'Use Signet only. Other Bitcoin test networks share this address format.',
          'Use apenas a Signet. Outras redes de teste usam o mesmo formato de endereço.',
        )
  const privacy = (i) =>
    t(
      'Queries share your address with ',
      'As consultas compartilham seu endereço com ',
    ) + (i ? 'PublicNode.' : 'mempool.space.')
  function reset() {
    received.clear()
    totals.length = 0
    asset = 0
    loading = false
    clear()
  }
  function clear() {
    review = null
    qrValue = null
  }
  function value(i) {
    return totals[i] ? display(i, totals[i].amount) : '—'
  }
  function cards(hidden) {
    return (
      '<div class="sync">' +
      btn(
        'sync',
        icon('reset', 16) + t('Check balances', 'Consultar saldos'),
        'link',
      ) +
      '</div>' +
      (hidden
        ? ''
        : totals
            .map((v, i) =>
              v
                ? `<small>${networks[i]} · ${i ? feeText(i, v.gas) + ' · ' : ''}${v.time}</small>`
                : '',
            )
            .join(''))
    )
  }
  function receipt(row, hide = false, inbound = false) {
    const labels = {
      pending: t('Pending', 'Pendente'),
      confirmed: t('Confirmed', 'Confirmado'),
      failed: t('Failed', 'Falhou'),
      unknown: t('Submission uncertain', 'Envio incerto'),
    }
    return `<div class="receipt"><strong>${row.claim ? t('Aave faucet · ', 'Faucet Aave · ') : ''}${labels[row.status]} · ${hide ? '••••' : display(row.i, BigInt(row.value))}</strong>
  <small>${networks[row.i]}</small>
  ${hide ? '' : '<code>' + row.to + '</code>' + btn('txid', t('Copy transaction ID', 'Copiar ID da transação'), 'link') + btn('idqr', t('Show ID as QR', 'Mostrar ID em QR'), 'outline')}
  <a rel="noopener noreferrer" target="_blank" href="${explorer(row.i, row.hash)}">${t('View transaction', 'Ver transação')} ↗</a>
  ${!inbound && unresolved(row) ? '<p>' + t('Do not resend. Check the status before sending again.', 'Não reenvie. Confira o status antes de enviar novamente.') + '</p>' + btn('status' + row.i, t('Check status', 'Consultar status'), 'outline') : ''}</div>`
  }
  function inbox(hide) {
    return (
      '<h2>' +
      t('Received this session', 'Recebidos nesta sessão') +
      '</h2>' +
      [...received.values()].map((row) => receipt(row, hide, true)).join('') +
      btn(
        'lookup',
        t('Verify incoming payment', 'Verificar recebimento'),
        'outline',
      )
    )
  }
  const photo = () =>
    '<label class="qr-photo">' +
    t('Read QR from photo', 'Ler QR de uma foto') +
    '<input id="photo" type="file" accept="image/jpeg,image/png,image/webp"></label>'
  function watchPhoto(i, hashOnly) {
    const field = modal.querySelector('#photo')
    const msg = modal.querySelector('[role=alert]')
    const proceed = modal.querySelector(
      hashOnly ? '[data-do=trace]' : '[data-do=quote]',
    )
    field.onchange = async () => {
      const file = field.files[0]
      if (!file) return
      field.disabled = proceed.disabled = true
      msg.textContent = ''
      try {
        const value = await readPhoto(file)
        if (!field.isConnected || !modal.open) return
        if (hashOnly) {
          explorer(i, value)
          modal.querySelector('#hash').value = value
        } else {
          const parsed = parseRequest(i, value, from(i))
          modal.querySelector('#to').value = value
          modal.querySelector('#amount').value = parsed.value
            ? display(i, parsed.value).split(' ')[0]
            : ''
        }
      } catch {
        if (field.isConnected) {
          modal.querySelector(hashOnly ? '#hash' : '#to').value = ''
          if (!hashOnly) modal.querySelector('#amount').value = ''
          msg.textContent = t(
            'Check the network and photo, or paste the text instead.',
            'Confira a rede e a foto ou cole o texto.',
          )
        }
      } finally {
        field.value = ''
        field.disabled = proceed.disabled = false
      }
    }
  }
  function lookup() {
    show(
      t('Verify incoming payment', 'Verificar recebimento'),
      tabs() +
        network(asset) +
        '<label>' +
        t('Transaction ID', 'ID da transação') +
        '<input id="hash" autocomplete="off" spellcheck="false" maxlength="66"></label>' +
        photo() +
        '<p>' +
        t(
          'Check a direct payment to this wallet. The ID will be sent to ',
          'Confira um pagamento direto para esta carteira. O ID será enviado a ',
        ) +
        (asset ? 'PublicNode.' : 'mempool.space.') +
        '</p>' +
        btn('trace', t('Check payment', 'Consultar pagamento'), 'dark'),
    )
    watchPhoto(asset, true)
  }
  function activity(hide) {
    try {
      return networks
        .map((_, i) =>
          history(i, from(i))
            .map((row) => receipt(row, hide))
            .join(''),
        )
        .join('')
    } catch {
      return (
        '<p>' +
        t(
          'Local payment history unavailable.',
          'Histórico local indisponível.',
        ) +
        '</p>'
      )
    }
  }
  async function receive(n) {
    const i = asset,
      to = from(i)
    const uri = requestUri(i, to, n)
    const qr = await QR.toDataURL(uri, { width: 220, margin: 3 })
    if (!wallet() || i !== asset) return
    qrValue = uri
    show(
      t('Receive', 'Receber'),
      tabs() +
        network(i) +
        `
  <div class="receive"><img src="${qr}" alt="QR"><code>${to}</code></div>
  ${btn('copy', t('Copy address', 'Copiar endereço'), 'dark')}
  <label>${t('Request amount', 'Solicitar valor')} (${i ? 'test USDT' : 'sat'})
  <input id="request" inputmode="decimal" maxlength="18" autocomplete="off" placeholder="${t('Optional', 'Opcional')}"></label>
  ${btn('request', t('Update QR', 'Atualizar QR'), 'outline')}
  ${btn('uri', t('Copy payment request', 'Copiar pedido de pagamento'), 'link')}
  ${i ? btn('claim', t('Get 1 test USDT from Aave', 'Obter 1 USDT de teste da Aave'), 'outline') : '<a class="funding" rel="noopener noreferrer" target="_blank" href="https://bitcoinsignetfaucet.com/">' + t('Get Signet sats', 'Obter satoshis da Signet') + ' ↗</a>'}
  ${i ? '<a class="funding" rel="noopener noreferrer" target="_blank" href="https://cloud.google.com/application/web3/faucet/ethereum/sepolia">' + t('Get Sepolia ETH for gas', 'Obter ETH da Sepolia para taxas') + ' ↗</a><small>' + t('Requesting tokens shares this address with PublicNode and costs Sepolia ETH.', 'A solicitação informa este endereço ao PublicNode e custa ETH da Sepolia.') + '</small>' : ''}
  ${btn('lookup', t('Verify incoming payment', 'Verificar recebimento'), 'outline')}
  <small>${note(i)}</small>${i ? '<details><summary>' + t('Token contract', 'Contrato do token') + '</summary><code>' + token + '</code></details>' : ''}`,
    )
    const input = modal.querySelector('#request')
    if (n) input.value = display(i, n).split(' ')[0]
    input.addEventListener('input', () => {
      modal.querySelector('.receive img').hidden = true
      modal.querySelector('[data-do=uri]').disabled = true
    })
  }
  function compose(to = '', amount = '') {
    review = null
    const i = asset
    show(
      t('Send', 'Enviar'),
      tabs() +
        network(i) +
        `
   <label>${t('Recipient', 'Destinatário')}<input id="to" maxlength="320" autocomplete="off" spellcheck="false" placeholder="${t('Address or payment request', 'Endereço ou pedido de pagamento')}"></label>
   ${photo()}<label>${t('Amount', 'Valor')} (${i ? 'test USDT' : 'sat'})<input id="amount" maxlength="18" autocomplete="off" inputmode="${i ? 'decimal' : 'numeric'}" placeholder="${i ? '25.00' : '25000'}"></label>
   <small>${note(i)}</small>
   <p>${privacy(i)} ${t('A fee check also shares the recipient and amount.', 'A consulta da taxa também informa o destinatário e o valor.')}</p>
   ${btn('quote', t('Review payment', 'Revisar pagamento'), 'dark')}`,
    )
    watchPhoto(i, false)
    modal.querySelector('#to').value = to
    modal.querySelector('#amount').value = amount
  }
  function claimApproval(r) {
    show(
      t('Review test token request', 'Revisar pedido de token de teste'),
      network(1) +
        '<p>' +
        t('You receive', 'Você recebe') +
        ' <strong>1 test USDT</strong><code>' +
        r.from +
        '</code></p>' +
        '<p>Aave faucet<code>' +
        faucet +
        '</code></p><p>' +
        t('Token contract', 'Contrato do token') +
        '<code>' +
        token +
        '</code></p>' +
        '<p>' +
        t('You pay at most ', 'Você paga no máximo ') +
        feeText(1, r.fee) +
        t(
          ' on Sepolia. Valid for 90 seconds.',
          ' na Sepolia. Válido por 90 segundos.',
        ) +
        '</p>' +
        btn(
          'approve',
          t('Sign request on Sepolia', 'Assinar pedido na Sepolia'),
          'dark',
        ) +
        btn('close', t('Cancel', 'Cancelar'), 'link'),
    )
    review = r
  }
  function approval(r) {
    const { i, from, to, fee, value } = r
    const amount = display(i, value)
    const cost = feeText(i, fee)
    const line = (k, v) => `<div class="line">${k}<strong>${v}</strong></div>`
    show(
      t('Review payment', 'Revisar pagamento'),
      network(i) +
        `
  <p>${t('From', 'Origem')}<code>${from}</code>${t('To', 'Destino')}<code>${to}</code></p>
  ${i ? '<p>' + t('Aave test token', 'Token de teste da Aave') + '<code>' + token + '</code></p>' : ''}
  ${line(t('Recipient gets', 'Destinatário recebe'), amount)}
  ${line(i ? t('Maximum fee', 'Taxa máxima') : t('Fee', 'Taxa'), cost)}
  ${line(i ? t('Maximum debit', 'Débito máximo') : t('You spend', 'Você gasta'), i ? amount + ' + ' + cost : display(0, value + fee))}
  <p>${t('Public test transaction. This browser keeps the last 25 outgoing payments per asset. Quote expires in 90 seconds.', 'Transação pública de teste. Este navegador guarda os últimos 25 envios por ativo. A cotação expira em 90 segundos.')}</p>
  ${btn('approve', t('Sign and send on ', 'Assinar e enviar na ') + (i ? 'Sepolia' : 'Signet'), 'dark')}
  ${btn('edit', t('Edit payment', 'Editar pagamento'), 'link')}`,
    )
    review = r
  }
  function failure(error) {
    const messages = {
      hash: t(
        'Enter the full transaction ID for this network.',
        'Informe o ID completo desta rede.',
      ),
      unmatched: t(
        'No matching direct payment to this address.',
        'Nenhum pagamento direto para este endereço.',
      ),
      notfound: t(
        'No receipt yet. Verify the network and check again later.',
        'Ainda não há recibo. Confira a rede e tente novamente mais tarde.',
      ),
      recipient: t(
        'Check the recipient, network and token. Use a different wallet on the selected test network.',
        'Confira destinatário, rede e token. Use outra carteira na rede de teste escolhida.',
      ),
      amount: asset
        ? t(
            'Enter up to 10,000 test USDT with at most six decimals. Match the payment request.',
            'Insira até 10.000 USDT de teste com até seis casas decimais. Confira o pedido.',
          )
        : t(
            'Enter 1,000 to 1,000,000 whole satoshis. Match the payment request.',
            'Insira de 1.000 a 1.000.000 de satoshis inteiros. Confira o pedido.',
          ),
      funds: t(
        'Insufficient confirmed test funds for this payment.',
        'Saldo de teste confirmado insuficiente para este envio.',
      ),
      gas: t(
        'You need more Sepolia ETH for gas.',
        'Você precisa de mais ETH da Sepolia para a taxa.',
      ),
      fee: t(
        'Fee unavailable or above the limit. Review again later.',
        'Taxa indisponível ou acima do limite. Revise mais tarde.',
      ),
      changed: t(
        'The quote expired or changed. Review again.',
        'A cotação expirou ou mudou. Revise novamente.',
      ),
      pending: t(
        'Check the pending payment in Activity first.',
        'Confira o envio pendente em Atividade.',
      ),
      storage: t(
        'Secure local payment tracking is unavailable.',
        'O controle local de pagamentos está indisponível.',
      ),
    }
    return (
      messages[error.message] ||
      t(
        'Unable to verify the request or network. Check Activity before retrying.',
        'Não foi possível verificar o pedido ou a rede. Consulte Atividade antes de tentar novamente.',
      )
    )
  }
  async function act(action, button) {
    if (loading) return
    const session = wallet()
    if (!session) return
    const live = () => wallet() === session && button.isConnected
    const i = asset
    loading = true
    button.disabled = true
    try {
      if (action === 'idqr') {
        const link = button.closest('.receipt').querySelector('a')
        const hash = new URL(link.href).pathname.split('/').pop()
        const networkIndex = hash.startsWith('0x') ? 1 : 0
        explorer(networkIndex, hash)
        const image = await QR.toDataURL(hash, { width: 240, margin: 4 })
        if (live())
          show(
            t('Transaction ID', 'ID da transação'),
            network(networkIndex) +
              '<div class="receive"><img alt="QR" src="' +
              image +
              '"><code>' +
              hash +
              '</code></div><p>' +
              t(
                'Verify this ID in the receiving wallet. The QR alone does not confirm payment.',
                'Confira este ID na carteira de destino. O QR sozinho não confirma o pagamento.',
              ) +
              '</p>',
          )
        return
      }
      if (action === 'txid') {
        const link = button.closest('.receipt').querySelector('a')
        await navigator.clipboard.writeText(
          new URL(link.href).pathname.split('/').pop(),
        )
        button.textContent = t('Copied', 'Copiado')
        return
      }
      if (action === 'lookup') {
        mode = 'lookup'
        return lookup()
      }
      if (action === 'trace') {
        const field = modal.querySelector('#hash')
        const hash = field.value.trim().toLowerCase()
        field.disabled = true
        try {
          const row = await incoming(i, hash, from(i))
          if (!live() || !modal.open) return
          received.set(i + hash, row)
          render()
          show(
            t('Incoming payment', 'Pagamento recebido'),
            receipt(row, false, true),
          )
        } finally {
          field.disabled = false
        }
        return
      }
      if (action === 'sync')
        return show(
          t('Check test balances', 'Consultar saldos de teste'),
          '<p>' +
            t(
              'Share your public Bitcoin address with mempool.space and your Ethereum address with PublicNode. Private keys stay here.',
              'Compartilhe seu endereço Bitcoin com mempool.space e seu endereço Ethereum com PublicNode. As chaves privadas ficam aqui.',
            ) +
            '</p>' +
            btn(
              'fetch',
              t('Check both networks', 'Consultar as duas redes'),
              'dark',
            ),
        )
      if (action === 'fetch') {
        button.textContent = t('Checking…', 'Consultando…')
        const results = await Promise.allSettled(
          [0, 1].map((j) => balances(j, from(j))),
        )
        if (!live()) return
        const missing = []
        results.forEach((r, j) => {
          totals[j] =
            r.status === 'fulfilled'
              ? { ...r.value, time: new Date().toLocaleTimeString() }
              : null
          if (!totals[j]) missing.push(networks[j])
        })
        render()
        if (missing.length) {
          modal.querySelector('[role=alert]').textContent =
            t('Unavailable on ', 'Indisponível em ') + missing.join(', ') + '.'
          return
        }
        return modal.close()
      }
      if (action.startsWith('status')) {
        const j = Number(action.at(-1))
        await reconcile(j, from(j))
        if (live()) {
          modal.close()
          render()
        }
        return
      }
      if (action === 'copy' || action === 'uri') {
        await navigator.clipboard.writeText(
          action === 'copy' ? from(i) : qrValue,
        )
        button.textContent = t('Copied', 'Copiado')
        return
      }
      if (action === 'request') {
        const text = modal.querySelector('#request').value.trim()
        return await receive(text ? units(i, text) : null)
      }
      if (action === 'claim') {
        if (i !== 1) throw Error('network')
        if (history(1, from(1)).some(unresolved)) throw Error('pending')
        const result = await prepareClaim(from(1))
        if (live() && modal.open) claimApproval(result)
        return
      }
      if (action === 'quote') {
        const { to, value } = parseRequest(
          i,
          modal.querySelector('#to').value,
          from(i),
        )
        const amount = modal.querySelector('#amount').value.trim()
        const n = value && !amount ? value : units(i, amount)
        if (value && value !== n) throw Error('amount')
        if (history(i, from(i)).some(unresolved)) throw Error('pending')
        button.textContent = t('Checking fee…', 'Consultando taxa…')
        modal.querySelectorAll('input').forEach((el) => (el.disabled = true))
        const result = await prepare(i, from(i), to, n)
        if (live() && modal.open) approval(result)
        return
      }
      if (action === 'edit')
        return compose(review.to, display(i, review.value).split(' ')[0])
      if (action === 'approve') {
        const approved = review
        if (!approved) return
        review = null
        button.textContent = t('Verifying…', 'Verificando…')
        const edit = modal.querySelector('[data-do=edit]')
        if (edit) edit.disabled = true
        const result = await sendOnce(
          approved,
          unlock,
          () => live() && modal.open,
        )
        if (wallet() === session) {
          totals[i] = null
          render()
          if (modal.open)
            show(t('Payment status', 'Status do pagamento'), receipt(result))
        }
        return
      }
      if (action.startsWith('coin') || action.startsWith('pick'))
        asset = Number(action.at(-1))
      if (!action.startsWith('pick'))
        mode = action === 'send' ? 'send' : 'receive'
      if (mode === 'lookup') return lookup()
      if (mode === 'send') return compose()
      await receive()
    } catch (error) {
      if (!live()) return
      if (!modal.open || action === 'approve')
        show(t('Check payment', 'Conferir pagamento'), '')
      modal.querySelector('[role=alert]').textContent = failure(error)
    } finally {
      loading = false
      if (button.isConnected) {
        button.disabled = false
        if (action === 'quote') {
          modal.querySelectorAll('input').forEach((el) => (el.disabled = false))
          button.textContent = t('Review payment', 'Revisar pagamento')
        }
        if (action === 'fetch')
          button.textContent = t('Retry', 'Tentar novamente')
      }
    }
  }
  return { act, reset, clear, cards, value, activity, inbox }
}
