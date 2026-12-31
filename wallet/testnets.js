// No caller-supplied RPC, contract, chain ID, calldata, fee or signing endpoint.
import WDK from '@tetherto/wdk'
import BTC, { WalletAccountReadOnlyBtc } from '@tetherto/wdk-wallet-btc'
import EVM, { WalletAccountReadOnlyEvm } from '@tetherto/wdk-wallet-evm'
import { address, networks, Transaction as BitcoinTx } from 'bitcoinjs-lib'
import {
  getAddress,
  Interface,
  keccak256,
  Transaction,
  formatUnits,
  ZeroAddress,
} from 'ethers'

const bitcoin = 'https://mempool.space/signet/api'
const ethereum = 'https://ethereum-sepolia-rpc.publicnode.com'
export const token = '0xaA8E23Fb1079EA71e0a56F48a2aA51851D8433D0'
export const chainId = 11155111
export const faucet = '0xC959483DBa39aa9E78757139af0e9a2EDEb3f42D'
export const faucetHash =
  '0xdbd77aed04a5a463268b1d9e0c2ba31f6701709204c59b07adfdc8e16356db7a'
const faucetAbi = new Interface([
  'function mint(address,address,uint256) returns (uint256)',
])
const claimAmount = 1000000n
const claimData = (from) =>
  faucetAbi.encodeFunctionData('mint', [token, from, claimAmount])
export async function simulateClaim(from) {
  destination(1, from)
  await verifyChain(1)
  const [code, owner] = await Promise.all([
    rpc('eth_getCode', [faucet, 'latest']),
    rpc('eth_call', [{ to: token, data: '0x8da5cb5b' }, 'latest']),
  ])
  check(
    keccak256(code) === faucetHash && numeric(owner) === BigInt(faucet),
    'faucet',
  )
  const result = await rpc('eth_call', [
    { from, to: faucet, data: claimData(from) },
    'latest',
  ])
  check(numeric(result) === claimAmount, 'faucet')
}
const erc = new Interface([
  'function balanceOf(address) view returns(uint256)',
  'function transfer(address,uint256) returns(bool)',
  'event Transfer(address indexed from,address indexed to,uint256 value)',
])
const net = networks.testnet
const check = (ok, code = 'network') => {
  if (!ok) throw Error(code)
}
const numeric = (v) => {
  check(/^0x[0-9a-f]+$/i.test(v))
  return BigInt(v)
}
const validHash = (i, h) =>
  typeof h === 'string' && (i ? /^0x[a-f0-9]{64}$/ : /^[a-f0-9]{64}$/).test(h)
const script = (a) => address.toOutputScript(a, net)
const equal = (a, b) => a.length === b.length && a.every((v, i) => v === b[i])
export function destination(i, raw, from) {
  try {
    const text = raw.trim()
    if (i === 1) {
      check(/^0x[0-9a-fA-F]{40}$/.test(text))
      const to = getAddress(text)
      check(![ZeroAddress, from, token].includes(to))
      return to
    }
    check(
      i === 0 &&
        text !== from &&
        /^tb1q[a-z0-9]{38}$/.test(text) &&
        script(text).length === 22,
    )
    return text
  } catch {
    throw Error('recipient')
  }
}
export const paymentAddress = (refs, i) =>
  i
    ? refs[1]
    : address.fromOutputScript(
        address.toOutputScript(refs[0], networks.regtest),
        net,
      )
export function units(i, text) {
  const value = text.trim().replace(',', '.')
  check(
    (i ? /^(0|[1-9]\d{0,5})(\.\d{1,6})?$/ : /^[1-9]\d{0,7}$/).test(value),
    'amount',
  )
  const [w, d = ''] = value.split('.')
  const n = i ? BigInt(w + d.padEnd(6, '0')) : BigInt(w)
  check(i ? n > 0n && n <= 10000000000n : n >= 1000n && n <= 1000000n, 'amount')
  return n
}
export const display = (i, n) =>
  i ? formatUnits(n, 6) + ' test USDT' : n.toString() + ' sat'
export const feeText = (i, n) =>
  i ? formatUnits(n, 18) + ' ETH' : n.toString() + ' sat'
