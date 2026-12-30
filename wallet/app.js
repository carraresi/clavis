import { gate } from './gate.js'
import { readVault, enroll, unseal } from './vault.js'
import { icon } from '../web/icons.js'
import QR from 'qrcode'
import { fresh, derive, quoteBitcoin } from './core.js'
import { seal, recover } from './backup.js'

const main = document.querySelector('main')
const modal = document.querySelector('dialog')
let vault,
  available = false,
  busy = false,
  timer,
  deadline = 0
function resetTimer() {
  if (!state?.protected) return
  clearTimeout(timer)
  deadline = Date.now() + 300000
  timer = setTimeout(lock, 300000)
}
function lock() {
  clearTimeout(timer)
  deadline = 0
  modal.close()
  modal.replaceChildren()
  state = files = peer = pending = null
  verified = false
  events.length = 0
  page = 'wallet'
  asset = 0
  hidden = larger = false
  render()
}
for (const type of ['pointerdown', 'keydown', 'wheel'])
  document.addEventListener(
    type,
    () => {
      if (deadline && Date.now() >= deadline) lock()
      else resetTimer()
    },
    { passive: true },
  )
document.addEventListener('visibilitychange', () => {
  if (deadline && Date.now() >= deadline) lock()
})
window.addEventListener('pagehide', () => {
  if (state) lock()
})
let pt = false,
  hidden = false,
  asset = 0,
  page = 'wallet',
  state,
  files,
  verified = false
const t = (en, br) => (pt ? br : en)
const labels = ['Bitcoin', 'Tether USD']
const symbols = ['BTC', 'USDT']
const networks = ['Bitcoin regtest', 'Local EVM · 31337']
const events = []
const btn = (action, label, cls = '') =>
  `<button class="${cls}" data-do="${action}">${label}</button>`
const arrow = '<span aria-hidden="true">›</span>'
const coin = (i) =>
  i
    ? '<i class="token"><svg viewBox="0 0 32 32" width="27" aria-hidden="true"><path fill="white" d="M6 5h20v5h-7v17h-6V10H6z"/><ellipse cx="16" cy="15" rx="13" ry="2.6" fill="none" stroke="white" stroke-width="1.5"/></svg></i>'
    : '<i>' + icon('btc', 26) + '</i>'
const activity = () =>
  events
    .map(
      ([en, br, time]) =>
        `<div class="line">${icon('check')}<strong>${t(en, br)}</strong><small>${time}</small></div>`,
    )
    .join('')
function record(en, br) {
  events.unshift([
    en,
    br,
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  ])
}

