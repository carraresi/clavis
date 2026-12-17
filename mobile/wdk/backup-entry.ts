import { validBackup, type TestBackup } from './recovery.ts'

// A short-lived, local transport for *disposable* regtest wallets. A random
// pairing identifier prevents mixing two exports of the same wallet. Neither
// this identifier nor the address reference authenticates the other phone.
const prefix = 'CLAVIS-REGTEST-1'
const tag = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
export type First = { pairing: string, reference: string, copy: string }

export function sheet (backup: TestBackup, pairing: string, side: 'A' | 'B') {
  if (!validBackup(backup) || !tag.test(pairing)) throw new Error('Invalid test backup')
  return [prefix, pairing, backup.reference, side === 'A' ? backup.copy : backup.key].join('|')
}

function fields (text: unknown) {
  if (typeof text !== 'string' || text.length > 160 || /[^A-Za-z0-9_|-]/.test(text)) return
  const [label, pairing, reference, code, extra] = text.split('|')
  if (label !== prefix || !tag.test(pairing) || !/^[a-f0-9]{16}$/.test(reference) ||
    !code || extra !== undefined) return
  return { pairing, reference, code }
}

export function scanFirst (text: unknown): First | undefined {
  const result = fields(text)
  if (!result) return
  const { pairing, reference, code: copy } = result
  // Validate A with the exact same canonical lengths and padding bits as WDK.
  if (!validBackup({ reference, copy, key: 'CV8R-B-' + 'A'.repeat(43) })) return
  return { pairing, reference, copy }
}

export function scanSecond (first: First, text: unknown) {
  const result = fields(text)
  if (!result || result.pairing !== first.pairing || result.reference !== first.reference) return
  const backup: TestBackup = { copy: first.copy, reference: first.reference, key: result.code }
  return validBackup(backup) ? backup : undefined
}

export function grouped (text: string, size = 4) {
  const parts: string[] = []
  for (let index = 0; index < text.length; index += size) parts.push(text.slice(index, index + size))
  return parts.join(' ')
}

// Ignore only the literal spaces used on paper. Reject partial, malformed
// and overlong values instead of silently accepting a truncated prefix.
export function manual (field: keyof TestBackup, text: string): string | undefined {
  const max = { reference: 16, key: 43, copy: 80 }[field]
  if (text.length > 2 * max || /[^a-zA-Z0-9_ -]/.test(text)) return
  const compact = text.replaceAll(' ', '')
  if (compact.length > max) return
  if (field === 'reference') return /^[a-f0-9]*$/i.test(compact) ? compact.toLowerCase() : undefined
  return (field === 'copy' ? 'CV8R-A-' : 'CV8R-B-') + compact
}
