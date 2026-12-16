// Disposable Node test peer. No CLI, file, login, RPC or app interface.
// Only the encrypted backup and an independent public-address check leave A.
import { createHash, randomBytes } from 'node:crypto'
import WDK from '@tetherto/wdk'
import { encrypt, decrypt } from '@tetherto/wdk-utils'
import WalletManagerBtc from '@tetherto/wdk-wallet-btc'
import WalletManagerEvm from '@tetherto/wdk-wallet-evm'

const format = 'clavis-local-recovery-v1'
const networks = [
  ['bitcoin', 'regtest', "m/84'/1'/0'/0/0", /^bcrt1q[a-z0-9]{38}$/],
  ['ethereum', 31337, "m/44'/60'/0'/0/0", /^0x[0-9a-fA-F]{40}$/]
]

function open (phrase) {
  // Without a supplied Bitcoin client WDK would select a public server.
  const client = { async connect () { throw new Error('Offline only') } }
  return new WDK(phrase)
    .registerWallet('bitcoin', WalletManagerBtc, { network: 'regtest', bip: 84, client })
    .registerWallet('ethereum', WalletManagerEvm, { chainId: 31337 })
}

async function inspect (wallet, expected) {
  const receipt = {}
  const accounts = []
  for (const [chain, network, path, pattern] of networks) {
    // Exercise both discovery by account index and explicit recovery by path.
    const account = expected
      ? await wallet.getAccountByPath(chain, "0'/0/0")
      : await wallet.getAccount(chain, 0)
    const address = await account.getAddress()
    if (account.path !== path || !pattern.test(address)) throw new Error('Unexpected account')
    const fields = JSON.stringify([format, chain, network, path, address])
    receipt[chain] = createHash('sha256').update(fields).digest('hex')
    if (expected && receipt[chain] !== expected[chain]) throw new Error('Wrong account')
    accounts.push(account)
  }
  if (expected) {
    // Check local signing only after both account identities match.
    const message = 'Clavis offline recovery check ' + randomBytes(32).toString('hex')
    for (const account of accounts) {
      const signature = await account.sign(message)
      if (!await account.verify(message, signature)) throw new Error('Signing check failed')
    }
  }
  return receipt
}

async function create (secret) {
  const phrase = WDK.getRandomSeedPhrase(24)
  const wallet = open(phrase)
  try {
    const receipt = await inspect(wallet)
    const backup = encrypt(JSON.stringify({ format, phrase }), secret)
    return { status: 'created', backup, receipt }
  } finally {
    wallet.dispose()
  }
}

// Pin this test format before calling WDK. Unknown fields could override the
// key derivation parameters. Bound the input before doing any expensive work.
function validEnvelope (data) {
  const sizes = { salt: 64, iv: 24, tag: 32 }
  const hex = value => typeof value === 'string' && /^[0-9a-f]+$/.test(value)
  return data?.version === 1 && data.scryptN === 65536 && data.scryptR === 8 && data.scryptP === 1 &&
    Object.keys(data).length === 8 && Object.entries(sizes).every(([field, size]) =>
      data[field]?.length === size && hex(data[field])) &&
    data.ciphertext?.length <= 1024 && data.ciphertext.length % 2 === 0 && hex(data.ciphertext)
}

async function recover (attempts) {
  // Model one empty, volatile wallet slot. An unsuccessful candidate is always
  // disposed. An occupied slot never accepts a replacement, even a valid one.
  let active
  const results = []
  try {
    for (const { backup, secret, receipt } of attempts) {
      if (active) {
        results.push('occupied')
        continue
      }
      let candidate
      try {
        if (!validEnvelope(backup) || !receipt) throw new Error('Missing recovery data')
        const data = JSON.parse(decrypt(backup, secret))
        if (data.format !== format || !WDK.isValidSeed(data.phrase)) throw new Error('Invalid backup')
        candidate = open(data.phrase)
        await inspect(candidate, receipt)
        active = candidate
        results.push('restored')
      } catch {
        candidate?.dispose()
        results.push('rejected')
      }
    }
    return { results, receipt: active ? await inspect(active) : null }
  } finally {
    active?.dispose()
  }
}

if (process.send) {
  process.once('message', async request => {
    try {
      const result = request.action === 'create'
        ? await create(request.secret)
        : await recover(request.attempts)
      process.send(result)
    } catch {
      // Never forward an exception with SDK diagnostics or recovery material.
      process.send({ status: 'failed' })
    } finally {
      process.disconnect()
    }
  })
}
