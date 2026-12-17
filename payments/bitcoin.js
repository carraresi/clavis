// Offline SDK check only. No inputs, saved wallets, network clients or payment UI.
import WDK from '@tetherto/wdk'
import { encodeBip21Request, parseBip21Request } from '@tetherto/wdk-utils'
import { createLocalRecovery } from './recovery.js'
import WalletManagerBtc from '@tetherto/wdk-wallet-btc'

const openingSats = 100_000
const feeLimit = 1_000n

// WDK's Bitcoin client interface accepts a supplied transport. An all-zero
// transaction id models a nonexistent funding output. No node is running and
// nothing here simulates mining, validates consensus or forwards a transaction.
function fixture () {
  let raw
  return {
    async connect () {},
    async getBalance (address) {
      return { confirmed: address === this.sender && !raw ? openingSats : 0 }
    },
    async listUnspent (address) {
      if (address !== this.sender || raw) return []
      return [{ tx_hash: '0'.repeat(64), tx_pos: 0, value: openingSats, height: 1 }]
    },
    async broadcast (hex) {
      if (raw) throw new Error('Duplicate local submission')
      raw = hex
    },
    async getHistory (address) {
      if (!raw || address !== this.recipient) return []
      return [{ tx_hash: this.id, height: 0 }]
    },
    async getTransaction (id) {
      if (!raw || !this.id || id !== this.id) throw new Error('Missing local transaction')
      return raw
    }
  }
}

function open (phrase, client) {
  return new WDK(phrase).registerWallet('bitcoin', WalletManagerBtc, {
    network: 'regtest', bip: 84, client, transactionMaxFee: feeLimit
  })
}

// The SDK supplies m/84'/1' for native SegWit on regtest. getAccount(0)
// appends 0'/0/0. Exercise recovery with a new WDK instance in this process.
// The test mnemonic is never printed or persisted. JS strings cannot be wiped.
export async function runBitcoinCheck (amount = 25_000n) {
  // Keep both the payment and change comfortably above dust for this fixture.
  if (typeof amount !== 'bigint' || amount < 1_000n || amount > 98_000n) {
    throw new Error('Invalid regtest amount')
  }
  const client = fixture()
  const backup = createLocalRecovery(phrase => open(phrase, client))
  const first = backup.original
  try {
    client.sender = await (await first.getAccount('bitcoin', 0)).getAddress()
  } finally {
    first.dispose()
  }

  const restored = backup.restore()
  const second = open(WDK.getRandomSeedPhrase(24), client)
  try {
    const sender = await restored.getAccountByPath('bitcoin', "0'/0/0")
    const receiver = await second.getAccount('bitcoin', 0)
    client.recipient = await receiver.getAddress()
    if (sender.path !== "m/84'/1'/0'/0/0" || await sender.getAddress() !== client.sender ||
        !client.sender.startsWith('bcrt1q') || !client.recipient.startsWith('bcrt1q') ||
        client.sender === client.recipient) throw new Error('Unexpected Bitcoin derivation')

    const btc = '0.' + String(amount).padStart(8, '0')
    const uri = encodeBip21Request({ address: client.recipient, amount: btc })
    const parsed = parseBip21Request(uri)
    if (!parsed.success || parsed.value.address !== client.recipient || parsed.value.amount !== btc) {
      throw new Error('Invalid regtest request')
    }
    const balance = await sender.getBalance()
    const request = Object.freeze({ to: client.recipient, value: amount, feeRate: 2n })
    const { fee } = await sender.quoteSendTransaction(request)
    if (fee <= 0n || fee > feeLimit || amount + fee > balance) throw new Error('Invalid local fee')

    // The WDK signs and hands the transaction to our in-memory fixture.
    // Skip polling because the fixture has no mempool or block production.
    const result = await sender.sendTransaction(request, 0)
    client.id = result.hash
    const { transaction, finality } = await receiver.getTransaction(result.hash)
    const incoming = await receiver.getTransfers({ direction: 'incoming' })
    const spent = transaction.outs.reduce((sum, output) => sum + BigInt(output.value), 0n)
    if (transaction.getId() !== result.hash || transaction.ins.length !== 1 ||
        transaction.ins[0].witness.length !== 2 || balance - spent !== result.fee ||
        result.fee !== fee || incoming.length !== 1 || incoming[0].value !== amount ||
        incoming[0].recipient !== client.recipient || finality !== 'pending') {
      throw new Error('Invalid local Bitcoin payment')
    }
    return Object.freeze({
      network: 'regtest', recovered: true, witnessPresent: true, requestedSats: Number(amount),
      hash: result.hash, fee, feeLimit, finality
    })
  } finally {
    restored.dispose()
    second.dispose()
  }
}
