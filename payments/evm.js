// Test-only adapter. WDK handles derivation, quotes, signing and payment status.
import WDK from '@tetherto/wdk'
import WalletManagerEvm from '@tetherto/wdk-wallet-evm'
import { chainId, instruments } from './local-chain.js'

const maximumFee = 1_000_000_000_000_000n

export function openLocalWallet (phrase, provider) {
  return new WDK(phrase).registerWallet('ethereum', WalletManagerEvm, {
    provider, chainId, transactionMaxFee: maximumFee, transferMaxFee: maximumFee
  })
}

// Both local token fixtures have six decimals. Only canonical decimal strings
// cross this boundary. Display formatting and input localisation belong in the app.
export function tokenUnits (text) {
  if (typeof text !== 'string' || !/^(?:0|[1-9][0-9]{0,11})(?:\.[0-9]{1,6})?$/.test(text)) {
    throw new Error('Invalid token amount')
  }
  const [whole, fraction = ''] = text.split('.')
  const value = BigInt(whole) * 1_000_000n + BigInt(fraction.padEnd(6, '0'))
  if (value === 0n) throw new Error('Amount must be positive')
  return value
}

export async function confirmedReceipt (account, hash) {
  const result = await account.waitForTransaction(hash, { target: 'confirmed', interval: 100, timeout: 5000 })
  if (!['confirmed', 'final'].includes(result.finality) || result.success !== true ||
      result.hash !== hash || !result.receipt) throw new Error('Payment not confirmed')
  return result
}

// Restrict the check to accounts created in the local test. There is no input
// for a pasted destination, private key, arbitrary network or token address.
export async function prepareLocalPayment (sender, receiver, asset, text) {
  if (!Object.hasOwn(instruments, asset)) throw new Error('Unsupported asset')
  const token = instruments[asset]
  const amount = tokenUnits(text)
  const recipient = await receiver.getAddress()
  if (recipient === await sender.getAddress()) throw new Error('Choose a different receiver')
  if (amount > await sender.getTokenBalance(token)) throw new Error('Insufficient token balance')
  // Only for the deterministic Anvil fixture. Pin the maximum cost between
  // review and signing. A live fee policy needs separate network-specific work.
  const request = Object.freeze({
    token, recipient, amount, gasLimit: 100_000n,
    maxFeePerGas: 3_000_000_000n, maxPriorityFeePerGas: 1_000_000_000n
  })
  const cap = request.gasLimit * request.maxFeePerGas
  if (cap > maximumFee || cap > await sender.getBalance()) throw new Error('Insufficient fee budget')
  const { fee } = await sender.quoteTransfer(request)
  if (fee <= 0n || fee > cap) throw new Error('Unexpected quote')

  // Submitting twice can debit twice. Never automatically retry a signed send.
  let used = false
  return Object.freeze({
    amount, fee, recipient,
    async confirm () {
      if (used) throw new Error('Review already used')
      used = true
      const next = await sender.quoteTransfer(request)
      if (next.fee > fee) throw new Error('Fee changed, review again')
      const result = await sender.transfer(request)
      return confirmedReceipt(receiver, result.hash)
    }
  })
}
