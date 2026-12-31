import { test } from 'node:test'
import assert from 'node:assert/strict'
import { address, Transaction, networks } from 'bitcoinjs-lib'
import { Interface } from 'ethers'
import WDK from '@tetherto/wdk'
import BTC from '@tetherto/wdk-wallet-btc'
import { fresh, derive } from './core.js'
import {
  units,
  faucet,
  paddedGas,
  requestUri,
  parseRequest,
  token,
  paymentAddress,
  prepare,
  authorize,
  receiptStatus,
  inspectSigned,
  incomingReceipt,
  incoming,
  verifyChain,
  balances,
  status,
} from './testnets.js'

const bitcoin = (n) => address.toBech32(new Uint8Array(20).fill(n), 0, 'tb')
const source = bitcoin(1),
  target = bitcoin(2)
const from = '0x' + '1'.repeat(40),
  to = '0x' + '2'.repeat(40)
const hash = '0x' + '3'.repeat(64)
const genesis =
  '00000008819873e925422c1ff0f99f7cc9bbb232af63a077a480a3633bee1ef6'

test('v0.2 backup reference resolves to WDK testnet path used on Signet', async () => {
  const phrase = fresh()
  const sdk = new WDK(phrase)
  try {
    sdk.registerWallet('bitcoin', BTC, {
      network: 'testnet',
      bip: 84,
      client: {
        async connect() {
          throw Error('offline')
        },
      },
    })
    const btc = await sdk.getAccount('bitcoin', 0)
    assert.ok(
      (await btc.getAddress()) === paymentAddress(await derive(phrase), 0),
    )
  } finally {
    sdk.dispose()
  }
})
test('BIP21, ERC-20 and address-only requests preserve integer amounts', () => {
  for (const [i, receiver, n] of [
    [0, target, 12345n],
    [1, to, 1234567n],
    [1, to, 1n],
  ]) {
    assert.deepEqual(parseRequest(i, requestUri(i, receiver, n)), {
      to: receiver,
      value: n,
    })
    assert.deepEqual(parseRequest(i, requestUri(i, receiver)), { to: receiver })
  }
  assert.equal(units(1, '12,345678'), 12345678n)
  for (const invalid of [
    '-1',
    '0',
    '1.0000001',
    '1e4',
    '10,000.00',
    '10001',
    '',
  ])
    assert.throws(() => units(1, invalid))
  for (const invalid of ['999', '1000001', '0.01', '12e5'])
    assert.throws(() => units(0, invalid))
})
test('refuse cross-network, altered token, extra parameters, self and invalid requests', () => {
  const uri = requestUri(1, to, 10n)
  for (const input of [
    uri.replace(token, from),
    uri.replace('11155111', '1'),
    uri + '&value=10',
    from,
    token,
    '0x' + '0'.repeat(40),
    target,
  ])
    assert.throws(() => parseRequest(1, input, from))
  for (const input of [
    source,
    target.replace('tb', 'bc'),
    target + 'q',
    requestUri(0, target, 1000n) + '&amount=1',
    uri,
  ])
    assert.throws(() => parseRequest(0, input, source))
})
test('network identity checked before address disclosure', async (t) => {
  let count = 0
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    count++
    assert.ok(!url.includes(source) && !(opts.body || '').includes(from))
    return url.includes('mempool')
      ? new Response('wrong')
      : Response.json({ id: 1, result: '0x1' })
  })
  await assert.rejects(balances(0, source))
  await assert.rejects(verifyChain(1))
  assert.equal(count, 5)
})
test('only confirmed outputs fund a quote, fee changes and expired approvals stop before signing', async (t) => {
  let rate = 2
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    assert.equal(opts.body, undefined)
    if (url.endsWith('/block-height/0')) return new Response(genesis)
    if (url.endsWith('/utxo'))
      return Response.json(
        [true, false].map((confirmed, index) => ({
          status: { confirmed, block_height: 42 },
          txid: String(index).repeat(64),
          vout: 0,
          value: 100000,
        })),
      )
    return Response.json({ halfHourFee: rate })
  })
  const r = await prepare(0, source, target, 25000n)
  assert.equal(r.fee, 282n)
  await assert.rejects(prepare(0, source, target, 150000n), /funds/)
  rate = 3
  await assert.rejects(
    authorize(r, null, () => true),
    /changed/,
  )
  await assert.rejects(
    authorize({ ...r, expires: 0 }, null, () => true),
    /changed/,
  )
  rate = 1000
  await assert.rejects(prepare(0, source, target, 25000n), /fee/)
})
test('decode synthetic transaction and fail closed on recipient or fee mismatch', () => {
  const tx = new Transaction()
  tx.addInput(new Uint8Array(32), 0)
  tx.setWitness(0, [Uint8Array.of(1), Uint8Array.of(2)])
  tx.addOutput(address.toOutputScript(target, networks.testnet), 25000n)
  tx.addOutput(address.toOutputScript(source, networks.testnet), 74718n)
  const r = {
    i: 0,
    from: source,
    to: target,
    fee: 282n,
    value: 25000n,
    coins: [{ tx_hash: '0'.repeat(64), tx_pos: 0, value: 100000 }],
  }
  assert.equal(inspectSigned(r, tx.toHex()), tx.getId())
  assert.throws(() => inspectSigned({ ...r, to: bitcoin(3) }, tx.toHex()))
  assert.throws(() => inspectSigned({ ...r, fee: 1n }, tx.toHex()))
})
test('Sepolia success requires the exact token Transfer event', () => {
  const abi = new Interface([
    'event Transfer(address indexed from,address indexed to,uint256 value)',
  ])
  const log = {
    ...abi.encodeEventLog('Transfer', [from, to, 1000n]),
    address: token,
    transactionHash: hash,
  }
  const r = {
    transactionHash: hash,
    from,
    to: token,
    status: '0x1',
    logs: [log],
  }
  const row = { hash, from, to, value: '1000' }
  assert.equal(receiptStatus(r, row), 'confirmed')
  assert.equal(receiptStatus(null, row), 'pending')
  assert.equal(receiptStatus({ ...r, status: '0x0' }, row), 'failed')
  for (const change of [{ value: 123n }, { to: from }, { hash: 'bad' }])
    assert.throws(() => receiptStatus(r, { ...row, ...change }))
  assert.throws(() =>
    receiptStatus({ ...r, logs: [{ ...log, removed: true }] }, row),
  )
})
test('Signet receipt must match the exact destination and amount', async (t) => {
  const txid = 'a'.repeat(64)
  t.mock.method(globalThis, 'fetch', async (url) =>
    url.endsWith('/block-height/0')
      ? new Response(genesis)
      : Response.json({
          txid,
          status: { confirmed: true },
          vout: [{ scriptpubkey_address: target, value: 12345 }],
        }),
  )
  const row = { i: 0, hash: txid, from: source, to: target, value: '12345' }
  assert.equal(await status(row), 'confirmed')
  await assert.rejects(status({ ...row, value: '12346' }))
})

