// This harness never uses an existing profile, wallet, clipboard, RPC or public broadcaster.
import { readFile } from 'node:fs/promises'
import jsQR from 'jsqr'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { withRegtest } from '../payments/regtest-node.js'
import { virtual } from './virtual-authenticator.js'
import { coreAdapter, tokenCode, withAnvil } from './lab-nodes.js'
import { parseRequest } from './testnets.js'

const binary = process.env.CLAVIS_REGTEST_BITCOIND
if (!binary) throw Error('Provide a verified CLAVIS_REGTEST_BITCOIND path')
const code = await tokenCode()
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
  args: [
    '--host-resolver-rules=MAP * ~NOTFOUND',
    '--disable-background-networking',
  ],
})
const files = new Map([
  ['/', 'text/html'],
  ['/app.js', 'text/javascript'],
  ['/style.css', 'text/css'],
  ['/clavis.svg', 'image/svg+xml'],
])
const failures = []
let core, evm
const click = (p, k) =>
  p
    .locator('[data-do="' + k + '"]')
    .first()
    .click()
async function profile(width) {
  const context = await browser.newContext({
    viewport: { width, height: 860 },
    serviceWorkers: 'block',
  })
  const page = await context.newPage()
  page.setDefaultTimeout(6000)
  await virtual(page)
  await page.addInitScript(() => {
    let copied = ''
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text) => {
          copied = text
        },
        readText: async () => copied,
      },
    })
  })
  page.on('pageerror', () => failures.push('page error'))
  // Every URL is fulfilled locally or rejected. Never forward a browser request.
  await context.route('**/*', async (route) => {
    const req = route.request()
    const { origin, pathname } = new URL(req.url())
    try {
      if (origin === 'https://clavis.test' && files.has(pathname))
        return await route.fulfill({
          contentType: files.get(pathname),
          body: await readFile(
            'dist' + (pathname === '/' ? '/index.html' : pathname),
          ),
        })
      const headers = {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'content-type',
      }
      if (req.method() === 'OPTIONS')
        return await route.fulfill({ headers, status: 204 })
      if (
        origin === 'https://mempool.space' &&
        pathname.startsWith('/signet/api/')
      ) {
        const result = await core.route(
          pathname.slice('/signet/api'.length),
          req.postData(),
        )
        return await route.fulfill({
          headers,
          body: typeof result === 'string' ? result : JSON.stringify(result),
        })
      }
      if (origin === 'https://ethereum-sepolia-rpc.publicnode.com') {
        const data = req.postDataJSON()
        const result = await evm.route(data)
        // Anvil accepted the payment, but the browser loses the HTTP response.
        if (data.method === 'eth_sendRawTransaction' && evm.hashes.length === 1)
          return await route.abort('failed')
        return await route.fulfill({
          headers,
          json: { id: data.id, jsonrpc: '2.0', result },
        })
      }
      throw Error('Unrecognized request')
    } catch (e) {
      failures.push(
        e.message.startsWith('Anvil failed')
          ? e.message
          : 'Rejected lab request',
      )
      await route.abort()
    }
  })
  await page.goto('https://clavis.test/')
  await click(page, 'create')
  await click(page, 'backup')
  const refs = await page.locator('.panel code').allTextContents()
  assert.equal(refs.length, 3)
  await click(page, 'wallet')
  return { page, refs }
}
async function checkBalances(p, btc, usd) {
  await click(p, 'wallet')
  await click(p, 'sync')
  await click(p, 'fetch')
  await p.waitForSelector(
    'dialog:not([open]),dialog [role=alert]:not(:empty)',
    { state: 'attached' },
  )
  if (await p.locator('dialog').isVisible())
    throw Error(await p.innerText('[role=alert]'))
  await p.locator('dialog').waitFor({ state: 'hidden' })
  assert.deepEqual(await p.locator('.row strong').allTextContents(), [
    btc + ' sat',
    usd + '.0 test USDT',
  ])
}
async function copy(p, key) {
  await p.locator('dialog [data-do="' + key + '"]').click()
  return p.evaluate(() => navigator.clipboard.readText())
}
async function receive(p, i) {
  await click(p, 'receive')
  await click(p, 'pick' + i)
  await p.fill('#request', i ? '25' : '25000')
  await click(p, 'request')
  await p.waitForSelector('.receive img:visible')
  const request = await copy(p, 'uri')
  const { width, height, rgba } = await p
    .locator('.receive img')
    .evaluate(async (img) => {
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0)
      return {
        width: canvas.width,
        height: canvas.height,
        rgba: Array.from(
          ctx.getImageData(0, 0, canvas.width, canvas.height).data,
        ),
      }
    })
  const decoded = jsQR(new Uint8ClampedArray(rgba), width, height)
  assert.ok(decoded && decoded.data === request, 'QR and clipboard must agree')
  const photo = await qrImage(p)
  await click(p, 'close')
  return { request: decoded.data, photo }
}
async function qrImage(p) {
  return Buffer.from(
    (await p.locator('dialog img').getAttribute('src')).split(',')[1],
    'base64',
  )
}
async function upload(p, photo, selector, expected) {
  await p
    .locator('#photo')
    .setInputFiles({ name: 'qr.png', mimeType: 'image/png', buffer: photo })
  await p.waitForFunction(
    (s) => document.querySelector(s)?.value.length > 0,
    selector,
  )
  assert.equal(await p.inputValue(selector), expected)
}
async function verify(p, i, hash, expected, photo) {
  await click(p, 'history')
  await click(p, 'lookup')
  await click(p, 'pick' + i)
  if (photo) await upload(p, photo, '#hash', hash)
  else await p.fill('#hash', hash)
  await click(p, 'trace')
  await p.waitForSelector('dialog .receipt')
  assert.ok((await p.innerText('dialog .receipt strong')).includes(expected))
  await click(p, 'close')
  await click(p, 'wallet')
}
async function pay(a, b, i) {
  const p = a.page,
    q = b.page
  const node = i ? evm : core
  const { request, photo } = await receive(q, i)
  const { to, value } = parseRequest(i, request, a.refs[i])
  assert.ok(to === b.refs[i] && value === (i ? 25000000n : 25000n))
  await click(p, 'send')
  await click(p, 'pick' + i)
  await upload(p, photo, '#to', request)
  await click(p, 'quote')
  await p.waitForSelector('[data-do=approve]')
  const review = await p.locator('dialog .line strong').allTextContents()
  assert.equal(review[0], i ? '25.0 test USDT' : '25000 sat')
  assert.ok(i ? /^0\.\d+ ETH$/.test(review[1]) : review[1] === '282 sat')
  assert.ok((await p.locator('dialog code').nth(1).innerText()) === to)
  console.log(i ? 'Test USDT' : 'BTC', 'reviewed', review.join(' / '))
  await click(p, 'approve')
  await p.waitForSelector('dialog .receipt,dialog [role=alert]:not(:empty)')
  assert.equal(await p.innerText('dialog [role=alert]'), '')
  assert.ok(
    (await p.innerText('dialog .receipt strong')).startsWith(
      i ? 'Submission uncertain' : 'Pending',
    ),
  )
  const hash = await copy(p, 'txid')
  await p.locator('dialog [data-do=idqr]').click()
  await p.waitForSelector('dialog img')
  const idPhoto = await qrImage(p)
  assert.ok(node.hashes.length === 1 && node.hashes[0] === hash)
  await click(p, 'close')
  await p.reload()
  await click(p, 'unlock')
  await click(p, 'send')
  await click(p, 'pick' + i)
  await p.fill('#to', request)
  await click(p, 'quote')
  await p.getByText('Check the pending payment in Activity first.').waitFor()
  await click(p, 'close')
  if (!i) {
    await verify(q, i, hash, 'Pending · 25000 sat', idPhoto)
    await core.mine()
  }
  await click(p, 'history')
  await click(p, 'status' + i)
  await p
    .getByText(i ? 'Confirmed · 25.0 test USDT' : 'Confirmed · 25000 sat', {
      exact: true,
    })
    .waitFor()
  await click(p, 'wallet')
  // The same hash cannot serve as a receipt on the sender, even with a change output.
  await click(p, 'history')
  await click(p, 'lookup')
  await click(p, 'pick' + i)
  await p.fill('#hash', hash)
  await click(p, 'trace')
  await p
    .getByText('No matching direct payment to this address.', { exact: true })
    .waitFor()
  await click(p, 'close')
  await click(p, 'wallet')
  await verify(
    q,
    i,
    hash,
    i ? 'Confirmed · 25.0 test USDT' : 'Confirmed · 25000 sat',
    idPhoto,
  )
  await click(q, 'history')
  assert.equal(await q.locator('.receipt').count(), i + 1)
  await click(q, 'wallet')
  assert.equal(node.hashes.length, 1)
  return hash
}

