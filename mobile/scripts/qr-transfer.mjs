// Round-trip in-memory QR images using a decoder independent of the encoder.
// The Android camera and the physical display still require a two-phone test.
import { randomUUID } from 'node:crypto'
import { createRequire } from 'node:module'
import qrcode from 'qrcode-generator'
import { scanFirst, scanSecond, sheet } from '../wdk/backup-entry.ts'

const decode = createRequire(import.meta.url)(process.env.CLAVIS_TEST_DECODER)

function read (payload, width, rotate) {
  const qr = qrcode(0, 'M')
  qr.addData(payload)
  qr.make()
  const count = qr.getModuleCount()
  const rgba = new Uint8ClampedArray(width * width * 4).fill(255)
  try {
    for (let y = 0; y < width; y++) {
      for (let x = 0; x < width; x++) {
        const row = Math.floor(y * (count + 8) / width) - 4
        const col = Math.floor(x * (count + 8) / width) - 4
        if (row < 0 || row >= count || col < 0 || col >= count || !qr.isDark(row, col)) continue
        const i = 4 * (rotate ? x * width + width - 1 - y : y * width + x)
        rgba.fill(0, i, i + 3)
      }
    }
    const data = decode(rgba, width, width, { inversionAttempts: 'dontInvert' })?.data
    if (data !== payload) throw new Error('Test image did not decode')
    return data
  } finally {
    rgba.fill(0)
  }
}

export function transport (backup) {
  const tag = randomUUID()
  const a = read(sheet(backup, tag, 'A'), 264, false)
  const b = read(sheet(backup, tag, 'B'), 528, true)
  const foreign = read(sheet(backup, randomUUID(), 'B'), 264, false)
  const first = scanFirst(a)
  if (!first || scanFirst(b) || scanSecond(first, foreign) || scanSecond(first, a)) {
    throw new Error('Invalid QR sequence accepted or first code rejected')
  }
  const result = scanSecond(first, b)
  if (!result || result.key !== backup.key || result.copy !== backup.copy ||
      result.reference !== backup.reference) throw new Error('Invalid test transfer')
  return result
}
