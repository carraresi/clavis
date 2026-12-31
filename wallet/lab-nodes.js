// Node-only test adapters. No network settings or fixture logic enter the web bundle.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { createRequire } from 'node:module'
import { readFile } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { address, networks } from 'bitcoinjs-lib'
import { keccak256, AbiCoder, Interface, toBeHex } from 'ethers'
import { chainId, token, faucet, faucetHash } from './testnets.js'
import assert from 'node:assert/strict'

const requirePayment = createRequire(
  new URL('../payments/package.json', import.meta.url),
)
const abi = new Interface([
  'function balanceOf(address) view returns (uint256)',
])
const sepolia =
  '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9'
const signet =
  '00000008819873e925422c1ff0f99f7cc9bbb232af63a077a480a3633bee1ef6'
const evmMethods = new Set([
  'eth_chainId',
  'eth_call',
  'eth_getCode',
  'eth_getBalance',
  'eth_getTransactionCount',
  'eth_gasPrice',
  'eth_estimateGas',
  'eth_sendRawTransaction',
  'eth_getTransactionReceipt',
])

async function loadCode(contract, cached, hash) {
  const code = cached
    ? (await readFile(cached, 'utf8')).trim()
    : (
        await (
          await fetch('https://ethereum-sepolia-rpc.publicnode.com', {
            redirect: 'error',
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              id: 1,
              jsonrpc: '2.0',
              method: 'eth_getCode',
              params: [contract, 'latest'],
            }),
            signal: AbortSignal.timeout(12000),
          })
        ).json()
      ).result
  assert.equal(keccak256(code), hash)
  return code
}

export async function tokenCode() {
  return Promise.all([
    loadCode(
      token,
      process.env.CLAVIS_TOKEN_RUNTIME,
      '0xada27a4287f9171a4d23a4d5977c9a583d718906f6aa2d6d7f24739c397306f2',
    ),
    loadCode(faucet, process.env.CLAVIS_FAUCET_RUNTIME, faucetHash),
  ])
}
export async function withAnvil([code, faucetCode], run) {
  const arch = process.arch === 'x64' ? 'amd64' : process.arch
  const path = requirePayment.resolve(
    '@foundry-rs/anvil-' + process.platform + '-' + arch + '/bin/anvil',
  )
  const child = spawn(
    path,
    [
      '--host',
      '127.0.0.1',
      '--port',
      '0',
      '--chain-id',
      String(chainId),
      '--accounts',
      '0',
      '--no-cors',
    ],
    { env: { NO_COLOR: '1' }, stdio: ['ignore', 'pipe', 'ignore'] },
  )
  const done = once(child, 'close')
  const timer = setTimeout(() => child.kill(), 60000)
  try {
    let url
    const lines = createInterface({ input: child.stdout })
    for await (const line of lines) {
      const port = /Listening on 127\.0\.0\.1:(\d+)/.exec(line)
      if (port) {
        url = 'http://127.0.0.1:' + port[1]
        break
      }
    }
    child.stdout.resume()
    assert.ok(url)
    const rpc = async (method, params = []) => {
      const res = await fetch(url, {
        redirect: 'error',
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal: AbortSignal.timeout(5000),
        body: JSON.stringify({ id: 1, jsonrpc: '2.0', method, params }),
      })
      const response = await res.json()
      if (response.error) throw Error('Anvil failed ' + method)
      return response.result
    }
    assert.equal(Number(await rpc('eth_chainId')), chainId)
    assert.equal(await rpc('eth_blockNumber'), '0x0')
    await rpc('anvil_setCode', [token, code])
    await rpc('anvil_setCode', [faucet, faucetCode])
    // Match the token's packed decimals and owner fields without running the constructor.
    await rpc('anvil_setStorageAt', [
      token,
      toBeHex(5, 32),
      toBeHex((BigInt(faucet) << 8n) | 6n, 32),
    ])
    assert.equal(
      BigInt(
        await rpc('eth_call', [{ to: token, data: '0x313ce567' }, 'latest']),
      ),
      6n,
    )
    const balance = async (owner) =>
      BigInt(
        await rpc('eth_call', [
          { to: token, data: abi.encodeFunctionData('balanceOf', [owner]) },
          'latest',
        ]),
      )
    const gas = async (owner) =>
      BigInt(await rpc('eth_getBalance', [owner, 'latest']))
    const fund = async (owner) => {
      await rpc('anvil_setBalance', [owner, '0xde0b6b3a7640000'])
      // Seed only the fresh, isolated ERC-20 balance mapping on this node.
      const key = keccak256(
        AbiCoder.defaultAbiCoder().encode(['address', 'uint256'], [owner, 0]),
      )
      await rpc('anvil_setStorageAt', [token, key, toBeHex(100000000n, 32)])
      assert.equal(await balance(owner), 100000000n)
    }
    const hashes = []
    const route = async ({ method, params }) => {
      // The web bundle expects the public genesis. Only the test transport translates it.
      if (method === 'eth_getBlockByNumber' && params[0] === '0x0')
        return { hash: sepolia }
      assert.ok(evmMethods.has(method))
      const result = await rpc(method, params)
      if (method === 'eth_sendRawTransaction') hashes.push(result)
      return result
    }
    await run({ route, hashes, balance, gas, fund, rpc })
  } finally {
    clearTimeout(timer)
    child.kill()
    await done
  }
}

