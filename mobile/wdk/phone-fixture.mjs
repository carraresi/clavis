import { createHash } from 'node:crypto'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import WDK from '@tetherto/wdk'
import WalletManagerBtc from '@tetherto/wdk-wallet-btc'
import { profile } from './profile.ts'
// Exercise the pinned WDK worklet secret handlers. Only their Bare-native
// crypto import is adapted to Node for this test. This cannot verify a
// hardware keystore, the native worklet bridge or a real phone prompt.
const require = createRequire(import.meta.url)
const lib = dirname(require.resolve('@tetherto/pear-wrk-wdk/package.json'))
function handlers () {
  const bare = require.resolve('bare-crypto', { paths: [lib] })
  const previous = require.cache[bare]
  try {
    require.cache[bare] = { id: bare, filename: bare, loaded: true, exports: require('node:crypto') }
    return require(join(lib, 'src/handlers/secrets.js'))
  } finally {
    if (previous) require.cache[bare] = previous
    else delete require.cache[bare]
  }
}
const secrets = handlers()

async function firstAddress (words) {
  const manager = new WDK(words).registerWallet('bitcoin', WalletManagerBtc, profile.networks.bitcoin.config)
  try { return await (await manager.getAccount('bitcoin', 0)).getAddress() }
  finally { manager.dispose() }
}

export function phone (seed, overrides = {}) {
  let installed = seed
  let temporary = null
  const calls = []
  const io = {
    read: async () => { calls.push('read'); return installed },
    async wrap (mnemonic) {
      const result = await secrets.getSeedAndEntropyFromMnemonicHandler({ mnemonic })
      try {
        return {
          encryptedEntropyBuffer: result.encryptedEntropyBuffer.toString('base64'),
          encryptionKey: result.encryptionKey.toString('base64')
        }
      } finally {
        for (const bytes of Object.values(result)) bytes.fill(0)
      }
    },
    unwrap: async (copy, key) => {
      calls.push('unwrap')
      return secrets.getMnemonicFromEntropyHandler({
        encryptedEntropy: Buffer.from(copy, 'base64'), encryptionKey: Buffer.from(key, 'base64')
      })
    },
    sha256: async text => createHash('sha256').update(text).digest('hex'),
    address: async () => firstAddress(temporary || installed),
    temporary: async words => { calls.push('temporary'); temporary = words },
    discard: () => { calls.push('discard'); temporary = null },
    empty: async () => !installed,
    save: async words => { calls.push('save'); installed = words },
    ...overrides
  }
  return { io, calls }
}
