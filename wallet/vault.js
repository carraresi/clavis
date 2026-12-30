// One encrypted identity per origin. No server login or public-key registry.
const bytes = (n) => crypto.getRandomValues(new Uint8Array(n))
const encoder = new TextEncoder()
const version = 'clavis-prf-v1'
const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i])
const params = ({ iv, id }) => ({
  name: 'AES-GCM',
  iv,
  additionalData: encoder.encode(
    JSON.stringify([version, location.origin, ...id]),
  ),
})

async function requestKey({ id, salt }) {
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: bytes(32),
      userVerification: 'required',
      timeout: 60000,
      allowCredentials: [{ type: 'public-key', id }],
      extensions: { prf: { eval: { first: salt } } },
    },
  })
  if (!assertion || !same(id, new Uint8Array(assertion.rawId)))
    throw Error('Credential mismatch')
  const raw = new Uint8Array(
    assertion.getClientExtensionResults().prf?.results?.first,
  )
  try {
    if (raw.length !== 32) throw Error('PRF unavailable')
    return await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [
      'encrypt',
      'decrypt',
    ])
  } finally {
    raw.fill(0)
  }
}

function storage(value) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('clavis-test', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('vault')
    open.onerror = open.onblocked = () => reject(Error('Storage unavailable'))
    open.onsuccess = () => {
      const db = open.result
      try {
        const tx = db.transaction('vault', value ? 'readwrite' : 'readonly')
        const store = tx.objectStore('vault')
        const req = value ? store.add(value, 'wallet') : store.get('wallet')
        tx.oncomplete = () => resolve(req.result)
        tx.onabort = () => reject(Error('Wallet unavailable'))
      } catch (e) {
        reject(e)
      } finally {
        db.close()
      }
    }
  })
}
export const readVault = () => storage()

export async function enroll(phrase) {
  const user = bytes(32)
  const label =
    'Clavis test ' +
    Array.from(user.slice(0, 4), (b) => b.toString(16).padStart(2, '0')).join(
      '',
    )
  const credential = await navigator.credentials.create({
    publicKey: {
      rp: { name: 'Clavis Wallet · Developer Preview' },
      user: { id: user, name: label, displayName: label },
      challenge: bytes(32),
      timeout: 60000,
      attestation: 'none',
      pubKeyCredParams: [-7, -257].map((alg) => ({ type: 'public-key', alg })),
      authenticatorSelection: {
        residentKey: 'required',
        userVerification: 'required',
      },
      extensions: { prf: {} },
    },
  })
  if (!credential?.getClientExtensionResults().prf?.enabled)
    throw Error('PRF unavailable')
  const record = {
    version,
    id: new Uint8Array(credential.rawId),
    salt: bytes(32),
    iv: bytes(12),
  }
  const key = await requestKey(record)
  const clear = encoder.encode(phrase)
  try {
    record.cipher = await crypto.subtle.encrypt(params(record), key, clear)
    await storage(record)
    return record
  } finally {
    clear.fill(0)
  }
}

export async function unseal(record) {
  if (
    record.version !== version ||
    record.iv?.length !== 12 ||
    record.salt?.length !== 32 ||
    !record.id?.length ||
    record.id.length > 1023 ||
    !(record.cipher instanceof ArrayBuffer) ||
    record.cipher.byteLength > 512
  )
    throw Error('Invalid vault')
  const key = await requestKey(record)
  const clear = new Uint8Array(
    await crypto.subtle.decrypt(params(record), key, record.cipher),
  )
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(clear)
  } finally {
    clear.fill(0)
  }
}
