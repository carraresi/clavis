// Standalone offline address check. No WDK, browser session or network provider.
import { readFile } from 'node:fs/promises'
import { HDKey } from '@scure/bip32'
import { mnemonicToSeedSync, validateMnemonic } from '@scure/bip39'
import { wordlist } from '@scure/bip39/wordlists/english.js'
import { p2wpkh, TEST_NETWORK } from '@scure/btc-signer'
import { computeAddress } from 'ethers'
import { recover } from './backup.js'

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

if (import.meta.main) {
  try {
    await recover(
      await readFile(process.argv[2], 'utf8'),
      await readFile(process.argv[3], 'utf8'),
      independent,
    )
    console.log('Both addresses match.')
  } catch {
    console.error('Could not verify both files.')
    process.exitCode = 1
  }
}
