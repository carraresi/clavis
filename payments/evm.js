// Test-only adapter. WDK handles derivation, quotes, signing and payment status.
import WDK from '@tetherto/wdk'
import WalletManagerEvm from '@tetherto/wdk-wallet-evm'
import { parseEip681Request, validateEVMAddress } from '@tetherto/wdk-utils'
import { reviewTransfer } from './transfer.js'
import { chainId, instruments, isLocalProvider } from './local-chain.js'

const maximumFee = 1_000_000_000_000_000n

const providers = new WeakMap()

export function openLocalWallet (phrase, provider) {
  if (!isLocalProvider(provider)) throw new Error('Local provider required')
  return new WDK(phrase).registerWallet('ethereum', WalletManagerEvm, {
    provider, chainId, transactionMaxFee: maximumFee, transferMaxFee: maximumFee
  }).registerMiddleware('ethereum', account => { providers.set(account, provider) })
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

async function checkNetwork (provider) {
  if (!isLocalProvider(provider) ||
      BigInt(await provider.request({ method: 'eth_chainId' })) !== BigInt(chainId)) {
    throw new Error('Unexpected network')
  }
}

// In-memory payment requests for two disposable test wallets only. The URI
// never supplies the recipient, contract or network used to sign a payment.
export async function localReceiveRequest (receiver, asset, text) {
  if (typeof asset !== 'string' || !Object.hasOwn(instruments, asset)) throw new Error('Unsupported asset')
  const token = instruments[asset]
  const amount = tokenUnits(text)
  await checkNetwork(providers.get(receiver))
  const recipient = await receiver.getAddress()
  if (!validateEVMAddress(recipient).success || /^0x0{40}$/.test(recipient)) throw new Error('Invalid receiver')
  const uri = 'ethereum:' + token + '@' + chainId + '/transfer?address=' + recipient + '&uint256=' + amount
  return Object.freeze({ asset, chainId, token, amount, recipient, uri })
}

export async function prepareLocalPayment (sender, receiver, asset, text, uri) {
  const expected = await localReceiveRequest(receiver, asset, text)
  const provider = providers.get(sender)
  if (providers.get(receiver) !== provider) throw new Error('Unexpected network')
  const { token, amount, recipient } = expected
  const source = uri === undefined ? expected.uri : uri
  if (typeof source !== 'string' || source.length > 250) throw new Error('Invalid request')
  const parsed = parseEip681Request(source)
  if (!parsed.success || parsed.value.chainId !== chainId || parsed.value.tokenAddress !== token ||
      parsed.value.amountSmallest !== amount.toString() || parsed.value.recipient !== recipient ||
      source !== expected.uri) throw new Error('Request does not match this payment')

  const from = await sender.getAddress()
  if (recipient.toLowerCase() === from.toLowerCase()) throw new Error('Choose a different receiver')
  const request = Object.freeze({
    token, recipient, amount, gasLimit: 100_000n,
    maxFeePerGas: 3_000_000_000n, maxPriorityFeePerGas: 1_000_000_000n
  })
  const cap = request.gasLimit * request.maxFeePerGas
  async function quote () {
    await checkNetwork(provider)
    if (from !== await sender.getAddress() || recipient !== await receiver.getAddress()) throw new Error('Account changed')
    if (amount > await sender.getTokenBalance(token)) throw new Error('Insufficient token balance')
    if (cap > maximumFee || cap > await sender.getBalance()) throw new Error('Insufficient fee budget')
    const { fee } = await sender.quoteTransfer(request)
    if (fee !== cap) throw new Error('Unexpected quote')
    return fee
  }
  // Token units and the native fee ceiling are separate debits.
  const fee = await quote()
  const review = Object.freeze({ asset, chainId, from, recipient, token, amount, fee, feeUnit: 'test ETH (wei)' })
  return reviewTransfer(provider, review, {
    recheck: quote,
    send: () => sender.transfer(request),
    read: async hash => {
      await checkNetwork(provider)
      return receiver.waitForTransaction(hash, { target: 'confirmed', interval: 100, timeout: 5000 })
    }
  })
}
