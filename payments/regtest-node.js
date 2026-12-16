// Test-only daemon. No configured node, wallet, RPC credentials or remote endpoint.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { request } from 'node:http'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { basename, isAbsolute, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const host = '127.0.0.1'
const genesis = '0f9188f13cb7b2c71f2a335e3a4fc328bf5beb436012afca590b1a11466e2206'

async function localPort () {
  const server = createServer()
  server.listen(0, host)
  await once(server, 'listening')
  const port = server.address().port
  await new Promise(resolve => server.close(resolve))
  return port
}

// Use a direct loopback socket. Ignore proxy settings and never follow redirects.
function localRpc (port, cookie) {
  let sequence = 0
  return function rpc (method, ...params) {
    const id = ++sequence
    const error = new Error('Local regtest RPC failed for ' + method)
    return new Promise((resolve, reject) => {
      const req = request({
        host, port, method: 'POST', agent: false, auth: cookie,
        headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(5000)
      }, response => {
        let body = ''
        response.setEncoding('utf8')
        response.on('data', data => { body += data })
        response.on('error', () => reject(error))
        response.on('end', () => {
          try {
            const msg = JSON.parse(body)
            if (response.statusCode !== 200 || msg.error || msg.id !== id || !Object.hasOwn(msg, 'result')) throw error
            resolve(msg.result)
          } catch { reject(error) }
        })
      })
      req.on('error', () => reject(error))
      req.end(JSON.stringify({ jsonrpc: '2.0', id, method, params }))
    })
  }
}

async function ready (child, dir, port) {
  for (let step = 0; step < 150; step++) {
    if (child.exitCode !== null || child.signalCode !== null) throw new Error('Local bitcoind stopped during startup')
    try {
      const cookie = (await readFile(join(dir, 'regtest', '.cookie'), 'utf8')).trim()
      if (!cookie.startsWith('__cookie__:')) throw new Error('Waiting for disposable cookie')
      const rpc = localRpc(port, cookie)
      await rpc('getblockchaininfo')
      return rpc
    } catch {
      await delay(100)
    }
  }
  throw new Error('Timed out starting fresh regtest node')
}

export async function withRegtest (binary, check) {
  if (!isAbsolute(binary) || basename(binary) !== 'bitcoind') throw new Error('Expected absolute path to bitcoind')
  const port = await localPort()
  const dir = await mkdtemp(join(tmpdir(), 'clavis-regtest-'))
  try {
    const child = spawn(binary, [
      '-regtest', '-datadir=' + dir, '-disablewallet', '-server', '-listen=0', '-networkactive=0',
      '-noconnect', '-dnsseed=0', '-fixedseeds=0', '-rpcport=' + port, '-rpcbind=' + host,
      '-rpcallowip=' + host, '-printtoconsole=0'
    ], { env: { HOME: dir, LANG: 'C' }, stdio: 'ignore' })
    const closed = new Promise(resolve => child.once('close', resolve))
    const watchdog = setTimeout(() => child.kill('SIGKILL'), 45_000)
    try {
      await once(child, 'spawn')
      const rpc = await ready(child, dir, port)
      const chain = await rpc('getblockchaininfo')
      const net = await rpc('getnetworkinfo')
      if (chain.chain !== 'regtest' || chain.blocks !== 0 || chain.bestblockhash !== genesis ||
          net.networkactive !== false || net.connections !== 0) {
        throw new Error('Expected a fresh isolated regtest node')
      }
      return await check(rpc)
    } finally {
      child.kill('SIGTERM')
      await closed
      clearTimeout(watchdog)
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
