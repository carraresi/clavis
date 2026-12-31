import { keccak256, toUtf8Bytes } from 'ethers'
import {
  destination,
  faucet,
  explorer,
  units,
  authorize,
  submit,
  status,
} from './testnets.js'
import { formatUnits } from 'ethers'

// Public transaction metadata only. Never store a signed payload or an unlock secret.
const key = (i, from) => 'clavis.test.' + keccak256(toUtf8Bytes(i + ':' + from))
export function history(i, from) {
  const rows = JSON.parse(localStorage.getItem(key(i, from)) ?? '[]')
  if (!Array.isArray(rows)) throw Error('storage')
  return rows.map((row) => {
    explorer(i, row.hash)
    if (
      !['unknown', 'pending', 'confirmed', 'failed'].includes(row.status) ||
      row.i !== i ||
      (row.claim !== undefined && typeof row.claim !== 'boolean') ||
      (row.claim &&
        (i !== 1 || row.to !== faucet || row.value !== '1000000')) ||
      row.from !== from ||
      destination(i, row.to, from) !== row.to ||
      typeof row.value !== 'string' ||
      units(i, i ? formatUnits(BigInt(row.value), 6) : row.value).toString() !==
        row.value
    )
      throw Error('storage')
    return row
  })
}
function save(i, from, rows) {
  localStorage.setItem(key(i, from), JSON.stringify(rows.slice(0, 25)))
}
function exclusive(i, from, run) {
  if (!navigator.locks) throw Error('storage')
  return navigator.locks.request(
    key(i, from),
    { ifAvailable: true },
    (lock) => {
      if (!lock) throw Error('pending')
      return run()
    },
  )
}
export const unresolved = (row) =>
  row.status === 'unknown' || row.status === 'pending'

export async function sendOnce(review, unlock, active) {
  const { i, from, to, value } = review
  return exclusive(i, from, async () => {
    const rows = history(i, from)
    if (rows.some(unresolved)) throw Error('pending')
    const signed = await authorize(review, await unlock(), active)
    if (!active()) throw Error('changed')
    const row = {
      i,
      from,
      to,
      value: String(value),
      hash: signed.hash,
      claim: review.claim,
      status: 'unknown',
    }
    rows.unshift(row)
    save(i, from, rows)
    try {
      await submit(i, signed)
      row.status = 'pending'
      save(i, from, rows)
    } catch {
      row.status = 'unknown'
    }
    return row
  })
}
export async function reconcile(i, from) {
  return exclusive(i, from, async () => {
    const rows = history(i, from)
    const row = rows.find(unresolved)
    if (!row) return
    row.status = await status(row)
    save(i, from, rows)
  })
}
