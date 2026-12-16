import assert from 'node:assert/strict'
import test from 'node:test'
import { runBitcoinCheck } from './bitcoin.js'

test('WDK restores BIP-84 and decodes the signed payment offline without claiming confirmation', async () => {
  for (const amount of [1_000n, 25_000n, 98_000n]) {
    const result = await runBitcoinCheck(amount)
    assert.equal(result.network, 'regtest')
    assert.equal(result.recovered, true)
    assert.equal(result.witnessPresent, true)
    assert.equal(result.requestedSats, Number(amount))
    assert.match(result.hash, /^[0-9a-f]{64}$/)
    assert.equal(result.finality, 'pending')
    assert.ok(result.fee > 0n && result.fee <= result.feeLimit)
  }
})

test('regtest refuses out-of-range or non-integer amounts before creating keys', async () => {
  for (const amount of [-1n, 0n, 999n, 98_001n, '25000', 25000, null]) {
    await assert.rejects(runBitcoinCheck(amount), /Invalid regtest amount/)
  }
})