const encode = (addr, from, to) =>
  address.fromOutputScript(address.toOutputScript(addr, from), to)
const reg = (addr) => encode(addr, networks.testnet, networks.regtest)
const tb = (addr) => encode(addr, networks.regtest, networks.testnet)
const sat = (n) => Math.round(n * 1e8)
export async function coreAdapter(rpc, owner) {
  const [funding] = await rpc('generatetoaddress', 1, reg(owner))
  const source = (await rpc('getblock', funding, 2)).tx[0]
  const sink = address.toBech32(new Uint8Array(20).fill(7), 0, 'bcrt')
  await rpc('generatetoaddress', 100, sink)
  const coins = async (addr) =>
    (
      await rpc('scantxoutset', 'start', ['addr(' + reg(addr) + ')'])
    ).unspents.map((x) => ({
      txid: x.txid,
      vout: x.vout,
      value: sat(x.amount),
      status: { confirmed: true, block_height: x.height },
    }))
  const balance = async (addr) =>
    (await coins(addr)).reduce((n, c) => n + c.value, 0)
  const hashes = []
  let mined
  const mine = async () => {
    assert.equal(hashes.length, 1)
    assert.deepEqual(await rpc('getrawmempool'), hashes)
    ;[mined] = await rpc('generatetoaddress', 1, sink)
    assert.ok((await rpc('getblock', mined, 1)).tx.includes(hashes[0]))
  }
  const route = async (path, raw) => {
    if (path === '/block-height/0') return signet
    if (path === '/v1/fees/recommended') return { halfHourFee: 2 }
    if (path.startsWith('/address/') && path.endsWith('/utxo'))
      return coins(path.split('/')[2])
    if (path === '/tx' && raw) {
      const [policy] = await rpc('testmempoolaccept', [raw])
      assert.ok(policy.allowed)
      const id = await rpc('sendrawtransaction', raw)
      assert.equal(policy.txid, id)
      hashes.push(id)
      return id
    }
    assert.ok(hashes.length === 1 && path === '/tx/' + hashes[0])
    const tx = await rpc(
      'getrawtransaction',
      hashes[0],
      true,
      ...(mined ? [mined] : []),
    )
    assert.equal(tx.vin.length, 1)
    assert.equal(tx.vin[0].txid, source.txid)
    const prev = source.vout[tx.vin[0].vout]
    return {
      txid: tx.txid,
      vin: [
        { prevout: { scriptpubkey_address: tb(prev.scriptPubKey.address) } },
      ],
      vout: tx.vout.map((o) => ({
        scriptpubkey_address: tb(o.scriptPubKey.address),
        value: sat(o.value),
      })),
      status: { confirmed: tx.confirmations >= 1 },
    }
  }
  return { hashes, balance, route, mine }
}
