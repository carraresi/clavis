import jsQR from 'jsqr'

// Decode a still image locally. No navigation, upload or transaction authorization.
export async function readPhoto(file) {
  if (
    !file ||
    file.size > 12 * 1024 * 1024 ||
    !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)
  )
    throw Error('photo')
  const bitmap = await createImageBitmap(file)
  try {
    if (bitmap.width * bitmap.height > 50000000) throw Error('photo')
    const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.floor(bitmap.width * scale)
    canvas.height = Math.floor(bitmap.height * scale)
    const { width, height } = canvas
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    ctx.drawImage(bitmap, 0, 0, width, height)
    const result = jsQR(
      ctx.getImageData(0, 0, width, height).data,
      width,
      height,
      { inversionAttempts: 'dontInvert' },
    )
    if (!result?.data || result.data.length > 320) throw Error('photo')
    return result.data
  } finally {
    bitmap.close()
  }
}
