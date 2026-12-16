import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID, randomBytes } from 'node:crypto'
import { sheet, scanFirst, scanSecond, manual, grouped } from './backup-entry.ts'

function sample (size) {
  return { copy: 'CV8R-A-' + randomBytes(size).toString('base64url'),
    key: 'CV8R-B-' + randomBytes(32).toString('base64url'), reference: randomBytes(8).toString('hex') }
}

for (const size of [44, 60]) {
  test('separate QR sheets round-trip the ' + size + '-byte test envelope', () => {
    const backup = sample(size)
    const pairing = randomUUID()
    const a = sheet(backup, pairing, 'A')
    const b = sheet(backup, pairing, 'B')
    assert.equal(a.includes(backup.key), false)
    assert.equal(b.includes(backup.copy), false)
    assert.equal(scanFirst(b), undefined)
    const first = scanFirst(a)
    assert.equal(scanSecond(first, a), undefined)
    assert.deepEqual(scanSecond(first, b), backup)
    assert.equal(scanSecond(first, sheet(backup, randomUUID(), 'B')), undefined)
    assert.equal(scanSecond(first, sheet(sample(size), pairing, 'B')), undefined)
    assert.equal(scanSecond(first, b + '|'), undefined)
    assert.equal(scanSecond(first, b.slice(0, -1) + 'z'), undefined)
    assert.equal(scanFirst(a + '\n'), undefined)
    assert.equal(scanFirst(a.replace('REGTEST', 'MAINNET')), undefined)
    assert.equal(scanFirst(a.replace(pairing, 'bad')), undefined)
    assert.equal(scanFirst(a.replace('CV8R-A-', 'CV8R-B-')), undefined)
  })
}

test('input other than the exact pilot transport is ignored', () => {
  const sampleA = scanFirst(sheet(sample(60), randomUUID(), 'A'))
  for (const data of [undefined, {}, null, '', ' ', 'word '.repeat(12), 'bitcoin:abc', 'ethereum:abc',
    'https://example.org', 'CLAVIS-REGTEST-1|', 'A'.repeat(10000), sampleA.copy]) {
    assert.equal(scanFirst(data), undefined)
    assert.equal(scanSecond(sampleA, data), undefined)
  }
  assert.throws(() => sheet(sample(60), 'x', 'A'))
})

test('manual entry preserves case and separators, never truncates', () => {
  const backup = sample(60)
  assert.equal(manual('reference', grouped(backup.reference.toUpperCase())), backup.reference)
  assert.equal(manual('copy', grouped(backup.copy.slice(7), 5)), backup.copy)
  assert.equal(manual('key', grouped(backup.key.slice(7), 5)), backup.key)
  assert.equal(manual('key', 'abc_ ABC-'), 'CV8R-B-abc_ABC-')
  assert.equal(manual('key', 'a'.repeat(44)), undefined)
  assert.equal(manual('reference', 'z'), undefined)
  assert.equal(manual('copy', 'x\ny'), undefined)
  assert.equal(manual('copy', 'é'), undefined)
})