// Engraved landscape, drawn locally without external artwork or fonts.
function landscape() {
  const hill = (path, color, ink, n) =>
    `<path fill="${color}" d="${path}V290H0Z"/>` +
    Array.from(
      { length: n },
      (_, i) =>
        `<path d="${path}" transform="translate(0 ${i * 5})" fill="none" stroke="${ink}" stroke-width=".9"/>`,
    ).join('')
  return `<svg class="land" viewBox="0 0 760 270" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="fade"><stop stop-color="#123e34"/><stop offset=".55" stop-color="#123e34" stop-opacity="0"/></linearGradient></defs>
    <circle cx="556" cy="119" r="70" fill="#e2f7ac"/>
    ${hill('M0 210 Q180 254 344 159 T560 123 Q625 147 760 50', '#41795c', '#7eae78', 44)}
    ${hill('M0 180 Q200 254 320 199 C470 129 515 245 760 96', '#24614b', '#94c67b', 36)}
    ${hill('M0 220 Q188 258 359 198 C507 145 604 206 760 239', '#123e34', '#598e66', 26)}
    ${hill('M0 283 Q350 325 529 239 T760 165', '#143f33', '#9dbf75', 25)}
    <rect width="760" height="270" fill="url(#fade)"/></svg>`
}
function render() {
  document.documentElement.lang = pt ? 'pt-BR' : 'en'
  if (!state) {
    main.innerHTML = gate({ t, btn, icon, pt, vault, available, landscape })
    return
  }
  const wallet = t('Wallet', 'Carteira'),
    history = t('Activity', 'Atividade'),
    recovery = t('Recovery', 'Recuperação')
  const nav = [
    ['wallet', wallet, 'wallet'],
    ['history', history, 'clock'],
    ['backup', recovery, 'shield'],
  ]
  main.innerHTML = `<header><div><b><img src="/clavis.svg" width="37" alt="">Clavis</b>
    <nav>${nav.map(([key, label, glyph]) => btn(key, icon(glyph, 18) + label, page === key ? 'active' : '')).join('')}</nav>
    <aside><small class="status">${t('Test mode', 'Modo de teste')}</small>${btn('lang', pt ? 'EN' : 'PT-BR', 'lang')}</aside>
    </div></header>
    <article>
    <div class="session"><small>${icon(state.protected ? 'key' : 'clock', 17)}${state.protected ? t('Passkey · Locks after 5 min idle', 'Chave de acesso · Bloqueio após 5 min') : t('Temporary · Lost on reload', 'Temporária · Some ao recarregar')}</small>${btn(state.protected ? 'lock' : 'end', state.protected ? t('Lock', 'Bloquear') : t('End session', 'Sair'), 'active')}</div>
    <section class="heading"><h1>${page === 'history' ? history : page === 'backup' ? recovery : t('My wallet', 'Minha carteira')}</h1>
    <small>${icon('shield', 17)}${t('Local only · No real funds', 'Só neste navegador · Sem dinheiro real')}</small></section>
    ${
      page === 'wallet'
        ? `<section class="hero">${landscape()}
      <div class="caption">${t('Test balance', 'Saldo de teste')}${btn('hide', icon(hidden ? 'closed' : 'eye', 19))}</div>
      <div class="amount">${hidden ? '••••' : pt ? 'US$ 0,00' : '$0.00'}</div>
      <div class="actions">${btn('receive', icon('receive') + t('Receive', 'Receber'), 'primary')}${btn('send', icon('send') + t('Review payment', 'Revisar pagamento'), 'glass')}</div>
    </section>`
        : ''
    }
    <div class="grid">
    ${
      page === 'wallet'
        ? `<section class="panel"><h2>${t('Assets', 'Ativos')}</h2>
      ${labels.map((label, i) => btn('coin' + i, coin(i) + `<div>${label}<small>${networks[i]}</small></div><strong>${hidden ? '••••' : '0'} ${symbols[i]}</strong>${arrow}`, 'row')).join('')}
    </section>`
        : ''
    }
    ${
      page !== 'history'
        ? `<section class="panel recovery"><h2>${icon(verified ? 'check' : 'key', 24)}${t('Wallet recovery', 'Recuperação da carteira')}</h2>
      <p>${verified ? t('Both addresses match the backup. Keep the two files separate.', 'Os dois endereços conferem. Guarde os arquivos em locais separados.') : state.protected ? t('Save both files now. A passkey alone cannot restore your wallet if browser data is lost.', 'Salve os dois arquivos. Se perder os dados do navegador, só a chave de acesso não recupera a carteira.') : t('This wallet disappears when you reload. Save both files to recover it later.', 'Ao recarregar a página, a carteira desaparece. Salve os dois arquivos para recuperá-la.')}</p>
      ${btn('save', t('Back up wallet', 'Fazer backup') + icon('go', 17), 'dark')}
      ${btn('restore', state.protected ? t('Check backup', 'Verificar backup') : t('Restore or check backup', 'Restaurar ou verificar backup'), 'link')}
      ${!state.protected && !vault && available ? btn('protect', icon('key') + t('Save with passkey', 'Salvar com chave de acesso'), 'outline') : ''}
    </section>`
        : ''
    }
    ${page === 'backup' ? `<section class="panel"><h2>${t('Your test addresses', 'Seus endereços de teste')}</h2>${addresses(state)}</section>` : ''}
    ${page === 'history' ? `<section class="panel wide"><h2>${t('This session', 'Nesta sessão')}</h2>${activity()}</section>` : ''}
    </div>
    <footer>Clavis Wallet · ${t('Open source', 'Código aberto')}<span>${t('Built with Tether WDK', 'Feita com Tether WDK')}</span></footer>
    </article>`
  main
    .querySelector('[data-do=hide]')
    ?.setAttribute(
      'aria-label',
      hidden
        ? t('Show balances', 'Mostrar saldos')
        : t('Hide balances', 'Ocultar saldos'),
    )
}
function addresses(s) {
  return s.addresses
    .map((a, i) => `<p>${networks[i]}<code>${a}</code></p>`)
    .join('')
}
function show(title, content) {
  modal.innerHTML = `<div class="heading"><h2 id="title">${title}</h2>${btn('close', '×')}</div>${content}<p role="alert"></p>`
  modal.querySelector('button').setAttribute('aria-label', t('Close', 'Fechar'))
  if (!modal.open) modal.showModal()
}
const tabs = () =>
  '<div class="tabs">' +
  symbols
    .map((name, i) => btn('pick' + i, name, asset === i ? 'active' : ''))
    .join('') +
  '</div>'
