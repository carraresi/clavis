// Standalone offline address check. No WDK, browser session or network provider.
import { readFile } from 'node:fs/promises'
import { HDKey } from '@scure/bip32'
import { mnemonicToSeedSync, validateMnemonic } from '@scure/bip39'
import { wordlist } from '@scure/bip39/wordlists/english.js'
import { p2wpkh, TEST_NETWORK } from '@scure/btc-signer'
import { computeAddress } from 'ethers'
import { createDecipheriv } from 'node:crypto'

export async function independent(phrase) {
  if (!validateMnemonic(phrase, wordlist)) throw Error('Invalid mnemonic')
  const seed = mnemonicToSeedSync(phrase)
  try {
    const root = HDKey.fromMasterSeed(seed)
    const btc = root.derive("m/84'/1'/0'/0/0")
    const evm = root.derive("m/44'/60'/0'/0/0")
    return [
      p2wpkh(btc.publicKey, { ...TEST_NETWORK, bech32: 'bcrt' }).address,
      computeAddress('0x' + Buffer.from(evm.publicKey).toString('hex')),
    ]
  } finally {
    seed.fill(0)
  }
}

// Interoperability check against the documented format, independent of backup.js.
export async function verifyFiles(wallet, keyFile) {
  if (wallet.length > 2048 || keyFile.length > 2048) throw Error('Invalid size')
  const { version, iv, encrypted } = JSON.parse(wallet)
  const companion = JSON.parse(keyFile)
  if (
    version !== 'clavis-web-test-v1' ||
    companion.version !== version ||
    !Array.isArray(companion.addresses) ||
    companion.addresses.length !== 2
  )
    throw Error('Invalid format')
  const nonce = Buffer.from(iv, 'base64')
  const data = Buffer.from(encrypted, 'base64')
  if (nonce.length !== 12 || data.length <= 16) throw Error('Invalid payload')
  const key = Buffer.from(companion.key, 'base64')
  let plain
  try {
    const decipher = createDecipheriv('aes-256-gcm', key, nonce)
    decipher.setAAD(
      Buffer.from(JSON.stringify([version, ...companion.addresses])),
    )
    decipher.setAuthTag(data.subarray(-16))
    plain = decipher.update(data.subarray(0, -16))
    decipher.final()
    const addresses = await independent(plain.toString('utf8'))
    if (!addresses.every((a, i) => a === companion.addresses[i]))
      throw Error('Different wallet')
  } finally {
    key.fill(0)
    plain?.fill(0)
  }
}

if (import.meta.main) {
  try {
    await verifyFiles(
      await readFile(process.argv[2], 'utf8'),
      await readFile(process.argv[3], 'utf8'),
    )
    console.log('Both addresses match.')
  } catch {
    console.error('Could not verify both files.')
    process.exitCode = 1
  }
}