export function requestUri(i, to, n) {
  destination(i, to)
  if (i && !n) return 'ethereum:' + to + '@11155111'
  return i
    ? 'ethereum:' +
        token +
        '@11155111/transfer?address=' +
        to +
        (n ? '&uint256=' + n : '')
    : 'bitcoin:' + to + (n ? '?amount=' + formatUnits(n, 8) : '')
}
export function parseRequest(i, text, from) {
  const raw = text.trim()
  if (!raw.includes(':')) return { to: destination(i, raw, from) }
  if (i && /^ethereum:0x[0-9a-fA-F]{40}@11155111$/.test(raw))
    return { to: destination(i, raw.slice(9, 51), from) }
  const m = i
    ? raw.match(
        /^ethereum:(0x[\da-fA-F]{40})@11155111\/transfer\?address=(0x[\da-fA-F]{40})(?:&uint256=([1-9]\d{0,10}))?$/,
      )
    : raw.match(
        /^bitcoin:(tb1q[a-z0-9]{38})(?:\?amount=(0|[1-9]\d?)(?:\.(\d{1,8}))?)?$/,
      )
  check(m && (!i || m[1] === token), 'recipient')
  const to = destination(i, m[i ? 2 : 1], from)
  const n = i
    ? m[3]
    : m[2] !== undefined
      ? m[2] + (m[3] || '').padEnd(8, '0')
      : null
  if (!n) return { to }
  const value = BigInt(n)
  units(i, i ? formatUnits(value, 6) : String(value))
  return { to, value }
}

