import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import WDK from '@tetherto/wdk'
import WalletManagerBtc from '@tetherto/wdk-wallet-btc'
import config from './wdk.config.cjs'
import { localId, profile } from './profile.ts'
import { startSession } from './session.ts'

test('the worklet exposes only offline Bitcoin address derivation on regtest', async () => {
  assert.deepEqual(config.networks, { bitcoin: { package: '@tetherto/wdk-wallet-btc' } })
  assert.deepEqual(config.allowedMethods, { bitcoin: { methods: ['getAddress'] } })
  assert.equal(config.protocols, undefined)
  assert.deepEqual(Object.keys(profile.networks), ['bitcoin'])
  const { config: options } = profile.networks.bitcoin
  assert.equal(options.network, 'regtest')
  assert.equal(options.client.clientConfig.url, 'about:blank')
  const wdk = new WDK(WDK.getRandomSeedPhrase(24)).registerWallet('bitcoin', WalletManagerBtc, options)
  try {
    const account = await wdk.getAccount('bitcoin', 0)
    assert.ok((await account.getAddress()).startsWith('bcrt1q'))
  } finally {
    wdk.dispose()
  }
})

test('WDK lowercasing cannot merge two case-sensitive Clerk subjects', async () => {
  const digest = async value => createHash('sha256').update(value).digest('hex')
  const id = await localId('user_Test', digest)
  assert.match(id, /^clavis-regtest-v1-[a-f0-9]{64}$/)
  assert.equal(id, await localId('user_Test', digest))
  assert.notEqual(id, (await localId('user_test', digest)).toLowerCase())
  await assert.rejects(localId('   ', digest))
})

async function setup (overrides = {}) {
  const calls = []
  const states = []
  let stored = false
  const session = startSession({
    lock: async () => { calls.push('lock') },
    foreground: () => true,
    exists: async () => stored,
    authenticate: async () => { calls.push('prompt'); return null },
    create: async () => { stored = true; calls.push('create') },
    unlock: async () => { calls.push('unlock') },
    ...overrides
  }, next => states.push(next))
  await session.initial
  return { calls, states, session }
}

test('device approval gates both first creation and subsequent unlocks, even on double taps', async () => {
  const { calls, states, session } = await setup()
  assert.equal(states.at(-1).status, 'new')
  await Promise.all([session.open(), session.open()])
  assert.equal(states.at(-1).status, 'ready')
  await session.lock()
  assert.equal(states.at(-1).status, 'locked')
  await session.open()
  assert.equal(states.at(-1).status, 'ready')
  await session.close()
  assert.deepEqual(calls, ['lock', 'prompt', 'create', 'lock', 'prompt', 'unlock', 'lock'])
})

test('device rejection or unavailable protection never opens a wallet', async () => {
  for (const error of ['cancelled', 'failed', 'unavailable']) {
    const { states, session, calls } = await setup({ authenticate: async () => error })
    await session.open()
    assert.deepEqual(states.at(-1), { status: 'new', error })
    assert.deepEqual(calls, ['lock'])
  }
})

test('a failed storage read never becomes permission to create', async () => {
  const { calls, session, states } = await setup({ exists: async () => { throw new Error() } })
  await session.open()
  assert.deepEqual(states.at(-1), { status: 'error', error: 'failed' })
  assert.deepEqual(calls, ['lock', 'lock'])
})

test('a wallet found during approval cannot be replaced', async () => {
  let stored = false
  const { calls, session, states } = await setup({
    exists: async () => stored,
    authenticate: async () => { stored = true; return null }
  })
  await session.open()
  assert.deepEqual(states.at(-1), { status: 'locked', error: 'cancelled' })
  assert.deepEqual(calls, ['lock'])
})

test('backgrounding invalidates an outstanding device prompt even if the app returns', async () => {
  const prompt = Promise.withResolvers()
  let active = true
  const { calls, session, states } = await setup({
    authenticate: () => prompt.promise,
    foreground: () => active,
    exists: async () => { assert.ok(active); return true }
  })
  const pending = session.open()
  active = false
  await session.lock()
  active = true
  await session.resume()
  prompt.resolve(null)
  await pending
  assert.equal(states.at(-1).status, 'locked')
  assert.deepEqual(calls, ['lock', 'lock', 'lock'])
})

test('a lock requested during WDK creation runs after it and never reports ready', async () => {
  const started = Promise.withResolvers()
  const finish = Promise.withResolvers()
  const { calls, session, states } = await setup({
    create: async () => { started.resolve(); await finish.promise; calls.push('created') }
  })
  const pending = session.open()
  await started.promise
  const locked = session.lock()
  finish.resolve()
  await Promise.all([pending, locked])
  assert.deepEqual(calls, ['lock', 'prompt', 'created', 'lock'])
  assert.ok(states.every(state => state.status !== 'ready'))
})

test('an unlock in flight cannot cross an account change', async () => {
  const started = Promise.withResolvers()
  const finish = Promise.withResolvers()
  const first = await setup({
    exists: async () => true,
    unlock: async () => { started.resolve(); await finish.promise; first.calls.push('unlocked') }
  })
  const pending = first.session.open()
  await started.promise
  const closed = first.session.close()
  const mounted = setup({ lock: async () => { first.calls.push('next') } })
  finish.resolve()
  await Promise.all([pending, closed])
  const second = await mounted
  assert.deepEqual(first.calls, ['lock', 'prompt', 'unlocked', 'lock', 'next'])
  assert.ok(first.states.every(state => state.status !== 'ready'))
  assert.equal(second.states.at(-1).status, 'new')
})
