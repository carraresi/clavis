/**
 * Disposable, offline BIP84 regtest pilot only. WDK supplies all key generation
 * and authenticated encryption. The CV8R prefix identifies the format, not its
 * origin. Any party holding both parts can recover this disposable wallet.
 * The user must keep the original address reference independently.
 */
export type TestBackup = { copy: string, key: string, reference: string }
export type RecoveryIO = {
  read: () => Promise<string | null>
  wrap: (words: string) => Promise<{ encryptedEntropyBuffer: string, encryptionKey: string }>
  unwrap: (encrypted: string, key: string) => Promise<{ mnemonic: string }>
  address: () => Promise<string>
  sha256: (message: string) => Promise<string>
  temporary: (words: string) => Promise<void>
  discard: () => void
  empty: () => Promise<boolean>
  save: (words: string) => Promise<void>
}

// Unpadded base64url. WDK encrypts 16 or 32 entropy bytes plus 28 bytes of
// overhead. The AES key is 32 bytes. Require canonical final padding bits.
const copyPattern = /^CV8R-A-([A-Za-z0-9_-]{80}|[A-Za-z0-9_-]{58}[AEIMQUYcgkosw048])$/
const keyPattern = /^CV8R-B-([A-Za-z0-9_-]{42}[AEIMQUYcgkosw048])$/
const referencePattern = /^[a-f0-9]{16}$/

function requireValid (ok: unknown): asserts ok {
  if (!ok) throw new Error('Test wallet verification failed')
}

export function validBackup (input: unknown): input is TestBackup {
  if (!input || typeof input !== 'object') return false
  const { copy, key, reference } = input as Partial<TestBackup>
  return typeof copy === 'string' && copyPattern.test(copy) &&
    typeof key === 'string' && keyPattern.test(key) &&
    typeof reference === 'string' && referencePattern.test(reference)
}

function encode (base64: string) {
  return base64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=$/, '')
}

function decode (code: string) {
  const base = code.slice(7).replace(/-/g, '+').replace(/_/g, '/')
  return base.length === 80 ? base : base + '='
}

async function firstAddressReference (io: RecoveryIO, current: () => boolean) {
  requireValid(current())
  const address = await io.address()
  requireValid(current() && /^bcrt1q[023456789acdefghjklmnpqrstuvwxyz]{38}$/.test(address))
  const digest = await io.sha256('clavis-regtest-v1/' + address)
  requireValid(current() && /^[a-f0-9]{64}$/.test(digest))
  return digest.slice(0, 16)
}

export async function makeTestBackup (io: RecoveryIO, current: () => boolean): Promise<TestBackup> {
  const reference = await firstAddressReference(io, current)
  const words = await io.read()
  requireValid(current() && words)
  // Rewrap in the worklet to avoid ever exporting the installed device key.
  const envelope = await io.wrap(words)
  requireValid(current())
  const result = {
    copy: 'CV8R-A-' + encode(envelope.encryptedEntropyBuffer),
    key: 'CV8R-B-' + encode(envelope.encryptionKey),
    reference
  }
  requireValid(validBackup(result))
  const roundTrip = await io.unwrap(decode(result.copy), decode(result.key))
  requireValid(current() && words === roundTrip.mnemonic)
  return result
}

export async function restoreTestBackup (io: RecoveryIO, input: TestBackup, current: () => boolean) {
  const candidate = { ...input }
  requireValid(validBackup(candidate) && current() && await io.empty() && current())
  const { mnemonic } = await io.unwrap(decode(candidate.copy), decode(candidate.key))
  requireValid(current() && mnemonic)
  try {
    // A random, single-use temporary wallet ID prevents a previous candidate's
    // cached address from being reused. The wallet stays in memory at this step.
    await io.temporary(mnemonic)
    const reference = await firstAddressReference(io, current)
    requireValid(current() && reference === candidate.reference)
  } finally {
    io.discard()
  }
  // Never delete or replace a pre-existing wallet, including partial records.
  // WDK Core performs one final existence check in its own operation mutex.
  requireValid(current() && await io.empty() && current())
  await io.save(mnemonic)
  requireValid(current())
}
