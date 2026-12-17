// One sender can have one unresolved transfer on this disposable chain.
// This in-memory state ends with Anvil. A mobile wallet would need durable
// reconciliation across process restarts before it could safely sign.
const sessions = new WeakMap()
const transactionId = /^0x[0-9a-fA-F]{64}$/
const transferTopic = '0xddf252ad1be2c89b69c2b068fc378daa952ba7f163c4a11628f55a4df523b3ef'
const addressTopic = address => '0x' + address.slice(2).toLowerCase().padStart(64, '0')

// Only the two six-decimal, single-event ERC-20 fixtures are supported.
// A successful transaction can still be for the wrong payment.
function checkedOutcome (result, hash, review) {
  if (result?.hash !== hash || !['confirmed', 'final'].includes(result.finality)) return
  const receipt = result.receipt
  if (receipt?.hash !== hash || receipt.from !== review.from || receipt.to !== review.token ||
      typeof result.fee !== 'bigint' || result.fee !== receipt.fee || result.fee <= 0n ||
      result.fee > review.fee) return
  if (result.success === false && receipt.status === 0) return 'failed'
  if (receipt.status !== 1 || result.success !== true || receipt.logs?.length !== 1) return
  const [event] = receipt.logs
  if (event.address !== review.token || event.transactionHash !== hash || event.removed ||
      event.topics?.length !== 3 || event.topics[0] !== transferTopic ||
      event.topics[1] !== addressTopic(review.from) ||
      event.topics[2] !== addressTopic(review.recipient) ||
      event.data !== '0x' + review.amount.toString(16).padStart(64, '0')) return
  return 'confirmed'
}

export function reviewTransfer (provider, review, { recheck, send, read }) {
  if (!sessions.has(provider)) sessions.set(provider, new Map())
  const senders = sessions.get(provider)
  const key = review.from.toLowerCase()
  if (!senders.has(key)) senders.set(key, { version: 0, busy: false })
  const owner = senders.get(key)
  if (owner.busy) throw new Error('Previous payment unresolved')
  const version = owner.version

  let state = Object.freeze({ status: 'review' })
  function update (status, hash) {
    state = Object.freeze({ status, hash })
    return state
  }

  async function reconcile () {
    if (state.status !== 'pending') throw new Error('No pending payment to check')
    const { hash } = state
    update('checking', hash)
    let receipt, outcome
    try {
      receipt = await read(hash)
      outcome = checkedOutcome(receipt, hash, review)
    } catch {
      // A timeout cannot tell us whether the recipient has been paid.
    }
    if (!outcome) return update('pending', hash)
    owner.busy = false
    update(outcome, hash)
    return Object.freeze({ ...state, fee: receipt.fee, finality: receipt.finality })
  }

  return Object.freeze({
    ...review,
    get state () { return state },
    reconcile,
    async confirm () {
      if (state.status !== 'review' || version !== owner.version) throw new Error('Review already used or stale')
      owner.busy = true
      owner.version++
      update('checking')
      try {
        await recheck()
      } catch (error) {
        owner.busy = false
        update('cancelled')
        throw error
      }

      update('submitting')
      let hash
      try {
        const result = await send()
        hash = result.hash
      } catch {
        // A transport failure after signing may have lost the broadcast reply.
        // With no hash to check, keep the sender blocked for this fixture.
      }
      if (typeof hash !== 'string' || !transactionId.test(hash)) return update('unknown')
      update('pending', hash)
      return reconcile()
    }
  })
}
