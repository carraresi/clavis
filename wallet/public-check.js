// Historical third-party samples only. No user wallet, credentials or signing.
import assert from 'node:assert/strict'
import { Transaction, address, networks } from 'bitcoinjs-lib'
import { getAddress, Interface } from 'ethers'
import { incoming, status, simulateClaim, token } from './testnets.js'

const rpcUrl = 'https://ethereum-sepolia-rpc.publicnode.com'
const btcUrl = 'https://mempool.space/signet/api'
async function get(path) {
  const res = await fetch(btcUrl + path, {
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  })
  assert.ok(res.ok)
  return (await res.text()).trim()
}
async function rpc(method, params) {
  assert.ok(
    [
      'eth_getTransactionByHash',
      'eth_getBlockByNumber',
      'eth_call',
      'eth_estimateGas',
    ].includes(method),
  )
  const res = await fetch(rpcUrl, {
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params }),
  })
  assert.ok(res.ok)
  const reply = await res.json()
  assert.ok(reply.id === 1 && reply.result && !reply.error, method)
  return reply.result
}

async function signet() {
  const hash =
    '7344183a14d917b419d488f64968327d5fc1782cca295e70c6a08ae3ca20c4c3'
  const to = 'tb1qq95egvq9w5fdwn4ekwawhsr06x486jn89rxs3e'
  const row = await incoming(0, hash, to)
  assert.equal(row.status, 'confirmed')
  assert.equal(row.value, 8493n)
  assert.equal(await status(row), 'confirmed')
  const tx = Transaction.fromHex(await get('/tx/' + hash + '/hex'))
  assert.equal(tx.getId(), hash)
  assert.equal(
    address.fromOutputScript(tx.outs[1].script, networks.testnet),
    to,
  )
  assert.equal(tx.outs[1].value, row.value)
  const block = await get('/block-height/337543')
  assert.ok(JSON.parse(await get('/block/' + block + '/txids')).includes(hash))
  console.log(
    'Signet · existing transaction checked both ways · 8493 sat · block 337543',
  )
}
async function sepolia() {
  const hash =
    '0x8c378da526d688c2bb19cf78ccb349cf755ae523d2972c9bc28848dfdda0fdef'
  const to = getAddress('0x5a4c5a741e433a42c61f9b81eea03fcd223bc1d4')
  const row = await incoming(1, hash, to)
  assert.equal(row.status, 'confirmed')
  assert.equal(row.value, 2000000n)
  assert.equal(await status(row), 'confirmed')
  const tx = await rpc('eth_getTransactionByHash', [hash])
  assert.equal(Number(tx.blockNumber), 12447947)
  assert.equal(getAddress(tx.from), row.from)
  assert.equal(getAddress(tx.to), token)
  const block = await rpc('eth_getBlockByNumber', [tx.blockNumber, false])
  assert.ok(block.transactions.includes(hash) && tx.blockHash === block.hash)
  const erc = new Interface([
    'function transfer(address,uint256) returns(bool)',
  ])
  assert.equal(tx.input, erc.encodeFunctionData('transfer', [to, row.value]))
  const before = '0x' + (Number(tx.blockNumber) - 1).toString(16)
  const call = { from: tx.from, to: tx.to, data: tx.input }
  assert.equal(BigInt(await rpc('eth_call', [call, before])), 1n)
  const gas = BigInt(await rpc('eth_estimateGas', [call, before]))
  assert.ok(gas > 0n)
  console.log(
    'Sepolia · existing transfer checked both ways · 2 test USDT · block 12447947 · historical simulation OK · estimated gas',
    String(gas),
  )
  await simulateClaim('0x' + '1'.repeat(40))
  console.log('Aave faucet · 1 test USDT simulation OK')
}
for (const run of [signet, sepolia]) {
  try {
    await run()
  } catch (e) {
    console.error(run.name, 'failed', e.message.slice(0, 120))
    process.exitCode = 1
  }
}
