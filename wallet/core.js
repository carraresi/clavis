import WDK from '@tetherto/wdk'
import BTC, { WalletAccountReadOnlyBtc } from '@tetherto/wdk-wallet-btc'
import EVM from '@tetherto/wdk-wallet-evm'

export const fresh = () => WDK.getRandomSeedPhrase(24)
export async function derive(phrase) {
  const client = {
    async connect() {
      throw new Error('Offline only')
    },
  }
  const sdk = new WDK(phrase)
  try {
    sdk
      .registerWallet('bitcoin', BTC, { network: 'regtest', bip: 84, client })
      .registerWallet('ethereum', EVM, { chainId: 31337 })
    const btc = await sdk.getAccount('bitcoin', 0)
    const evm = await sdk.getAccount('ethereum', 0)
    const addresses = [await btc.getAddress(), await evm.getAddress()]
    if (
      btc.path !== "m/84'/1'/0'/0/0" ||
      evm.path !== "m/44'/60'/0'/0/0" ||
      !/^bcrt1q[a-z0-9]{38}$/.test(addresses[0]) ||
      !/^0x[0-9a-fA-F]{40}$/.test(addresses[1])
    )
      throw Error('Unexpected account')
    return addresses
  } finally {
    sdk.dispose()
  }
}

// Mirrors payments/bitcoin.js without any signing or broadcast capability.
export async function quoteBitcoin(from, to, value) {
  if (
    typeof value !== 'bigint' ||
    value < 1000n ||
    value > 98000n ||
    from === to
  )
    throw Error('Invalid amount or recipient')
  const client = {
    async connect() {},
    async listUnspent(address) {
      return address === from
        ? [{ tx_hash: '0'.repeat(64), tx_pos: 0, value: 100000, height: 1 }]
        : []
    },
  }
  const view = new WalletAccountReadOnlyBtc(from, {
    network: 'regtest',
    client,
  })
  const { fee } = await view.quoteSendTransaction({ to, value, feeRate: 2n })
  if (fee <= 0n || fee > 1000n || value + fee > 100000n)
    throw Error('Invalid fee')
  return fee
}
