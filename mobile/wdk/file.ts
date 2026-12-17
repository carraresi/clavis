import { validBackup, type TestBackup } from './recovery.ts'

// Contains both recovery parts. Only the encrypted envelope may leave the app.
export function pack (backup: TestBackup) {
  if (!validBackup(backup)) throw new Error('Invalid lab backup')
  return [backup.reference, backup.copy, backup.key].join('|')
}

export function unpack (value: string) {
  if (typeof value !== 'string' || value.length > 192) throw new Error('Invalid lab file')
  const [reference, copy, key, extra] = value.split('|')
  const backup = { reference, copy, key }
  if (extra !== undefined || !validBackup(backup)) throw new Error('Invalid lab file')
  return backup
}

export function passwordOK (value: string) {
  const text = value.normalize('NFC')
  return text.length <= 128 && text === text.trim() && Array.from(text).length >= 15 &&
    new Set(text).size >= 6 && !/^\d+$/.test(text) && !/[\x00-\x1f\x7f]/.test(text)
}
