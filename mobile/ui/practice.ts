import type { Asset, Language } from './navigation.ts'

// This reducer only models the on-screen rehearsal. It has no credential,
// address, network, storage, payment or device capability.
export const assets = ['USDT', 'BTC', 'XAUT'] as const
export const people = ['Alex', 'Maya'] as const
export const receiptUnits = { USDT: 25000000n, BTC: 25000n, XAUT: 5000n }
export const sampleFee = { USDT: 300000000000000n, XAUT: 300000000000000n, BTC: 300n }
export const gasBudget = 3000000000000000n
export const personId = { Alex: 'DEMO · 6128', Maya: 'DEMO · 3095' }
export const marks = ['1843', '4726', '6253'] as const
export type Direction = 'send'|'receive'
export type Person = typeof people[number]
type Page = 'wallet'|'security'|'backup'|'match'|'restored'|'receive'|'send'|'review'|'pending'|'done'
type Transfer = { id: number, person: Person, direction: Direction, asset: Asset, units: bigint }
export type State = {
  page: Page, recovered: boolean, wrong: boolean, mark: string,
  asset: Asset, person: Person, text: string, gas: bigint, balances: Record<Asset,bigint>,
  pending?: Transfer, history: Transfer[], revision: number
}
export type Command =
  | { type: 'home'|'security'|'back'|'backup'|'next'|'review'|'receive'|'confirm' }
  | { type: 'start', direction: Direction }
  | { type: 'match', mark: string }
  | { type: 'settled', id: number }
  | { type: 'asset', asset: Asset }
  | { type: 'person', person: Person }
  | { type: 'amount', value: string }

export function hasPracticeProgress (s: State): boolean {
  return s.recovered || s.history.length > 0 || !!s.pending
}

export function initial (mark = '4726'): State {
  return {
    page: 'wallet', recovered: false, wrong: false, mark, asset: 'USDT',
    person: 'Alex', text: '', balances: { USDT: 0n, BTC: 0n, XAUT: 0n },
    gas: gasBudget, history: [], revision: 0
  }
}

export function decimal (asset: Asset, units: bigint): string {
  if (asset === 'BTC') return units.toString()
  const fraction = (units % 1000000n).toString().padStart(6, '0').replace(/0+$/, '')
  return String(units / 1000000n) + (fraction ? '.' + fraction : '')
}

export function quantity (asset: Asset, units: bigint, language: Language): string {
  const pt = language === 'pt-BR'
  const [raw, tail = ''] = decimal(asset, units).split('.')
  const whole = raw.replace(/\B(?=(\d{3})+(?!\d))/g, pt ? '.' : ',')
  const fraction = asset === 'USDT' ? tail.padEnd(2, '0') : tail
  return whole + (fraction ? (pt ? ',' : '.') + fraction : '') + ' ' +
    (asset === 'BTC' ? 'sats' : asset === 'USDT' ? 'USDT' : 'XAU₮')
}

export function parseUnits (asset: Asset, text: string) {
  if (text.length > 16 || !/^(?:0|[1-9]\d{0,8})(?:\.\d{1,6})?$/.test(text)) return 0n
  if (asset === 'BTC') return text.includes('.') ? 0n : BigInt(text)
  const [whole, fraction = ''] = text.split('.')
  return BigInt(whole) * 1000000n + BigInt(fraction.padEnd(6, '0'))
}

export function available (s: State) {
  const left = s.balances[s.asset] - (s.asset === 'BTC' ? sampleFee.BTC : 0n)
  return left > 0n ? left : 0n
}

export function error (s: State) {
  const units = parseUnits(s.asset, s.text)
  if (units <= 0n) return 'amount'
  if (units > available(s)) return 'balance'
  if (s.asset !== 'BTC' && s.gas < sampleFee[s.asset]) return 'gas'
  return null
}

export function qrPayload (asset: Asset) {
  // Plain text only. No wallet scheme, endpoint or payable address.
  return 'CLAVIS DEMO ONLY / ' + asset + ' / ' + decimal(asset, receiptUnits[asset]) +
    (asset === 'BTC' ? ' SATS' : '') + ' / REF 7420'
}

export function reduce (s: State, cmd: Command): State {
  if (s.page === 'pending') {
    const item = s.pending
    if (cmd.type !== 'settled' || !item || item.id !== cmd.id) return s
    const { asset, units, direction } = item
    const sending = direction === 'send'
    const debit = units + (asset === 'BTC' ? sampleFee.BTC : 0n)
    return {
      ...s, page: 'done', history: [item, ...s.history], pending: undefined,
      balances: { ...s.balances, [asset]: s.balances[asset] + (sending ? -debit : units) },
      gas: s.gas - (sending && asset !== 'BTC' ? sampleFee[asset] : 0n)
    }
  }
  switch (cmd.type) {
    case 'security': return { ...s, page: 'security' }
    case 'home': return { ...s, page: 'wallet' }
    case 'back': return { ...s, page: s.page === 'match' ? 'backup' : s.page === 'review' ? 'send' : 'wallet', wrong: false }
    case 'start': return { ...s, page: s.recovered ? cmd.direction : 'backup',
      asset: s.page === 'send' || s.page === 'done' ? s.asset : 'USDT', person: 'Alex', text: '', wrong: false }
    case 'backup': return { ...s, page: 'backup', wrong: false, text: '', asset: 'USDT' }
    case 'next': return s.page === 'backup' ? { ...s, page: 'match', wrong: false } : s
    case 'match':
      if (s.page !== 'match') return s
      return cmd.mark === s.mark ? { ...s, wrong: false, recovered: true, page: 'restored' } : { ...s, wrong: true }
    case 'asset':
      return (s.page === 'send' || s.page === 'receive') && assets.includes(cmd.asset)
        ? { ...s, asset: cmd.asset, text: '' } : s
    case 'person':
      return s.page === 'send' && people.includes(cmd.person) ? { ...s, person: cmd.person } : s
    case 'amount': return s.page === 'send' ? { ...s, text: cmd.value } : s
    case 'review': return s.recovered && s.page === 'send' && !error(s) ? { ...s, page: 'review' } : s
    case 'confirm':
    case 'receive': {
      const incoming = cmd.type === 'receive'
      if (!s.recovered || (incoming ? s.page !== 'receive' : s.page !== 'review' || error(s))) return s
      const units = incoming ? receiptUnits[s.asset] : parseUnits(s.asset, s.text)
      const id = s.revision + 1
      return { ...s, page: 'pending', revision: id, pending: {
        id, person: incoming ? 'Alex' : s.person, asset: s.asset, direction: incoming ? 'receive' : 'send', units
      } }
    }
    default: return s
  }
}
