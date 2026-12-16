// Node-only bridge for the two disposable, six-decimal Anvil assets.
// It accepts no endpoint, address, login, recovery secret or untrusted key.
import WDK from '@tetherto/wdk'
import { confirmedReceipt, localReceiveRequest, openLocalWallet, prepareLocalPayment } from './evm.js'
import { chainId, instruments, withLocalChain } from './local-chain.js'
import { createLocalRecovery } from './recovery.js'

export async function runFixturePayment (asset, units) {
  if (typeof asset !== 'string' || !Object.hasOwn(instruments, asset)) throw new Error('Unsupported asset')
  if (typeof units !== 'bigint' || units < 1n || units > 100_000_000n) throw new Error('Invalid fixture amount')
  const text = String(units / 1_000_000n) + '.' + String(units % 1_000_000n).padStart(6, '0')
  const token = instruments[asset]
  let result
  await withLocalChain(async ({ provider, grantLocalGas, fundData }) => {
    const backup = createLocalRecovery(phrase => openLocalWallet(phrase, provider))
    let originalAddress
    try {
      const original = await backup.original.getAccount('ethereum', 0)
      originalAddress = await original.getAddress()
      await grantLocalGas(originalAddress)
      const deposit = await original.sendTransaction({ to: token, value: 0n, data: fundData })
      await confirmedReceipt(original, deposit.hash)
    } finally {
      backup.original.dispose()
    }

    const restored = backup.restore()
    let other
    try {
      const sender = await restored.getAccount('ethereum', 0)
      if (originalAddress !== await sender.getAddress()) throw new Error('Recovery mismatch')
      other = openLocalWallet(WDK.getRandomSeedPhrase(24), provider)
      const receiver = await other.getAccount('ethereum', 0)
      const senderBefore = await sender.getTokenBalance(token)
      const receiverBefore = await receiver.getTokenBalance(token)
      const request = await localReceiveRequest(receiver, asset, text)
      const review = await prepareLocalPayment(sender, receiver, asset, text, request.uri)
      let payment = await review.confirm()
      if (payment.status === 'pending') payment = await review.reconcile()
      if (payment.status !== 'confirmed') throw new Error('Local transfer not confirmed')
      const senderAfter = await sender.getTokenBalance(token)
      const receiverAfter = await receiver.getTokenBalance(token)
      if (senderBefore !== 100_000_000n || receiverBefore !== 0n ||
          senderBefore - senderAfter !== units || receiverAfter - receiverBefore !== units ||
          payment.fee > review.fee || review.amount !== units) throw new Error('Local transfer mismatch')
      result = Object.freeze({
        asset, chainId, amount: units, feeLimit: review.fee, fee: payment.fee,
        hash: payment.hash, status: payment.status, senderBefore, senderAfter, receiverBefore, receiverAfter
      })
    } finally {
      other?.dispose()
      restored.dispose()
    }
  })
  return result
}
