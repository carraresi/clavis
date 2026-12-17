import assert from 'node:assert/strict'
import test from 'node:test'
import WDK from '@tetherto/wdk'
import { createLocalRecovery } from './recovery.js'
import { instruments, withLocalChain } from './local-chain.js'
import { startFromPractice } from './entry.js'
import { openLocalWallet, prepareLocalPayment, confirmedReceipt, tokenUnits } from './evm.js'

test('only an allowed language may cross from practice, with no authority to open a wallet', () => {
  const fake = { language: 'pt-BR', account: 1, pending: 25, balance: 500, recovered: true, entries: ['sample'] }
  assert.deepEqual(startFromPractice(fake), { language: 'en', screen: 'choose-create-or-restore' })
  assert.deepEqual(startFromPractice(fake.language), { language: 'pt-BR', screen: 'choose-create-or-restore' })
  assert.equal(startFromPractice('en?gift=btc').language, 'en')
})

test('fixed-point token amounts do not round or accept scientific notation', () => {
  for (const input of ['0', '0.0', '0.0000001', '1e2', '00.1', '-1', '1,90', ' 1', 0.1, null]) {
    assert.throws(() => tokenUnits(input))
  }
  assert.equal(tokenUnits('0.000001'), 1n)
  assert.equal(tokenUnits('25.000001'), 25_000_001n)
})

test('a transaction hash alone cannot complete a payment', async () => {
  for (const finality of ['pending', 'dropped', 'confirmed']) {
    await assert.rejects(confirmedReceipt({
      waitForTransaction: async () => ({ success: false, finality, receipt: null })
    }, 'local'), /not confirmed/)
  }
})

test('recover a new WDK account, pay and receive two local ERC-20s on a disposable chain', async () => {
  await withLocalChain(async ({ provider, grantLocalGas, fundData }) => {
    const backup = createLocalRecovery(phrase => openLocalWallet(phrase, provider))
    const original = backup.original
    let knownAddress
    try {
      const account = await original.getAccount('ethereum', 0)
      knownAddress = await account.getAddress()
      await grantLocalGas(knownAddress)
      for (const token of Object.values(instruments)) {
        const { hash } = await account.sendTransaction({ to: token, value: 0n, data: fundData })
        await confirmedReceipt(account, hash)
      }
    } finally {
      original.dispose()
    }

    const restored = backup.restore()
    const second = openLocalWallet(WDK.getRandomSeedPhrase(24), provider)
    try {
      const sender = await restored.getAccount('ethereum', 0)
      const receiver = await second.getAccount('ethereum', 0)
      assert.equal(sender.path, "m/44'/60'/0'/0/0")
      assert.ok(knownAddress === await sender.getAddress())
      assert.ok(knownAddress !== await receiver.getAddress())
      await assert.rejects(prepareLocalPayment(sender, receiver, 'other', '1'), /Unsupported asset/)
      await assert.rejects(prepareLocalPayment(sender, sender, 'testDollar', '25'), /different receiver/)
      await assert.rejects(prepareLocalPayment(sender, receiver, 'testDollar', '101'), /Insufficient token/)

      for (const [asset, text] of [['testDollar', '25'], ['testGold', '0.005']]) {
        const token = instruments[asset]
        const before = await sender.getTokenBalance(token)
        assert.equal(before, 100_000_000n)
        assert.equal(await receiver.getTokenBalance(token), 0n)
        const review = await prepareLocalPayment(sender, receiver, asset, text)
        assert.ok(review.fee > 0n)
        assert.ok(review.recipient === await receiver.getAddress())
        assert.equal(await receiver.getTokenBalance(token), 0n)
        const first = review.confirm()
        await assert.rejects(review.confirm(), /already used/)
        const receipt = await first
        assert.ok(receipt.fee > 0n && receipt.fee <= review.fee)
        assert.equal(await receiver.getTokenBalance(token), tokenUnits(text))
        assert.equal(await sender.getTokenBalance(token), before - tokenUnits(text))
      }
      await assert.rejects(prepareLocalPayment(receiver, sender, 'testDollar', '1'), /Insufficient fee budget/)
    } finally {
      second.dispose()
      restored.dispose()
    }
  })
})
