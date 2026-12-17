import assert from 'node:assert/strict'
import test from 'node:test'
import { pack, unpack, passwordOK } from './file.ts'

test('a file carries exactly one valid disposable backup', () => {
  for (const size of [59, 80]) {
    const record = { reference: '1234567890abcdef', copy: 'CV8R-A-' + 'A'.repeat(size), key: 'CV8R-B-' + 'A'.repeat(43) }
    const plain = pack(record)
    assert.deepEqual(unpack(plain), record)
    for (const bad of [plain + '|', plain + '\n', plain.slice(0, -1), plain.replace('CV8R', 'MAIN'), 'x'.repeat(1000)]) {
      assert.throws(() => unpack(bad))
    }
  }
})
test('backup passwords reject PINs, repeated characters and ambiguous whitespace', () => {
  for (const weak of ['123456', '1234567890123456', 'x'.repeat(16), ' abcdefghi123456', 'a'.repeat(129)]) {
    assert.equal(passwordOK(weak), false)
  }
  assert.ok(passwordOK('quatro palavras só para teste'))
})
