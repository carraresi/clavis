import assert from 'node:assert/strict'
import test from 'node:test'
import { runBitcoinCheck } from './bitcoin.js'

test('WDK restores BIP-84 and decodes the signed payment offline without claiming confirmation', async () => {
  assert.deepEqual(await runBitcoinCheck(), {
    network: 'regtest', recovered: true, witnessPresent: true, receivedSats: 25_000, finality: 'pending'
  })
})