try {
  const a = await profile(1180),
    b = await profile(390)
  assert.ok(a.refs.every((v, i) => v !== b.refs[i]))
  await withRegtest(binary, async (rpc) => {
    core = await coreAdapter(rpc, a.refs[0])
    await withAnvil(code, async (lab) => {
      evm = lab
      await evm.fund(a.refs[1])
      const gasBefore = await evm.gas(a.refs[1])
      await checkBalances(a.page, 5000000000, 100)
      await checkBalances(b.page, 0, 0)
      await pay(a, b, 0)
      assert.equal(await core.balance(a.refs[0]), 4999974718)
      assert.equal(await core.balance(b.refs[0]), 25000)
      console.log(
        'Bitcoin Core accepted and mined the transaction. Both balances match.',
      )
      const hash = await pay(a, b, 1)
      const r = await evm.rpc('eth_getTransactionReceipt', [hash])
      const fee = BigInt(r.gasUsed) * BigInt(r.effectiveGasPrice)
      assert.ok(fee > 0n && gasBefore - (await evm.gas(a.refs[1])) === fee)
      assert.equal(await evm.gas(b.refs[1]), 0n)
      assert.equal(await evm.balance(a.refs[1]), 75000000n)
      assert.equal(await evm.balance(b.refs[1]), 25000000n)
      console.log(
        'Anvil receipt and balances match. Gas paid in wei:',
        String(fee),
      )
      await checkBalances(a.page, 4999974718, 75)
      await checkBalances(b.page, 25000, 25)
      await click(a.page, 'receive')
      await click(a.page, 'pick1')
      await click(a.page, 'claim')
      await a.page.waitForSelector(
        'dialog [data-do=approve],dialog [role=alert]:not(:empty)',
      )
      assert.equal(await a.page.innerText('dialog [role=alert]'), '')
      await click(a.page, 'approve')
      await a.page.waitForSelector('dialog .receipt')
      await click(a.page, 'status1')
      await click(a.page, 'history')
      await a.page
        .getByText('Aave faucet · Confirmed · 1.0 test USDT', { exact: true })
        .waitFor()
      assert.equal(await evm.balance(a.refs[1]), 76000000n)
      assert.equal(evm.hashes.length, 2)
      console.log('Local Aave faucet request verified. Credit: 1 test USDT.')
      assert.deepEqual(failures, [])
      console.log(
        'Both browser profiles agree. One payment per asset and one faucet request. No public broadcast.',
      )
    })
  })
} finally {
  await browser.close()
}