test('an unresolved payment in another tab blocks unlock and automatic replay', async (t) => {
  const { sendOnce, history } = await import('./journal.js')
  const oldStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')
  const oldLocks = Object.getOwnPropertyDescriptor(navigator, 'locks')
  const row = {
    i: 0,
    from: source,
    to: target,
    value: '25000',
    status: 'unknown',
    hash: 'a'.repeat(64),
  }
  const storage = { getItem: () => JSON.stringify([row]) }
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: storage,
  })
  Object.defineProperty(navigator, 'locks', {
    configurable: true,
    value: { request: (_, opts, run) => run({}) },
  })
  t.after(() => {
    if (oldStorage)
      Object.defineProperty(globalThis, 'localStorage', oldStorage)
    else delete globalThis.localStorage
    if (oldLocks) Object.defineProperty(navigator, 'locks', oldLocks)
    else delete navigator.locks
  })
  const unlock = t.mock.fn()
  const run = () =>
    sendOnce(
      { i: 0, from: source, to: target, value: 25000n },
      unlock,
      () => true,
    )
  await assert.rejects(run(), /pending/)
  row.status = 'pending'
  await assert.rejects(run(), /pending/)
  assert.equal(unlock.mock.callCount(), 0)
  row.hash = 'bad'
  assert.throws(() => history(0, source))
})

test('receive rejects Bitcoin change, incorrect IDs and unsafe amounts', async () => {
  const id = 'e'.repeat(64)
  const tx = {
    txid: id,
    vin: [{ prevout: { scriptpubkey_address: source } }],
    vout: [
      { scriptpubkey_address: target, value: 10000 },
      { scriptpubkey_address: source, value: 20000 },
    ],
    status: { confirmed: false },
  }
  const row = incomingReceipt(0, id, target, tx)
  assert.equal(row.status, 'pending')
  assert.equal(row.value, 10000n)
  assert.throws(() => incomingReceipt(0, id, source, tx))
  assert.throws(() => incomingReceipt(0, 'd'.repeat(64), target, tx))
  tx.vout[0].value = 0.1
  assert.throws(() => incomingReceipt(0, id, target, tx))
  await assert.rejects(incoming(1, id, to), /hash/)
})
test('incoming token proof binds network token, amount, sender and receiver', () => {
  const abi = new Interface([
    'event Transfer(address indexed from,address indexed to,uint256 value)',
  ])
  const log = {
    ...abi.encodeEventLog('Transfer', [from, to, 25000000n]),
    address: token,
    transactionHash: hash,
  }
  const receipt = {
    transactionHash: hash,
    from,
    to: token,
    status: '0x1',
    logs: [log],
  }
  assert.equal(incomingReceipt(1, hash, to, receipt).value, 25000000n)
  assert.throws(() => incomingReceipt(1, hash, from, receipt))
  for (const change of [
    { address: from },
    { removed: true },
    { transactionHash: '0x' + 'f'.repeat(64) },
  ]) {
    assert.throws(() =>
      incomingReceipt(1, hash, to, {
        ...receipt,
        logs: [{ ...log, ...change }],
      }),
    )
  }
  for (const change of [
    { from: to },
    { status: '0x0' },
    { logs: [log, log] },
  ]) {
    assert.throws(() => incomingReceipt(1, hash, to, { ...receipt, ...change }))
  }
})

test('gas margin never exceeds the hard ceiling', () => {
  assert.equal(paddedGas(50000n), 60000n)
  assert.equal(paddedGas(142008n), 150000n)
  assert.throws(() => paddedGas(150001n))
  assert.throws(() => paddedGas(20999n))
})
test('faucet receipt must mint to the requesting account', () => {
  const abi = new Interface([
    'event Transfer(address indexed from,address indexed to,uint256 value)',
  ])
  const row = { hash, from, to: faucet, value: 1000000n, claim: true }
  const receipt = (recipient) => ({
    transactionHash: hash,
    status: '0x1',
    from,
    to: faucet,
    logs: [
      {
        address: token,
        transactionHash: hash,
        ...abi.encodeEventLog('Transfer', [
          '0x' + '0'.repeat(40),
          recipient,
          row.value,
        ]),
      },
    ],
  })
  assert.equal(receiptStatus(receipt(from), row), 'confirmed')
  assert.throws(() => receiptStatus(receipt(to), row))
  assert.throws(() => receiptStatus(receipt(from), { ...row, claim: false }))
})
