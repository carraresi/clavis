import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import test from 'node:test'
import WDK from '@tetherto/wdk'
import { encrypt, decrypt } from '@tetherto/wdk-utils'

test('WDK rejects the wrong recovery secret and altered ciphertext', () => {
  const key = randomBytes(32).toString('hex')
  const backup = encrypt(WDK.getRandomSeedPhrase(24), key)
  const first = backup.ciphertext[0] === '0' ? '1' : '0'
  const changed = { ...backup, ciphertext: first + backup.ciphertext.slice(1) }
  assert.throws(() => decrypt(backup, randomBytes(32).toString('hex')))
  assert.throws(() => decrypt(changed, key))
})