async function receive() {
  const address = state.addresses[asset]
  const qr = await QR.toDataURL(
    asset ? 'ethereum:' + address + '@31337' : address,
    { width: 204, margin: 4 },
  )
  show(
    t('Test address', 'Endereço de teste'),
    tabs() +
      `<center>${networks[asset]}<img src="${qr}" alt="QR"><code>${address}</code></center>
  <p>${t('Offline. No deposits or balance updates. Never send funds to this address.', 'Sem conexão ou atualização de saldo. Nunca envie dinheiro para este endereço.')}</p>${btn('copy', t('Copy test address', 'Copiar endereço de teste'), 'dark')}`,
  )
}
let picking, peer, pending
let larger = false
async function review() {
  const value = larger ? 50000n : 25000n
  const format = (n) => n.toLocaleString(pt ? 'pt-BR' : 'en-US') + ' sat'
  const quoted = asset
    ? 0n
    : await quoteBitcoin(state.addresses[0], peer[0], value)
  const amount = asset ? (larger ? '50 USDT' : '25 USDT') : format(value)
  const fee = asset ? (pt ? '0,00008 ETH' : '0.00008 ETH') : format(quoted)
  show(
    t('Payment review', 'Revisão do pagamento'),
    tabs() +
      `
    <p>${asset ? t('Example USDT transfer. The gas fee is illustrative.', 'Exemplo de envio de USDT com taxa de rede ilustrativa.') : t('WDK fee estimate at 2 sat/vB using one fictional input.', 'Estimativa do WDK a 2 sat/vB com uma entrada fictícia.')}</p>
    <div class="tabs">${[0, 1].map((i) => btn('size' + i, asset ? (i ? '50' : '25') + ' USDT' : format(i ? 50000n : 25000n), Number(larger) === i ? 'active' : '')).join('')}</div><strong>${networks[asset]}</strong><p>${t('Recipient', 'Destinatário')}<code>${peer[asset]}</code></p>
    <div class="line">${t('Recipient gets', 'Destinatário recebe')}<strong>${amount}</strong></div>
    <div class="line">${t('You pay the fee', 'Taxa por sua conta')}<strong>${fee}</strong></div>
    <div class="line">${t('You spend', 'Você gasta')}<strong>${asset ? amount + ' + ' + fee : format(value + quoted)}</strong></div>
    <p>${t('No test funds. Signing and sending are disabled.', 'Sem saldo de teste. Assinatura e envio desativados.')}</p>${btn('close', t('Done', 'Concluir'), 'dark')}`,
  )
}
function save() {
  show(
    t('Back up wallet', 'Fazer backup'),
    `
    <p>${t('Save the encrypted wallet first. Move it out of Downloads before saving the key separately. Anyone with both files can restore this test wallet.', 'Salve a carteira criptografada e tire-a de Downloads antes de salvar a chave em outro local. Quem tiver os dois arquivos poderá restaurar a carteira de teste.')}</p>
    ${btn('file0', t('1. Save encrypted wallet', '1. Salvar carteira criptografada'), 'dark')}${btn('file1', t('2. Save key file', '2. Salvar arquivo de chave'), 'dark')}
    ${btn('restore', t('Check both files', 'Verificar os dois arquivos'), 'link')}`,
  )
}
function restore() {
  pending = null
  show(
    t('Check a backup', 'Verificar backup'),
    `<p>${t('Use only files created here. Both stay in your browser.', 'Use apenas arquivos criados aqui. Eles ficam no seu navegador.')}</p>
    <label>${t('Encrypted wallet', 'Carteira criptografada')}<input type="file" accept=".json"></label>
    <label>${t('Key file', 'Arquivo de chave')}<input type="file" accept=".json"></label>
    ${btn('check', t('Check addresses', 'Verificar endereços'), 'dark')}`,
  )
}
modal.onclose = () => {
  pending = null
  files = null
  modal.replaceChildren()
}
document.addEventListener('click', async (e) => {
  const button = e.target.closest('button')
  if (!button || button.disabled || busy) return
  const action = button.dataset.do
  try {
    if (deadline && Date.now() >= deadline) return lock()
    if (action === 'lock') return lock()
    if (action === 'end')
      return show(
        t('End temporary session?', 'Sair da sessão temporária?'),
        '<p>' +
          t(
            'You will lose this wallet unless you saved both backup files.',
            'Você perderá esta carteira se não salvou os dois arquivos de backup.',
          ) +
          '</p>' +
          btn('lock', t('End session', 'Encerrar sessão'), 'dark'),
      )
    if (['create', 'temporary', 'unlock', 'protect'].includes(action)) {
      busy = true
      button.disabled = true
      const previous = state
      if (action === 'unlock') {
        const addresses = await derive(await unseal(vault))
        state = { addresses, protected: true }
        record('Wallet unlocked', 'Carteira desbloqueada')
      } else {
        const phrase = action === 'protect' ? state.phrase : fresh()
        if (action === 'temporary') {
          state = { phrase, addresses: await derive(phrase) }
          record('Test wallet created', 'Carteira de teste criada')
        } else {
          if (vault || !available) throw Error()
          vault = await enroll(phrase)
          state = { addresses: await derive(phrase), protected: true }
          record(
            'Wallet protected with passkey',
            'Carteira protegida com chave de acesso',
          )
        }
      }
      if (!previous) verified = false
      resetTimer()
      return render()
    }
    if (['wallet', 'history', 'backup'].includes(action)) page = action
    else if (action === 'lang') pt = !pt
    else if (action === 'hide') hidden = !hidden
    else if (action === 'close') return modal.close()
    else if (action === 'save') {
      busy = true
      const current = state
      const phrase = current.protected ? await unseal(vault) : current.phrase
      if (current !== state) return
      const pair = await seal(phrase, current.addresses)
      if (current !== state) return
      files = pair
      return save()
    } else if (action.startsWith('file')) {
      const i = Number(action.at(-1))
      const a = document.createElement('a')
      a.href = URL.createObjectURL(
        new Blob([files[i]], { type: 'application/json' }),
      )
      a.download = i ? 'clavis-test-key.json' : 'clavis-test-wallet.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 3000)
      return
    } else if (action === 'restore') return restore()
    else if (action === 'check') {
      const inputs = [...modal.querySelectorAll('input')].map(
        (input) => input.files[0],
      )
      if (inputs.some((file) => !file || file.size > 2048)) throw Error()
      button.disabled = true
      const pair = await Promise.all(inputs.map((file) => file.text()))
      const result = await recover(...pair, derive)
      if (!button.isConnected || !modal.open) return
      const same = result.addresses.every((a, i) => a === state?.addresses[i])
      if (!same && state?.protected)
        return show(
          t('Different wallet', 'Outra carteira'),
          '<p>' +
            t(
              'These addresses differ. Lock this wallet first to open the backup separately.',
              'Os endereços diferem. Bloqueie esta carteira para abrir o backup separadamente.',
            ) +
            '</p>' +
            btn('close', t('Close', 'Fechar'), 'dark'),
        )
      if (same) {
        verified = true
        record('Backup verified', 'Backup verificado')
        render()
      } else pending = result
      return show(
        same
          ? t('Both addresses match', 'Os dois endereços conferem')
          : state
            ? t('Different wallet', 'Outra carteira')
            : t('Check both addresses', 'Confira os dois endereços'),
        addresses(result) +
          (same
            ? btn('close', t('Done', 'Concluir'), 'dark')
            : !state
              ? '<p>' +
                t(
                  'Compare both addresses with your records. This opens a temporary session and leaves any saved wallet unchanged.',
                  'Confira os dois endereços. A sessão temporária preserva qualquer carteira salva.',
                ) +
                '</p>' +
                btn(
                  'replace',
                  t('Open restored wallet', 'Abrir carteira restaurada'),
                  'dark',
                )
              : `<p>${t('Compare both addresses with your own records. Restoring discards the current session and any unsaved wallet.', 'Confira os dois endereços com seus registros. A restauração descarta a sessão e a carteira atual se ela não foi salva.')}</p>${btn('replace', t('Replace current wallet', 'Substituir carteira atual'), 'dark')}`),
      )
    } else if (action === 'replace' && pending && !state?.protected) {
      state = pending
      files = null
      verified = true
      events.length = 0
      record('Wallet restored', 'Carteira restaurada')
      modal.close()
      page = 'backup'
    } else if (action === 'copy') {
      await navigator.clipboard.writeText(state.addresses[asset])
      button.textContent = t('Copied', 'Copiado')
      return
    } else {
      if (action.startsWith('size')) {
        larger = action === 'size1'
        return await review()
      }
      if (action.startsWith('coin') || action.startsWith('pick'))
        asset = Number(action.at(-1))
      if (!action.startsWith('pick'))
        picking = action === 'send' ? 'review' : 'receive'
      if (picking === 'receive') return await receive()
      peer ??= await derive(fresh())
      return await review()
    }
    render()
  } catch (error) {
    if (!button.isConnected) return
    button.disabled = false
    if (['unlock', 'protect', 'create', 'save'].includes(action)) {
      if (
        action !== 'unlock' &&
        action !== 'save' &&
        error?.message === 'PRF unavailable'
      ) {
        show(
          t(
            'Passkey cannot protect this wallet',
            'Chave de acesso incompatível',
          ),
          '<p>' +
            t(
              'This passkey does not provide PRF encryption. No wallet was saved. Your passkey manager may still list a test credential. Try another provider or a temporary wallet.',
              'Esta chave não oferece o recurso PRF. Nenhuma carteira foi salva nesta tentativa. O gerenciador pode ter registrado uma chave de teste. Use outro provedor ou uma carteira temporária.',
            ) +
            '</p>' +
            btn('close', t('Close', 'Fechar'), 'dark'),
        )
        return
      }
      show(
        t('Wallet access incomplete', 'Acesso não concluído'),
        '<p>' +
          t(
            'The request was cancelled or passkey verification, PRF or browser storage failed. Reload to check for a saved wallet. You can also restore from both backup files.',
            'A solicitação foi cancelada ou houve falha na verificação, no PRF ou no armazenamento. Recarregue para conferir a carteira salva ou use os dois arquivos de backup.',
          ) +
          '</p>' +
          btn('close', t('Close', 'Fechar'), 'dark'),
      )
      return
    }
    if (!modal.open)
      show(t('Unable to continue', 'Não foi possível continuar'), '')
    modal.querySelector('[role=alert]').textContent =
      action === 'check'
        ? t(
            'Choose a matching wallet and key file in that order.',
            'Selecione a carteira e a chave correspondentes, nessa ordem.',
          )
        : t(
            'Action unavailable in this browser.',
            'Ação indisponível neste navegador.',
          )
  } finally {
    busy = false
  }
})

async function start() {
  if (!crypto.subtle) throw Error()
  try {
    vault = await readVault()
    available = Boolean(
      window.PublicKeyCredential &&
      navigator.credentials &&
      !/^[0-9.]+$/.test(location.hostname),
    )
  } catch {
    available = false
  }
  render()
}
start().catch(() => {
  main.textContent =
    'Cannot open the wallet. Use HTTPS or localhost in a modern browser.'
})

// A page restored from the back-forward cache must start a fresh session.
window.addEventListener('pageshow', (event) => {
  if (event.persisted) location.reload()
})
