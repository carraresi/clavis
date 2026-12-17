import test from 'node:test'
import assert from 'node:assert/strict'
import { hasPracticeProgress, initial, reduce, assets, available, error, quantity, decimal, parseUnits,
  qrPayload, receiptUnits, sampleFee } from '../ui/practice.ts'

test('funds require an explicit reference match and can never be imported', () => {
  const base = initial('1234')
  for (const direction of ['receive', 'send']) {
    const requested = reduce(base, { type: 'start', direction })
    assert.equal(requested.page, 'backup')
    const next = reduce(requested, { type: 'next' })
    const wrong = reduce(next, { type: 'match', mark: '0000' })
    assert.equal(wrong.recovered, false)
    for (const type of ['confirm','review','receive','settled']) {
      assert.equal(reduce(wrong, { type, id: 1 }), wrong)
    }
    const ready = reduce(wrong, { type: 'match', mark: base.mark })
    assert.equal(ready.recovered, true)
    assert.deepEqual(ready.balances, base.balances)
    assert.equal(ready.history.length, 0)
  }
})

test('amounts use exact units and locale formatting, QR is never a payment URI', () => {
  for (const a of assets) {
    assert.equal(parseUnits(a, decimal(a, receiptUnits[a])), receiptUnits[a])
    assert.match(qrPayload(a), /^CLAVIS DEMO ONLY [A-Z0-9/. ]+$/)
    for (const value of ['-1', '+1', '1e1', ' 3', '1.0000001', '0', '01', '1,000.00', 'NaN']) {
      assert.equal(parseUnits(a, value), 0n)
    }
  }
  assert.equal(parseUnits('BTC','1.01'), 0n)
  assert.equal(quantity('USDT',12500000n,'pt-BR'), '12,50 USDT')
  assert.equal(quantity('USDT',12500000n,'en'), '12.50 USDT')
  assert.equal(quantity('BTC',25000n,'pt-BR'), '25.000 sats')
  assert.equal(quantity('XAUT',1n,'en'), '0.000001 XAU₮')
})

for (const asset of assets) {
  test(asset + ' review, fee and settlement are applied at most once', () => {
    let s = { ...initial(), recovered: true }
    const send = (type, fields) => { s = reduce(s, { type, ...fields }) }
    send('start', { direction: 'receive' })
    send('asset', { asset })
    send('receive')
    send('receive')
    send('back')
    send('settled', { id: 0 })
    assert.equal(s.page, 'pending')
    send('settled', { id: 1 })
    send('settled', { id: 1 })
    assert.equal(s.balances[asset], receiptUnits[asset])
    assert.equal(s.history.length, 1)
    send('start', { direction: 'send' })
    const max = available(s)
    send('amount', { value: decimal(asset, max + 1n) })
    send('review')
    assert.equal(s.page, 'send')
    assert.equal(error(s), 'balance')
    send('amount', { value: decimal(asset, max) })
    send('review')
    assert.equal(s.page, 'review')
    send('amount', { value: '0' })
    send('person', { person: 'Maya' })
    assert.equal(s.person, 'Alex')
    const gas = s.gas
    send('confirm')
    send('confirm')
    send('settled', { id: 1 })
    assert.equal(s.page, 'pending')
    send('settled', { id: 2 })
    send('settled', { id: 2 })
    assert.equal(s.history.length, 2)
    assert.equal(s.history[0].units, max)
    assert.equal(s.balances[asset], 0n)
    assert.equal(s.gas, asset === 'BTC' ? gas : gas - sampleFee[asset])
    assert.equal(initial().history.length, 0)
  })
}

test('a lost fee balance blocks confirmation and cancelling keeps all funds', () => {
  const s = { ...initial(), page: 'send', text: '1', recovered: true, balances: { USDT: 2000000n, BTC: 0n, XAUT: 0n } }
  const review = reduce(s, { type: 'review' })
  assert.equal(review.page, 'review')
  const noGas = { ...review, gas: 0n }
  assert.equal(reduce(noGas, { type: 'confirm' }), noGas)
  const cancelled = reduce(review, { type: 'home' })
  assert.equal(reduce(cancelled, { type: 'confirm' }), cancelled)
  assert.equal(cancelled.balances.USDT, 2000000n)
  assert.equal(cancelled.history.length, 0)
})

test('leaving requires confirmation after recovery even before the first transfer', () => {
  const fresh = initial()
  assert.equal(hasPracticeProgress(fresh), false)
  const backup = reduce(fresh, { type: 'backup' })
  const recovered = reduce(reduce(backup, { type: 'next' }), { type: 'match', mark: fresh.mark })
  assert.equal(hasPracticeProgress(recovered), true)
  const receiving = reduce(recovered, { type: 'start', direction: 'receive' })
  const pending = reduce(receiving, { type: 'receive' })
  const settled = reduce(pending, { type: 'settled', id: pending.pending.id })
  assert.equal(settled.history.length, 1)
  assert.equal(hasPracticeProgress(reduce(settled, { type: 'home' })), true)
})
