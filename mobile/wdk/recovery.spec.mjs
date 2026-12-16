import assert from 'node:assert/strict'
import test from 'node:test'
import { createHash, randomBytes } from 'node:crypto'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import WDK from '@tetherto/wdk'
import WalletManagerBtc from '@tetherto/wdk-wallet-btc'
import { profile } from './profile.ts'
import { makeTestBackup, restoreTestBackup, validBackup } from './recovery.ts'
import { startSession } from './session.ts'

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

function phone (seed, overrides = {}) {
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
const foreground = () => true
const other = value => (value.startsWith('0') ? '1' : '0') + value.slice(1)

test('new WDK instances recover the same offline regtest address for both entropy lengths', async () => {
  for (const length of [12, 24]) {
    const first = phone(WDK.getRandomSeedPhrase(length))
    const backup = await makeTestBackup(first.io, foreground)
    const another = await makeTestBackup(first.io, foreground)
    assert.ok(validBackup(backup))
    assert.ok(another.key !== backup.key && another.copy !== backup.copy)
    assert.ok(another.reference === backup.reference)
    assert.equal(backup.copy.length, length === 12 ? 66 : 87)
    assert.equal(backup.key.length, 50)
    const second = phone(null)
    await restoreTestBackup(second.io, backup, foreground)
    assert.deepEqual(second.calls, ['unwrap', 'temporary', 'discard', 'save'])
    assert.ok(await second.io.address() === await first.io.address())
  }
})

test('changed ciphertext, another key, a wrong reference and a mixed backup fail before saving', async () => {
  const backup = await makeTestBackup(phone(WDK.getRandomSeedPhrase(12)).io, foreground)
  const different = await makeTestBackup(phone(WDK.getRandomSeedPhrase(12)).io, foreground)
  for (const patch of [
    { copy: 'CV8R-A-' + other(backup.copy.slice(7)) },
    { key: 'CV8R-B-' + randomBytes(32).toString('base64url') },
    { reference: other(backup.reference) },
    { copy: different.copy, key: different.key }
  ]) {
    const next = phone(null)
    await assert.rejects(restoreTestBackup(next.io, { ...backup, ...patch }, foreground))
    assert.ok(!next.calls.includes('save'))
    if (next.calls.includes('temporary')) assert.equal(next.calls.at(-1), 'discard')
  }
})

test('no recovery words, foreign versions, non-canonical codes or mainnet addresses', async () => {
  const source = phone(WDK.getRandomSeedPhrase(12))
  const backup = await makeTestBackup(source.io, foreground)
  for (const patch of [
    { copy: 'example '.repeat(12).trim() }, { copy: 'CV7R-A-' + backup.copy.slice(7) },
    { key: backup.key + '=' }, { key: backup.key.slice(0, -1) + 'Z' },
    { reference: '0'.repeat(15) }
  ]) {
    const next = phone(null)
    await assert.rejects(restoreTestBackup(next.io, { ...backup, ...patch }, foreground))
    assert.deepEqual(next.calls, [])
  }
  const foreign = phone(null, { address: async () => 'bc1q' + 'z'.repeat(38) })
  await assert.rejects(restoreTestBackup(foreign.io, backup, foreground))
  assert.deepEqual(foreign.calls, ['unwrap', 'temporary', 'discard'])
})

test('occupied, incomplete or unreadable slots are never replaced, even during a restore', async () => {
  const original = phone(WDK.getRandomSeedPhrase(12))
  const backup = await makeTestBackup(original.io, foreground)
  let reads = 0
  for (const target of [
    phone(WDK.getRandomSeedPhrase(12)), phone(null, { empty: async () => false }),
    phone(null, { empty: async () => { throw new Error('storage') } }),
    phone(null, { empty: async () => ++reads === 1 })
  ]) {
    await assert.rejects(restoreTestBackup(target.io, backup, foreground))
    assert.ok(!target.calls.includes('save'))
  }
})

async function sessionFor (device, authenticate, lock = async () => {}) {
  const states = []
  const snapshots = []
  const session = startSession({
    foreground, lock, unlock: async () => {},
    exists: async () => !(await device.io.empty()), authenticate,
    recovery: device.io
  }, state => { states.push(state.status); snapshots.push(state) })
  await session.initial
  return { session, states, snapshots }
}

test('the success notice belongs only to a verified, newly locked restore', async () => {
  const record = await makeTestBackup(phone(WDK.getRandomSeedPhrase(12)).io, foreground)
  const { session, snapshots } = await sessionFor(phone(null), async () => null)
  assert.equal(await session.restore(record), true)
  assert.deepEqual(snapshots.filter(s => s.restored), [{ status: 'locked', error: null, restored: true }])
  await session.open()
  await session.lock()
  assert.equal(snapshots.at(-1).restored, undefined)
  assert.equal(snapshots.filter(s => s.restored).length, 1)
  await session.close()
})

test('malformed recovery fields never prompt and an approval applies only to the original codes', async () => {
  const record = await makeTestBackup(phone(WDK.getRandomSeedPhrase(12)).io, foreground)
  const device = phone(null)
  let prompts = 0
  const { session } = await sessionFor(device, async () => {
    prompts++
    record.reference = other(record.reference)
    return null
  })
  for (const field of ['copy', 'key', 'reference']) {
    const invalid = { ...record, [field]: [record[field]] }
    assert.equal(validBackup(invalid), false)
    assert.equal(await session.restore(invalid), false)
  }
  assert.equal(prompts, 0)
  assert.equal(await session.restore(record), true)
  assert.equal(prompts, 1)
  await session.close()
})

test('a late storage error locks and rechecks the slot before allowing another restore', async () => {
  const record = await makeTestBackup(phone(WDK.getRandomSeedPhrase(12)).io, foreground)
  const device = phone(null)
  const save = device.io.save
  device.io.save = async words => {
    await save(words)
    throw new Error('late SDK error')
  }
  let locks = 0
  const { session, states, snapshots } = await sessionFor(device, async () => null, async () => { locks++ })
  assert.equal(await session.restore(record), false)
  assert.equal(locks, 2)
  assert.ok(!snapshots.some(s => s.restored))
  assert.equal(states.at(-1), 'locked')
  assert.equal(await session.restore(record), false)
  assert.equal(device.calls.filter(call => call === 'save').length, 1)
  await session.close()
})

test('a restore is not reported as successful when the final lock fails', async () => {
  const record = await makeTestBackup(phone(WDK.getRandomSeedPhrase(12)).io, foreground)
  let locks = 0
  const { session, states } = await sessionFor(phone(null), async () => null, async () => {
    if (++locks === 2) throw new Error('lock failed')
  })
  assert.equal(await session.restore(record), false)
  assert.equal(states.at(-1), 'error')
  assert.ok(!states.includes('ready'))
  await session.close()
})

test('backup requires new device approval and a successful restore always locks', async () => {
  const a = phone(WDK.getRandomSeedPhrase(12))
  let prompts = 0
  const first = await sessionFor(a, async () => ++prompts === 2 ? 'cancelled' : null)
  assert.ok(!(await first.session.backup()))
  await first.session.open()
  assert.ok(!(await first.session.backup()))
  assert.deepEqual(a.calls, [])
  const record = await first.session.backup()
  assert.ok(record)
  assert.ok(!await first.session.restore(record))
  assert.equal(prompts, 3)
  await first.session.close()
  const b = phone(null)
  let accepts = false
  const second = await sessionFor(b, async () => accepts ? null : 'cancelled')
  assert.ok(!await second.session.restore(record))
  assert.deepEqual(b.calls, [])
  accepts = true
  const result = await Promise.all([second.session.restore(record), second.session.restore(record)])
  assert.deepEqual(result, [true, false])
  assert.ok(!second.states.includes('ready'))
  assert.equal(second.states.at(-1), 'locked')
  await second.session.close()
})

test('a background lock after decryption invalidates the candidate before saving', async () => {
  const record = await makeTestBackup(phone(WDK.getRandomSeedPhrase(12)).io, foreground)
  const signal = Promise.withResolvers()
  const resume = Promise.withResolvers()
  const device = phone(null, { temporary: async () => { signal.resolve(); await resume.promise } })
  const { session, states } = await sessionFor(device, async () => null)
  const pending = session.restore(record)
  await signal.promise
  const locking = session.lock()
  resume.resolve()
  await locking
  assert.ok(!await pending)
  assert.deepEqual(device.calls, ['unwrap', 'discard'])
  assert.ok(!states.includes('ready'))
  await session.close()
})

test('a completed backup cannot cross an account switch while WDK is rewrapping', async () => {
  const started = Promise.withResolvers()
  const finish = Promise.withResolvers()
  const a = phone(WDK.getRandomSeedPhrase(12), {
    wrap: async () => {
      started.resolve()
      await finish.promise
      return { encryptedEntropyBuffer: '', encryptionKey: '' }
    }
  })
  const { session } = await sessionFor(a, async () => null)
  await session.open()
  const pending = session.backup()
  await started.promise
  const closed = session.close()
  finish.resolve()
  await closed
  assert.ok(!await pending)
  assert.deepEqual(a.calls, ['read'])
})
