const version = 'clavis-web-test-v1'
const encoder = new TextEncoder()
const bytes = (size) => crypto.getRandomValues(new Uint8Array(size))
const encode = (data) => btoa(String.fromCharCode(...new Uint8Array(data)))
const decode = (value) =>
  Uint8Array.from(atob(value), (char) => char.charCodeAt(0))
const keyFor = (raw) =>
  crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
const params = (iv, addresses) => ({
  name: 'AES-GCM',
  iv,
  additionalData: encoder.encode(JSON.stringify([version, ...addresses])),
})

export async function seal(phrase, addresses) {
  const raw = bytes(32)
  const iv = bytes(12)
  const plain = encoder.encode(phrase)
  try {
    const encrypted = await crypto.subtle.encrypt(
      params(iv, addresses),
      await keyFor(raw),
      plain,
    )
    return [
      JSON.stringify({ version, iv: encode(iv), encrypted: encode(encrypted) }),
      JSON.stringify({ version, addresses, key: encode(raw) }),
    ]
  } finally {
    plain.fill(0)
    raw.fill(0)
  }
}

export async function recover(file, companion, derive) {
  if (file.length > 2048 || companion.length > 2048) throw Error('Invalid size')
  const a = JSON.parse(file)
  const b = JSON.parse(companion)
  if (
    a.version !== version ||
    b.version !== version ||
    !Array.isArray(b.addresses) ||
    b.addresses.length !== 2 ||
    decode(a.iv).length !== 12 ||
    decode(b.key).length !== 32
  )
    throw Error('Invalid files')
  const raw = decode(b.key)
  let plain
  try {
    plain = new Uint8Array(
      await crypto.subtle.decrypt(
        params(decode(a.iv), b.addresses),
        await keyFor(raw),
        decode(a.encrypted),
      ),
    )
    const phrase = new TextDecoder('utf-8', { fatal: true }).decode(plain)
    const addresses = await derive(phrase)
    if (!addresses.every((value, i) => value === b.addresses[i]))
      throw Error('Address mismatch')
    return { phrase, addresses }
  } finally {
    raw.fill(0)
    plain?.fill(0)
  }
}
