/** The JS gate owns access to one device's offline regtest wallet only. */
export type WalletStatus = 'loading' | 'new' | 'locked' | 'authenticating' | 'ready' | 'error'
export type WalletError = 'cancelled' | 'failed' | 'unavailable' | null
export type WalletSnapshot = { status: WalletStatus; error: WalletError }

export interface LocalWallet extends WalletSnapshot {
  open: () => Promise<void>
  lock: () => void
}

interface Operations {
  authenticate: () => Promise<WalletError>
  exists: () => Promise<boolean>
  create: () => Promise<void>
  unlock: () => Promise<void>
  lock: () => Promise<void>
  foreground: () => boolean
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
  let status: WalletStatus = 'loading'

  function show (next: WalletStatus, error: WalletError = null) {
    status = next
    if (alive) update({ status, error })
  }

  function reset (reason: WalletError = null) {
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
      if (alive && turn === epoch) show(exists ? 'locked' : 'new', reason)
    }).catch(() => {
      if (alive && turn === epoch) show('error', 'failed')
    })
  }

  async function open () {
    if (!alive || !ops.foreground()) return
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
        if (creating) await ops.create()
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

  const initial = reset()
  return {
    initial,
    open,
    resume: () => { if (alive && deferred) return reset() },
    lock: () => { if (alive) return reset() },
    close: () => {
      alive = false
      ++epoch
      return serial(ops.lock).catch(() => {})
    }
  }
}