async function fetchText(url, opts = {}) {
  const r = await fetch(url, {
    ...opts,
    credentials: 'omit',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  })
  check(r.ok)
  const body = await r.text()
  check(body.length < 5000000)
  return body.trim()
}
const read = async (path) => JSON.parse(await fetchText(bitcoin + path))
async function rpc(method, params = []) {
  const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method, params })
  const res = JSON.parse(
    await fetchText(ethereum, {
      method: 'POST',
      body,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
  check(res.id === 1 && !res.error && Object.hasOwn(res, 'result'))
  return res.result
}
export async function verifyChain(i) {
  if (i === 0) {
    check(
      (await fetchText(bitcoin + '/block-height/0')) ===
        '00000008819873e925422c1ff0f99f7cc9bbb232af63a077a480a3633bee1ef6',
    )
    return
  }
  check(i === 1)
  const [chain, genesis, code, decimals] = await Promise.all([
    rpc('eth_chainId'),
    rpc('eth_getBlockByNumber', ['0x0', false]),
    rpc('eth_getCode', [token, 'latest']),
    rpc('eth_call', [{ to: token, data: '0x313ce567' }, 'latest']),
  ])
  check(
    numeric(chain) === BigInt(chainId) &&
      genesis.hash ===
        '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9' &&
      keccak256(code) ===
        '0xada27a4287f9171a4d23a4d5977c9a583d718906f6aa2d6d7f24739c397306f2' &&
      numeric(decimals) === 6n,
  )
}
export async function balances(i, from) {
  destination(i, from)
  await verifyChain(i)
  if (i) {
    const [balance, gas] = await Promise.all([
      rpc('eth_call', [
        { to: token, data: erc.encodeFunctionData('balanceOf', [from]) },
        'latest',
      ]),
      rpc('eth_getBalance', [from, 'latest']),
    ])
    return { amount: numeric(balance), gas: numeric(gas) }
  }
  const rows = await read('/address/' + from + '/utxo')
  const seen = new Set()
  const coins = rows
    .filter((x) => x.status.confirmed === true)
    .map((x) => {
      const key = x.txid + ':' + x.vout
      check(
        validHash(0, x.txid) &&
          Number.isSafeInteger(x.vout) &&
          x.vout >= 0 &&
          Number.isSafeInteger(x.value) &&
          x.value > 0 &&
          !seen.has(key),
      )
      seen.add(key)
      return {
        tx_hash: x.txid,
        tx_pos: x.vout,
        value: x.value,
        height: x.status.block_height,
      }
    })
  return { amount: coins.reduce((s, c) => s + BigInt(c.value), 0n), coins }
}
const btcClient = (coins) => ({
  async connect() {},
  async listUnspent() {
    return coins
  },
})
const btcConfig = (coins) => ({
  network: 'testnet',
  bip: 84,
  client: btcClient(coins),
})
const transferData = (to, n) => erc.encodeFunctionData('transfer', [to, n])
export function receiptStatus(r, { hash, from, to, value, claim = false }) {
  if (!r) return 'pending'
  check(
    r.transactionHash === hash &&
      getAddress(r.from) === from &&
      getAddress(r.to) === (claim ? faucet : token),
  )
  if (r.status === '0x0') return 'failed'
  check(
    r.status === '0x1' &&
      r.logs.length === 1 &&
      r.logs.every((log) => {
        if (
          log.removed ||
          log.transactionHash !== hash ||
          getAddress(log.address) !== token
        )
          return false
        const event = erc.parseLog(log)
        return (
          event?.name === 'Transfer' &&
          event.args[0] === (claim ? ZeroAddress : from) &&
          event.args[1] === (claim ? from : to) &&
          event.args[2] === BigInt(value)
        )
      }),
  )
  return 'confirmed'
}
export const prepareClaim = (from, prior) =>
  quote(1, from, faucet, claimAmount, prior, true)
export const prepare = (i, from, to, value, prior) =>
  quote(i, from, to, value, prior, false)
export function paddedGas(estimate) {
  check(estimate >= 21000n && estimate <= 150000n, 'fee')
  const padded = (estimate * 12n) / 10n
  return padded > 150000n ? 150000n : padded
}
async function quote(i, from, to, value, prior, claim) {
  check(destination(i, to, from) === to, 'recipient')
  check(units(i, i ? formatUnits(value, 6) : String(value)) === value, 'amount')
  const funds = await balances(i, from)
  if (!claim) check(funds.amount >= value, 'funds')
  let details
  if (!i) {
    const rate = BigInt((await read('/v1/fees/recommended')).halfHourFee)
    check(rate >= 1n && rate <= 50n, 'fee')
    const account = new WalletAccountReadOnlyBtc(from, btcConfig(funds.coins))
    let fee
    try {
      ;({ fee } = await account.quoteSendTransaction({
        to,
        value,
        feeRate: rate,
      }))
    } catch {
      throw Error('funds')
    }
    check(fee > 0n && fee <= 5000n && funds.amount >= value + fee, 'fee')
    details = { rate, fee, coins: funds.coins }
  } else {
    check(funds.gas > 0n, 'gas')
    if (claim) await simulateClaim(from)
    const data = claim ? claimData(from) : transferData(to, value)
    const contract = claim ? faucet : token
    const [nonce, latest, price, estimate, code] = await Promise.all([
      rpc('eth_getTransactionCount', [from, 'pending']),
      rpc('eth_getTransactionCount', [from, 'latest']),
      rpc('eth_gasPrice'),
      rpc('eth_estimateGas', [{ from, to: contract, data }]),
      rpc('eth_getCode', [to, 'latest']),
    ])
    check(claim ? keccak256(code) === faucetHash : code === '0x', 'recipient')
    check(
      numeric(nonce) === numeric(latest) && numeric(nonce) < 2147483648n,
      'pending',
    )
    const gasLimit = prior?.tx.gasLimit ?? paddedGas(numeric(estimate))
    const gasPrice = prior?.tx.gasPrice ?? numeric(price) * 2n
    check(
      gasPrice >= numeric(price) &&
        gasPrice > 0n &&
        gasLimit >= numeric(estimate) &&
        gasLimit >= 21000n &&
        gasLimit <= 150000n,
      'fee',
    )
    const tx = {
      chainId,
      type: 0,
      nonce: Number(numeric(nonce)),
      to: contract,
      data,
      value: 0n,
      gasPrice,
      gasLimit,
    }
    const provider = { request: ({ method, params }) => rpc(method, params) }
    const account = new WalletAccountReadOnlyEvm(from, { chainId, provider })
    const { fee } = await account.quoteSendTransaction({
      to: contract,
      data,
      gasLimit,
      gasPrice,
    })
    check(fee === gasPrice * gasLimit && fee <= 1000000000000000n, 'fee')
    check(funds.gas >= fee, 'gas')
    details = { fee, tx }
  }
  return Object.freeze({
    i,
    from,
    to,
    value,
    claim,
    ...details,
    expires: Date.now() + 90000,
  })
}

export function inspectSigned(review, raw) {
  const { i, from, to, value, fee } = review
  if (i) {
    const tx = Transaction.from(raw)
    check(
      tx.type === 0 &&
        tx.chainId === BigInt(chainId) &&
        tx.from === from &&
        tx.to === (review.claim ? faucet : token) &&
        tx.value === 0n &&
        tx.data ===
          (review.claim ? claimData(from) : transferData(to, value)) &&
        tx.nonce === review.tx.nonce &&
        tx.gasPrice === review.tx.gasPrice &&
        tx.gasLimit === review.tx.gasLimit &&
        tx.gasPrice * tx.gasLimit === fee,
      'changed',
    )
    return tx.hash
  }
  const tx = BitcoinTx.fromHex(raw)
  const coins = new Map(
    review.coins.map((c) => [c.tx_hash + ':' + c.tx_pos, BigInt(c.value)]),
  )
  let total = 0n
  for (const input of tx.ins) {
    const id =
      Buffer.from(input.hash).reverse().toString('hex') + ':' + input.index
    check(coins.has(id) && input.witness.length === 2, 'changed')
    total += coins.get(id)
    coins.delete(id)
  }
  const [pay, change] = tx.outs
  check(
    tx.outs.length <= 2 &&
      equal(pay.script, script(to)) &&
      pay.value === value &&
      (!change || equal(change.script, script(from))) &&
      total - value - (change?.value ?? 0n) === fee,
    'changed',
  )
  return tx.getId()
}

// Called only by the explicit final approval handler. Never automatically retry a POST.
export async function authorize(review, phrase, active) {
  const { i, from, to, value, expires, fee } = review
  check(active() && expires > Date.now(), 'changed')
  if (review.claim)
    check(i === 1 && to === faucet && value === claimAmount, 'changed')
  const next = review.claim
    ? await prepareClaim(from, review)
    : await prepare(i, from, to, value, review)
  check(
    fee === next.fee &&
      (i ? review.tx.nonce === next.tx.nonce : review.rate === next.rate),
    'changed',
  )
  const sdk = new WDK(phrase)
  try {
    const name = i ? 'ethereum' : 'bitcoin'
    sdk.registerWallet(
      name,
      i ? EVM : BTC,
      i ? { chainId } : { ...btcConfig(next.coins), transactionMaxFee: fee },
    )
    const sender = await sdk.getAccount(name, 0)
    check(
      (await sender.getAddress()) === from && active() && expires > Date.now(),
      'changed',
    )
    const raw = await sender.signTransaction(
      i ? next.tx : { to, value, feeRate: next.rate },
    )
    const hash = inspectSigned(next, raw)
    check(validHash(i, hash) && active() && expires > Date.now(), 'changed')
    return { hash, raw }
  } finally {
    sdk.dispose()
  }
}
export async function submit(i, { hash, raw }) {
  const result = i
    ? await rpc('eth_sendRawTransaction', [raw])
    : await fetchText(bitcoin + '/tx', {
        method: 'POST',
        body: raw,
        headers: { 'Content-Type': 'text/plain' },
      })
  check(result === hash)
}
export function explorer(i, hash) {
  check(validHash(i, hash))
  return (
    (i
      ? 'https://sepolia.etherscan.io/tx/'
      : 'https://mempool.space/signet/tx/') + hash
  )
}
export async function status({ i, hash, from, to, value, claim }) {
  check(validHash(i, hash))
  await verifyChain(i)
  if (!i) {
    const tx = await read('/tx/' + hash)
    check(
      tx.txid === hash &&
        tx.vout.some(
          (o) =>
            o.scriptpubkey_address === to && BigInt(o.value) === BigInt(value),
        ),
    )
    return tx.status.confirmed === true ? 'confirmed' : 'pending'
  }
  const r = await rpc('eth_getTransactionReceipt', [hash])
  return receiptStatus(r, { hash, from, to, value, claim })
}

// A sender's screenshot or a balance change alone is not proof of receipt.
// Only direct payments to this wallet are supported. Reject Bitcoin change.
export function incomingReceipt(i, hash, to, tx) {
  check(validHash(i, hash), 'hash')
  destination(i, to)
  if (!i) {
    check(
      tx?.txid === hash &&
        Array.isArray(tx.vin) &&
        tx.vin.length > 0 &&
        tx.vin.every(
          (input) =>
            input.prevout?.scriptpubkey_address &&
            input.prevout.scriptpubkey_address !== to,
        ),
      'unmatched',
    )
    const outputs = tx.vout.filter((out) => out.scriptpubkey_address === to)
    check(
      outputs.length > 0 &&
        outputs.every(
          (out) => Number.isSafeInteger(out.value) && out.value > 0,
        ),
      'unmatched',
    )
    const value = outputs.reduce((sum, out) => sum + BigInt(out.value), 0n)
    return {
      i,
      hash,
      to,
      value,
      status: tx.status?.confirmed === true ? 'confirmed' : 'pending',
    }
  }
  check(tx, 'notfound')
  check(
    tx.status === '0x1' && tx.logs?.length === 1 && getAddress(tx.to) === token,
    'unmatched',
  )
  const event = erc.parseLog(tx.logs[0])
  check(
    event?.name === 'Transfer' &&
      event.args[1] === to &&
      event.args[0] !== to &&
      event.args[2] > 0n,
    'unmatched',
  )
  const row = { i, hash, from: event.args[0], to, value: event.args[2] }
  return { ...row, status: receiptStatus(tx, row) }
}
export async function incoming(i, hash, to) {
  check(validHash(i, hash), 'hash')
  await verifyChain(i)
  const tx = i
    ? await rpc('eth_getTransactionReceipt', [hash])
    : await read('/tx/' + hash)
  return incomingReceipt(i, hash, to, tx)
}
