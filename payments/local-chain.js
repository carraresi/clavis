// Test infrastructure only. No configured RPC endpoint, account or remote fork.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { createInterface } from 'node:readline'
import solc from 'solc'

const require = createRequire(import.meta.url)
export const chainId = 31337
const runningProviders = new WeakSet()

// Two disposable Anvil instances can share a chain ID. Only a live provider
// created below can participate in a local review.
export function isLocalProvider (provider) {
  return runningProviders.has(provider)
}

// Assign runtime code at two reserved local addresses. These contracts model
// six-decimal transfers only. Neither contract is an asset issued by Tether.
export const instruments = Object.freeze({
  testDollar: '0x0000000000000000000000000000000000001001',
  testGold: '0x0000000000000000000000000000000000001002'
})

function compileFixture () {
  const input = {
    language: 'Solidity',
    sources: {
      'Local.sol': { content: `
// SPDX-License-Identifier: MIT
pragma solidity 0.8.35;
import "@openzeppelin/contracts/token/ERC20/ERC20.sol";
contract Local is ERC20 {
    constructor() ERC20("Local fixture", "TEST") {}
    function decimals() public pure override returns (uint8) { return 6; }
    function fund() external { _mint(msg.sender, 100 * 10 ** 6); }
}` }
    },
    settings: {
      evmVersion: 'shanghai',
      outputSelection: { '*': { '*': ['evm.deployedBytecode.object', 'evm.methodIdentifiers'] } }
    }
  }
  const output = JSON.parse(solc.compile(JSON.stringify(input), {
    import (file) {
      if (!file.startsWith('@openzeppelin/contracts/') || file.includes('..')) return { error: 'Unexpected import' }
      return { contents: readFileSync(require.resolve(file), 'utf8') }
    }
  }))
  const evm = output.contracts?.['Local.sol']?.Local.evm
  if (!evm?.deployedBytecode.object) throw new Error('Local token compilation failed')
  return {
    code: '0x' + evm.deployedBytecode.object,
    fund: '0x' + evm.methodIdentifiers['fund()'],
    decimals: '0x' + evm.methodIdentifiers['decimals()']
  }
}

async function endpoint (node) {
  const stream = createInterface({ input: node.stdout })
  try {
    for await (const line of stream) {
      const match = /^Listening on 127\.0\.0\.1:(\d+)$/.exec(line)
      if (match) return 'http://127.0.0.1:' + match[1]
    }
    throw new Error('Local node exited before it was ready')
  } finally {
    stream.close()
    node.stdout.resume()
  }
}

export async function withLocalChain (check) {
  const token = compileFixture()
  const arch = process.arch === 'x64' ? 'amd64' : process.arch
  const binary = process.platform === 'win32' ? 'anvil.exe' : 'anvil'
  const path = require.resolve(`@foundry-rs/anvil-${process.platform}-${arch}/bin/${binary}`)
  const node = spawn(path, [
    '--host', '127.0.0.1', '--port', '0', '--chain-id', String(chainId), '--accounts', '0',
    '--no-cors', '--hardfork', 'shanghai'
  ], { stdio: ['ignore', 'pipe', 'ignore'], env: { NO_COLOR: '1' } })
  let running = true
  const closed = once(node, 'close').finally(() => { running = false })
  const timer = setTimeout(() => node.kill(), 30_000)
  try {
    const url = await endpoint(node)
    let id = 0
    const rpc = async (method, params = []) => {
      if (!running) throw new Error('Local node is closed')
      const response = await fetch(url, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(4000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params })
      })
      const envelope = await response.json()
      if (!response.ok || envelope.error || !Object.hasOwn(envelope, 'result')) {
        throw new Error('Local request failed: ' + method)
      }
      return envelope.result
    }
    const checkNetwork = async () => {
      if (BigInt(await rpc('eth_chainId')) !== BigInt(chainId)) throw new Error('Unexpected network')
    }
    await checkNetwork()
    for (const address of Object.values(instruments)) {
      await rpc('anvil_setCode', [address, token.code])
      if (await rpc('eth_getCode', [address, 'latest']) !== token.code ||
          BigInt(await rpc('eth_call', [{ to: address, data: token.decimals }, 'latest'])) !== 6n) {
        throw new Error('Unexpected local contract')
      }
    }
    const provider = Object.freeze({
      async request ({ method, params }) {
        if (!method.startsWith('eth_')) throw new Error('Only ETH JSON-RPC is available to WDK')
        if (method === 'eth_sendRawTransaction') await checkNetwork()
        return rpc(method, params)
      }
    })
    runningProviders.add(provider)
    try {
      await check({
        provider,
        grantLocalGas: address => rpc('anvil_setBalance', [address, '0xde0b6b3a7640000']),
        fundData: token.fund
      })
    } finally {
      runningProviders.delete(provider)
    }
  } finally {
    clearTimeout(timer)
    if (running) node.kill()
    await closed
  }
}
