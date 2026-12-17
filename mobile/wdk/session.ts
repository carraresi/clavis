import { makeTestBackup, restoreTestBackup, validBackup, type RecoveryIO, type TestBackup } from './recovery.ts'

/** The JS gate owns access to one device's offline regtest wallet only. */
export type WalletStatus = 'loading' | 'new' | 'locked' | 'authenticating' | 'ready' | 'error'
export type WalletError = 'cancelled' | 'failed' | 'unavailable' | null
export type WalletSnapshot = { status: WalletStatus; error: WalletError; restored?: true }

export interface LocalWallet extends WalletSnapshot {
  open: () => Promise<void>
  lock: () => void
  backup: () => Promise<TestBackup | null>
  restoreFile: (decrypt: () => Promise<TestBackup>) => Promise<boolean>
  restore: (input: TestBackup) => Promise<boolean>
}

interface Operations {
  authenticate: () => Promise<WalletError>
  exists: () => Promise<boolean>
  create: (current: () => boolean) => Promise<void>
  unlock: () => Promise<void>
  lock: () => Promise<void>
  foreground: () => boolean
  recovery: RecoveryIO
}

// WDK Core has a shared worklet and a fail-fast mutex. Serialise lifecycle
// operations across account changes as well as within a single React mount.
let queue = Promise.resolve()
function serial (action: () => Promise<void>) {
  const operation = queue.then(action)
  queue = operation.catch(() => {})
  return operation
}

export function startSession (ops: Operations, update: (next: WalletSnapshot) => void) {
  let alive = true
  let epoch = 0
  let deferred = false
  let busy = false
  let status: WalletStatus = 'loading'

  function show (next: WalletStatus, error: WalletError = null, restored = false) {
    status = next
    if (alive) update(restored && next === 'locked' ? { status, error, restored: true } : { status, error })
  }

  function reset (reason: WalletError = null, afterRestore = false) {
    const turn = ++epoch
    deferred = false
    show('loading')
    return serial(async () => {
      await ops.lock()
      if (!alive || turn !== epoch) return
      // Avoid reading the Keychain while iOS protected data may be unavailable.
      if (!ops.foreground()) {
        deferred = true
        return
      }
      const exists = await ops.exists()
      if (alive && turn === epoch) show(exists ? 'locked' : 'new', reason, afterRestore)
    }).catch(() => {
      if (alive && turn === epoch) show('error', 'failed')
    })
  }

  async function open () {
    if (busy || !alive || !ops.foreground()) return
    if (status === 'error') return reset()
    if (status !== 'new' && status !== 'locked') return
    const creating = status === 'new'
    const turn = ++epoch
    const current = () => alive && turn === epoch
    show('authenticating')
    try {
      // Keep native prompts out of the SDK queue. A lock request must not
      // wait for a user to dismiss a biometric prompt on a previous account.
      const error = await ops.authenticate()
      if (!current()) return
      if (error || !ops.foreground()) {
        show(creating ? 'new' : 'locked', error ?? 'cancelled')
        return
      }
      await serial(async () => {
        if (!current()) return
        const exists = await ops.exists()
        if (!current()) return
        if (!ops.foreground() || exists === creating) {
          show(exists ? 'locked' : 'new', 'cancelled')
          return
        }
        if (creating) await ops.create(current)
        else await ops.unlock()
        // A background event during creation/unlock already queued a lock.
        if (!current()) return
        if (!ops.foreground()) {
          void reset()
          return
        }
        show('ready')
      })
    } catch {
      if (current()) await reset('failed')
    }
  }

  async function confirmRestoredWallet () {
    const locking = reset(null, true)
    const turn = epoch
    await locking
    return alive && turn === epoch && status === 'locked'
  }

  async function recover<T> (expected: 'ready' | 'new', task: (io: RecoveryIO, current: () => boolean) => Promise<T>) {
    if (!alive || busy || status !== expected || !ops.foreground()) return null
    busy = true
    const turn = ++epoch
    const current = () => alive && turn === epoch && status === expected && ops.foreground()
    let result: T | null = null
    let saving = false
    try {
      if (await ops.authenticate() || !current()) return null
      await serial(async () => {
        if (!current() || await ops.exists() !== (expected === 'ready') || !current()) return
        result = await task({
          ...ops.recovery,
          async save (words) {
            saving = true
            await ops.recovery.save(words)
          }
        }, current)
      })
      if (!current()) return null
      // A restore cannot grant a session, even immediately after the OS check.
      if (saving && !await confirmRestoredWallet()) return null
      return result
    } catch {
      // A failed SDK call may have already committed the Keychain writes.
      // Recheck the slot under lock before offering creation or restore again.
      if (saving && alive && turn === epoch) await reset('failed')
      // The native UI handles a generic error. Never echo an SDK error to it.
      return null
    } finally {
      busy = false
    }
  }

  const initial = reset()
  return {
    initial,
    open,
    backup: () => recover('ready', makeTestBackup),
    // Decryption runs only after Android authentication and a fresh slot check.
    restoreFile: async (decrypt: () => Promise<TestBackup>) => {
      const ok = await recover('new', async (io, current) => {
        if (!current() || !await io.empty() || !current()) return false
        const record = await decrypt()
        if (!current()) return false
        await restoreTestBackup(io, record, current)
        return true
      })
      return ok === true
    },
    restore: async (input: TestBackup) => {
      const candidate = { ...input }
      if (!validBackup(candidate)) return false
      const ok = await recover('new', async (io, current) => {
        await restoreTestBackup(io, candidate, current)
        return true
      })
      return ok === true
    },
    resume: () => { if (alive && deferred) return reset() },
    lock: () => { if (alive) return reset() },
    close: () => {
      alive = false
      ++epoch
      return serial(ops.lock).catch(() => {})
    }
  }
}
