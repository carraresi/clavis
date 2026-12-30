import { test } from 'node:test'
import assert from 'node:assert/strict'
import { derive, fresh } from './core.js'
import { seal, recover } from './backup.js'
import { independent, verifyFiles } from './verify.js'

test('WDK and an independent restore agree on both addresses', async () => {
  const phrase = fresh()
  const addresses = await derive(phrase)
  const files = await seal(phrase, addresses)
  for (const check of [derive, independent]) {
    const result = await recover(...files, check)
    assert.ok(result.phrase === phrase)
  }
})
test('reject mixed, altered, oversized and unrelated backups', async () => {
  const phrase = fresh()
  const addresses = await derive(phrase)
  const [a, b] = await seal(phrase, addresses)
  const [other] = await seal(phrase, addresses)
  for (const file of [
    other,
    a.slice(1),
    'x'.repeat(2049),
    a.replace(/encrypted":"../, 'encrypted":"!!'),
  ]) {
    await assert.rejects(recover(file, b, derive))
  }
  await assert.rejects(recover(a, b.replace(addresses[0], 'wrong'), derive))
  await assert.rejects(recover(a, b, () => derive(fresh())))
})
import { quoteBitcoin } from './core.js'
test('read-only WDK fee with a fictional input and a fixed fee rate', async () => {
  const [from] = await derive(fresh())
  const [to] = await derive(fresh())
  const fee = await quoteBitcoin(from, to, 25000n)
  assert.equal(fee, 282n)
  assert.ok(fee > 0n && fee <= 1000n)
  for (const value of [0n, -1n, 99999n, 1.2])
    await assert.rejects(quoteBitcoin(from, to, value))
  await assert.rejects(quoteBitcoin(from, from, 10000n))
})

test('standalone Node decoder accepts matching files and rejects mixed pairs and changed references', async () => {
  const phrase = fresh()
  const refs = await derive(phrase)
  const [file, key] = await seal(phrase, refs)
  await verifyFiles(file, key)
  const [, other] = await seal(phrase, refs)
  await assert.rejects(verifyFiles(file, other))
  await assert.rejects(verifyFiles(file, key.replace(refs[1], 'invalid')))
})
