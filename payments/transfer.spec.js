import assert from 'node:assert/strict'
import test from 'node:test'
import WDK from '@tetherto/wdk'
import { localReceiveRequest, openLocalWallet, prepareLocalPayment, confirmedReceipt } from './evm.js'
import { instruments, withLocalChain } from './local-chain.js'
import { runFixturePayment } from './fixture-payment.js'
import { reviewTransfer } from './transfer.js'

test('only a registered Anvil instance can be used, even for chain 31337', () => {
  let called = false
  const forged = { request () { called = true; return '0x7a69' } }
  assert.throws(() => openLocalWallet(WDK.getRandomSeedPhrase(24), forged), /Local provider/)
  assert.equal(called, false)
})

test('local payments reject unsafe amounts and out-of-scope instruments before starting a node', async () => {
  for (const units of [0n, -1n, 100_000_001n, 1, '1', NaN]) {
    await assert.rejects(runFixturePayment('testDollar', units), /Invalid fixture amount/)
  }
  await assert.rejects(runFixturePayment('USDT', 1n), /Unsupported asset/)
})

test('WDK funds an isolated sender, restores, signs and checks both token balance changes', async () => {
  for (const [asset, amount] of [['testDollar', 100_000_000n], ['testGold', 1n]]) {
    const receipt = await runFixturePayment(asset, amount)
    assert.equal(receipt.status, 'confirmed')
    assert.equal(receipt.asset, asset)
    assert.equal(receipt.chainId, 31337)
    assert.equal(receipt.amount, amount)
    assert.equal(receipt.senderBefore - receipt.senderAfter, amount)
    assert.equal(receipt.receiverAfter - receipt.receiverBefore, amount)
    assert.equal(receipt.feeLimit, 300_000_000_000_000n)
    assert.ok(receipt.fee > 0n && receipt.fee <= receipt.feeLimit)
  }
})

test('a changed request or fee stops review and a delayed receipt never sends twice', async () => {
  await withLocalChain(async ({ provider, grantLocalGas, fundData }) => {
    const a = openLocalWallet(WDK.getRandomSeedPhrase(24), provider)
    const b = openLocalWallet(WDK.getRandomSeedPhrase(24), provider)
    try {
      const sender = await a.getAccount('ethereum', 0)
      const receiver = await b.getAccount('ethereum', 0)
      const recipient = await receiver.getAddress()
      const token = instruments.testDollar
      await grantLocalGas(await sender.getAddress())
      const { hash } = await sender.sendTransaction({ to: token, value: 0n, data: fundData })
      await confirmedReceipt(sender, hash)
      const { uri } = await localReceiveRequest(receiver, 'testDollar', '4.5')
      const prepare = request => prepareLocalPayment(sender, receiver, 'testDollar', '4.5', request)
      for (const altered of [
        uri.replace('@31337/', '@1/'), uri.replace(token, instruments.testGold),
        uri.replace(recipient, await sender.getAddress()), uri.replace('4500000', '4500001'),
        uri + '&uint256=4500000', uri + '&data=0x', uri.replace('/transfer?', '/approve?')
      ]) await assert.rejects(prepare(altered), /does not match/)

      const unsafe = await prepare(uri)
      const quote = sender.quoteTransfer.bind(sender)
      sender.quoteTransfer = async () => ({ fee: unsafe.fee + 1n })
      await assert.rejects(unsafe.confirm(), /Unexpected quote/)
      assert.equal(unsafe.state.status, 'cancelled')
      sender.quoteTransfer = quote
      const noGas = await prepare(uri)
      const balance = sender.getBalance.bind(sender)
      sender.getBalance = async () => 0n
      await assert.rejects(noGas.confirm(), /Insufficient fee budget/)
      sender.getBalance = balance

      const stale = await prepare(uri)
      const current = await prepare(uri)
      const wait = receiver.waitForTransaction.bind(receiver)
      let checks = 0
      receiver.waitForTransaction = async (...args) => {
        if (++checks === 1) throw new Error('Simulated read timeout after broadcast')
        const result = await wait(...args)
        if (checks === 2) {
          // An otherwise valid receipt describes a different token amount.
          const actual = result.receipt
          return { ...result, receipt: {
            hash: actual.hash, from: actual.from, to: actual.to, status: actual.status, fee: actual.fee,
            logs: [{ ...actual.logs[0], data: '0x' + '0'.repeat(64) }]
          } }
        }
        return result
      }
      const first = current.confirm()
      await assert.rejects(stale.confirm(), /stale/)
      const pending = await first
      assert.equal(pending.status, 'pending')
      assert.match(pending.hash, /^0x[0-9a-f]{64}$/)
      await assert.rejects(current.confirm(), /already used/)
      await assert.rejects(prepare(uri), /unresolved/)
      assert.deepEqual(await current.reconcile(), pending)
      const result = await current.reconcile()
      assert.equal(result.status, 'confirmed')
      assert.equal(result.hash, pending.hash)
      await assert.rejects(current.reconcile(), /No pending/)
      await assert.rejects(current.confirm(), /already used/)
      assert.equal(await receiver.getTokenBalance(token), 4_500_000n)
      assert.equal(await sender.getTokenBalance(token), 95_500_000n)
    } finally {
      a.dispose()
      b.dispose()
    }
  })
})

test('missing broadcast acknowledgement blocks a fresh review without retrying', async () => {
  const provider = {}
  let attempts = 0
  const prepare = () => reviewTransfer(provider, { from: 'fixture' }, {
    recheck: async () => {},
    send: async () => { attempts++; throw new Error('Response lost') }
  })
  const payment = prepare()
  assert.equal((await payment.confirm()).status, 'unknown')
  await assert.rejects(payment.reconcile(), /No pending/)
  assert.throws(prepare, /unresolved/)
  assert.equal(attempts, 1)
})

test('a reverted transaction is a failed payment and requires a fresh review', async () => {
  const provider = {}
  const hash = '0x' + '1'.repeat(64)
  const review = { from: 'fixture', token: instruments.testGold, fee: 5n }
  const prepare = () => reviewTransfer(provider, review, {
    recheck: async () => {},
    send: async () => ({ hash }),
    read: async () => ({
      hash, finality: 'confirmed', success: false, fee: 3n,
      receipt: { from: review.from, to: review.token, status: 0, hash, fee: 3n }
    })
  })
  const payment = prepare()
  assert.equal((await payment.confirm()).status, 'failed')
  await assert.rejects(payment.confirm(), /already used/)
  assert.equal(prepare().state.status, 'review')
})
