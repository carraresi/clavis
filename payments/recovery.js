// A disposable in-memory experiment. There is no import field, server upload,
// native keychain or persistent wallet. A recovery secret is NOT a login passkey.
import { randomBytes } from 'node:crypto'
import WDK from '@tetherto/wdk'
import { encrypt, decrypt } from '@tetherto/wdk-utils'

export function createLocalRecovery (open) {
  const secret = randomBytes(32).toString('hex')
  const phrase = WDK.getRandomSeedPhrase(24)
  const encrypted = JSON.stringify(encrypt(phrase, secret))
  return {
    original: open(phrase),
    restore () {
      const mnemonic = decrypt(JSON.parse(encrypted), secret)
      if (!WDK.isValidSeed(mnemonic)) throw new Error('Invalid local recovery material')
      return open(mnemonic)
    }
  }
}
