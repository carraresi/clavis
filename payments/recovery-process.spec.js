import assert from 'node:assert/strict'
import { fork } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import test from 'node:test'

// This harness represents the owner. Keep the random secret in memory, outside
// the backup. Wait for each peer to exit before starting another. No secret is
// passed through argv, environment variables, files, logs or the test reporter.
function peer (request) {
  return new Promise((resolve, reject) => {
    const child = fork(new URL('./recovery-process.js', import.meta.url), [], {
      env: {}, execArgv: [], stdio: ['ignore', 'ignore', 'ignore', 'ipc'], timeout: 30000
    })
    const fail = () => reject(new Error('Isolated WDK check failed'))
    let result
    child.once('error', fail)
    child.once('message', message => { result = message })
    child.once('close', code => {
      if (code !== 0 || !result || result.status === 'failed') return fail()
      resolve(result)
    })
    child.send(request)
  })
}

function secret () {
  return randomBytes(32).toString('hex')
}

test('an empty process restores both WDK accounts and checks control without the original wallet or login', async () => {
  const key = secret()
  const { backup, receipt } = await peer({ action: 'create', secret: key })
  assert.deepEqual(Object.keys(backup).sort(), [
    'ciphertext', 'iv', 'salt', 'scryptN', 'scryptP', 'scryptR', 'tag', 'version'
  ])
  assert.ok(!JSON.stringify(backup).includes(key))
  const { results, receipt: restored } = await peer({
    action: 'restore', attempts: [{ secret: key, backup, receipt }]
  })
  assert.deepEqual(results, ['restored'])
  assert.ok(restored.bitcoin === receipt.bitcoin && restored.ethereum === receipt.ethereum)
})

test('reject altered backups, unrelated wallets and a mismatched EVM receipt without replacing an existing wallet', async () => {
  const key = secret()
  const { backup, receipt } = await peer({ action: 'create', secret: key })
  // Even the same correct secret can open a different wallet. Neither receipt
  // comes from the encrypted payload that is being checked.
  const other = await peer({ action: 'create', secret: key })
  const valid = { secret: key, backup, receipt }
  const changed = (backup.ciphertext.startsWith('0') ? '1' : '0') + backup.ciphertext.slice(1)
  const failed = await peer({
    action: 'restore',
    attempts: [
      { ...valid, secret: secret() },
      { ...valid, backup: { ...backup, ciphertext: changed } },
      { ...valid, backup: { ...backup, N: 2 } },
      { ...valid, backup: other.backup },
      { ...valid, receipt: { ...receipt, ethereum: other.receipt.ethereum } },
      { ...valid, receipt: null }
    ]
  })
  assert.deepEqual(failed.results, Array(6).fill('rejected'))
  assert.equal(failed.receipt, null)
  const next = await peer({
    action: 'restore',
    attempts: [
      { ...valid, backup: other.backup },
      valid,
      { secret: key, backup: other.backup, receipt: other.receipt }
    ]
  })
  assert.deepEqual(next.results, ['rejected', 'restored', 'occupied'])
  assert.ok(next.receipt.bitcoin === receipt.bitcoin && next.receipt.ethereum === receipt.ethereum)
})
