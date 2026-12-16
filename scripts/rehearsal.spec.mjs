// Test runner only. No Node wallet import is reachable from the mobile UI.
// Replay the amount selected by the rehearsal with fresh disposable WDK peers.
import test from 'node:test'
import assert from 'node:assert/strict'
import { initial, reduce, decimal, available, sampleFee, assets } from '../mobile/ui/practice.ts'
import { runFixturePayment } from '../payments/fixture-payment.js'
import { runBitcoinCheck } from '../payments/bitcoin.js'

for (const asset of assets) {
  test(asset + ' half-balance gift matches WDK transfer units', async () => {
    let s = initial()
    function tap (type, payload) { s = reduce(s, { type, ...payload }) }
    tap('backup')
    tap('next')
    tap('match', { mark: s.mark })
    tap('start', { direction: 'receive' })
    tap('asset', { asset })
    tap('receive')
    tap('settled', { id: s.pending.id })
    tap('start', { direction: 'send' })
    tap('amount', { value: decimal(asset, available(s) / 2n) })
    tap('review')
    tap('confirm')
    const { units, id } = s.pending
    assert.equal(s.pending.asset, asset)
    if (asset === 'BTC') {
      const tx = await runBitcoinCheck(units)
      assert.equal(BigInt(tx.requestedSats), units)
      assert.equal(tx.finality, 'pending')
      assert.ok(tx.fee <= tx.feeLimit)
      // This offline check cannot settle a Bitcoin transaction.
    } else {
      const tx = await runFixturePayment(asset === 'USDT' ? 'testDollar' : 'testGold', units)
      assert.equal(tx.status, 'confirmed')
      assert.equal(tx.receiverAfter - tx.receiverBefore, units)
      assert.equal(tx.feeLimit, sampleFee[asset])
    }
    tap('settled', { id })
    assert.equal(s.history[0].units, units)
  })
}
