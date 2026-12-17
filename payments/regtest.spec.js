import assert from 'node:assert/strict'
import test from 'node:test'
import WDK from '@tetherto/wdk'
import WalletManagerBtc from '@tetherto/wdk-wallet-btc'
import { createLocalRecovery } from './recovery.js'
import { withRegtest } from './regtest-node.js'

const binary = process.env.CLAVIS_REGTEST_BITCOIND
const cap = 1_000n
const amount = 25_000n

// Only the two transactions created in this test are indexed. Bitcoin Core
// supplies their bytes, unspent outputs, active-chain inclusion and depth.
function localClient (rpc) {
  const blocks = new Map()
  let payment
  async function details (hash) {
    const block = blocks.get(hash)
    const result = await rpc('getrawtransaction', hash, 1, ...block ? [block] : [])
    assert.equal(result.txid, hash)
    if (block) assert.equal(result.in_active_chain, true)
    return result
  }
  async function listUnspent (address) {
    const utxos = []
    for (const [hash, block] of blocks) {
      const tx = await details(hash)
      for (const output of tx.vout) {
        if (output.scriptPubKey.address !== address) continue
        const coin = await rpc('gettxout', hash, output.n, true)
        if (!coin || (coin.coinbase && coin.confirmations < 101)) continue
        const { height } = await rpc('getblockheader', block)
        assert.equal(coin.scriptPubKey.address, address)
        assert.equal(coin.value, output.value)
        const value = Number(coin.value.toFixed(8).replace('.', ''))
        assert.ok(Number.isSafeInteger(value) && value > 0)
        utxos.push({ tx_hash: hash, tx_pos: output.n, value, height })
      }
    }
    return utxos
  }
  return {
    blocks,
    async connect () {},
    close () {},
    listUnspent,
    async getBalance (address) {
      const outputs = await listUnspent(address)
      return { confirmed: outputs.reduce((sum, item) => sum + item.value, 0) }
    },
    async getTransaction (hash) { return (await details(hash)).hex },
    getBlockHeight () { return rpc('getblockcount') },
    async getHistory (address) {
      if (!payment) return []
      const tx = await details(payment)
      if (!tx.vout.some(out => out.scriptPubKey.address === address)) return []
      const height = tx.blockhash ? (await rpc('getblockheader', tx.blockhash)).height : 0
      return [{ tx_hash: payment, height }]
    },
    async broadcast (hex) {
      if (payment) throw new Error('Payment already submitted')
      const [policy] = await rpc('testmempoolaccept', [hex])
      assert.equal(policy.allowed, true)
      payment = await rpc('sendrawtransaction', hex)
      assert.equal(payment, policy.txid)
    }
  }
}

test('Bitcoin Core mines a recovered WDK payment on disposable regtest', {
  skip: binary === undefined && 'Set CLAVIS_REGTEST_BITCOIND to the absolute path of a verified bitcoind'
}, async () => {
  await withRegtest(binary, async rpc => {
    const client = localClient(rpc)
    const open = phrase => new WDK(phrase).registerWallet('bitcoin', WalletManagerBtc, {
      network: 'regtest', bip: 84, client, transactionMaxFee: cap
    })
    const backup = createLocalRecovery(open)
    let source
    try {
      source = await (await backup.original.getAccount('bitcoin', 0)).getAddress()
      assert.match(source, /^bcrt1q/)
      const [funding] = await rpc('generatetoaddress', 1, source)
      const block = await rpc('getblock', funding, 1)
      client.blocks.set(block.tx[0], funding)
    } finally {
      backup.original.dispose()
    }

    const restored = backup.restore()
    const second = open(WDK.getRandomSeedPhrase(24))
    try {
      const sender = await restored.getAccount('bitcoin', 0)
      const receiver = await second.getAccount('bitcoin', 0)
      const to = await receiver.getAddress()
      const sink = await (await second.getAccount('bitcoin', 1)).getAddress()
      assert.equal(await sender.getAddress(), source)
      assert.equal(sender.path, "m/84'/1'/0'/0/0")
      assert.match(to, /^bcrt1q/)
      assert.equal(new Set([source, sink, to]).size, 3)
      await rpc('generatetoaddress', 100, sink)
      const opening = await sender.getBalance()
      assert.equal(opening, 5_000_000_000n)
      assert.equal(await receiver.getBalance(), 0n)

      const request = Object.freeze({ to, value: amount, feeRate: 2n })
      const quote = await sender.quoteSendTransaction(request)
      assert.ok(quote.fee > 0n && quote.fee <= cap)
      const { hash, fee } = await sender.sendTransaction(request, 0)
      assert.equal(fee, quote.fee)
      assert.deepEqual(await rpc('getrawmempool'), [hash])
      assert.equal((await receiver.getTransaction(hash)).finality, 'pending')

      const [mined] = await rpc('generatetoaddress', 1, sink)
      assert.ok((await rpc('getblock', mined, 1)).tx.includes(hash))
      client.blocks.set(hash, mined)
      const receipt = await receiver.getTransaction(hash)
      assert.equal(receipt.finality, 'confirmed')
      assert.equal(receipt.confirmations, 1)
      assert.equal(receipt.transaction.getId(), hash)
      assert.equal(receipt.transaction.ins[0].witness.length, 2)
      assert.equal(await receiver.getBalance(), amount)
      assert.equal(await sender.getBalance(), opening - amount - fee)
      const incoming = await receiver.getTransfers({ direction: 'incoming' })
      assert.equal(incoming.length, 1)
      assert.equal(incoming[0].txid, hash)
      assert.equal(incoming[0].recipient, to)
      assert.equal(incoming[0].value, amount)
      assert.equal(incoming[0].fee, fee)

      await rpc('generatetoaddress', 5, sink)
      const final = await receiver.getTransaction(hash)
      assert.equal(final.finality, 'final')
      assert.equal(final.confirmations, 6)
    } finally {
      restored.dispose()
      second.dispose()
    }
  })
})
