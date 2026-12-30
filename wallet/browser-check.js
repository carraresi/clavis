import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
})
const errors = []
const mocked = new WeakSet()
async function open(width) {
  const p = await browser.newPage({ viewport: { width, height: 844 } })
  p.setDefaultTimeout(5000)
  p.on('pageerror', () => errors.push('script'))
  p.on('request', (req) => {
    if (
      ![
        'http://localhost:3000/',
        'http://localhost:3000/app.js',
        'http://localhost:3000/style.css',
        'http://localhost:3000/clavis.svg',
      ].includes(req.url()) &&
      !req.url().startsWith('blob:') &&
      !(
        mocked.has(p) &&
        req.url().startsWith('https://mempool.space/signet/api/') &&
        req.method() === 'GET'
      )
    )
      errors.push('network')
  })
  await p.goto('http://localhost:3000/')
  await p.waitForSelector('[data-do=temporary]')
  return p
}
const click = (p, key) =>
  p
    .locator('[data-do="' + key + '"]')
    .first()
    .click()
async function load(p, files) {
  await click(p, 'restore')
  for (let i = 0; i < 2; i++)
    await p.locator('input').nth(i).setInputFiles(files[i])
  await click(p, 'check')
}
async function virtual(page, prf = true) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('WebAuthn.enable')
  const { authenticatorId } = await cdp.send(
    'WebAuthn.addVirtualAuthenticator',
    {
      options: {
        protocol: 'ctap2',
        ctap2Version: 'ctap2_1',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
        hasPrf: prf,
      },
    },
  )
  return () =>
    cdp.send('WebAuthn.removeVirtualAuthenticator', { authenticatorId })
}
try {
  const a = await open(1280)
  await virtual(a)
  await click(a, 'create')
  await click(a, 'hide')
  assert.ok((await a.innerText('.amount')).includes('•'))
  await click(a, 'hide')
  await click(a, 'receive')
  await a.waitForSelector('dialog img')
  const recipient = await a.innerText('code')
  assert.ok(recipient.startsWith('tb1q'))
  await a.fill('#request', '25000')
  await click(a, 'request')
  await a.waitForFunction(
    () => document.querySelector('#request')?.value === '25000',
  )
  await click(a, 'pick1')
  await a.waitForFunction(() =>
    document.querySelector('code').textContent.startsWith('0x'),
  )
  await click(a, 'close')
  await click(a, 'send')
  await a.fill('#to', '0x' + '0'.repeat(40))
  await a.fill('#amount', '2')
  await click(a, 'quote')
  await a.waitForSelector('[role=alert]:not(:empty)')
  await click(a, 'pick0')
  await a.fill('#to', recipient)
  await a.fill('#amount', '25000')
  await click(a, 'quote')
  await a.waitForSelector('[role=alert]:not(:empty)')
  await a.keyboard.press('Escape')
  const payer = await open(390)
  await click(payer, 'temporary')
  await click(payer, 'send')
  mocked.add(payer)
  await payer.route('https://mempool.space/signet/api/**', async (route) => {
    const path = route.request().url()
    const body = path.endsWith('/block-height/0')
      ? '00000008819873e925422c1ff0f99f7cc9bbb232af63a077a480a3633bee1ef6'
      : path.endsWith('/utxo')
        ? JSON.stringify([
            {
              txid: 'a'.repeat(64),
              vout: 0,
              value: 100000,
              status: { confirmed: true, block_height: 42 },
            },
          ])
        : JSON.stringify({ halfHourFee: 2 })
    await route.fulfill({
      headers: { 'access-control-allow-origin': '*' },
      body,
    })
  })
  await payer.fill('#to', 'bitcoin:' + recipient + '?amount=0.00025')
  await payer.fill('#amount', '25001')
  await click(payer, 'quote')
  await payer.waitForSelector('[role=alert]:not(:empty)')
  await payer.fill('#amount', '25000')
  await click(payer, 'quote')
  await payer.waitForSelector('[data-do=approve]')
  await payer.getByText('25282 sat', { exact: true }).waitFor()
  await click(payer, 'edit')
  assert.equal(await payer.inputValue('#amount'), '25000')
  await payer.keyboard.press('Escape')
  await click(a, 'save')
  const files = []
  for (const action of ['file0', 'file1']) {
    const download = a.waitForEvent('download')
    await click(a, action)
    files.push(await (await download).path())
  }
  assert.ok(
    execFileSync(process.execPath, ['verify.js', ...files])
      .toString()
      .includes('Both addresses match'),
  )
  await click(a, 'close')
  await load(a, files)
  await a.getByText('Both addresses match', { exact: true }).waitFor()
  const b = await open(320)
  await click(b, 'temporary')
  await click(b, 'lang')
  assert.ok(
    await b.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  )
  await load(b, [files[1], files[0]])
  await b.waitForSelector('[role=alert]:not(:empty)')
  await click(b, 'close')
  await load(b, files)
  await b.waitForSelector('[data-do=replace]')
  await click(b, 'close')
  await load(b, files)
  await click(b, 'replace')
  await b.waitForSelector('.panel code')
  assert.ok(
    JSON.stringify(await b.locator('.panel code').allTextContents()) ===
      JSON.stringify(await a.locator('dialog code').allTextContents()),
  )
  await click(b, 'history')
  await b.getByText('Carteira restaurada').waitFor()
  const c = await open(1100)
  const remove = await virtual(c)
  await click(c, 'create')
  await c.waitForSelector('[data-do=lock]')
  await click(c, 'backup')
  const original = await c.locator('.panel code').allTextContents()
  await load(c, files)
  await c.getByText('Different wallet', { exact: true }).waitFor()
  assert.equal(await c.locator('[data-do=replace]').count(), 0)
  await click(c, 'close')
  await click(c, 'lock')
  await c.reload()
  await click(c, 'unlock')
  await click(c, 'backup')
  assert.ok(
    JSON.stringify(original) ===
      JSON.stringify(await c.locator('.panel code').allTextContents()),
  )
  await click(c, 'save')
  await c.waitForSelector('[data-do=file0]')
  await click(c, 'close')
  await c.clock.install()
  await click(c, 'history')
  await c.clock.fastForward(301000)
  await c.waitForSelector('[data-do=unlock]')
  await c.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const req = indexedDB.open('clavis-test')
        req.onsuccess = () => {
          const tx = req.result.transaction('vault', 'readwrite')
          const store = tx.objectStore('vault')
          const get = store.get('wallet')
          get.onsuccess = () => {
            const record = get.result
            if (
              Object.keys(record).sort().join() !== 'cipher,id,iv,salt,version'
            )
              return reject(Error('Unexpected fields'))
            new Uint8Array(record.cipher)[0] ^= 1
            store.put(record, 'wallet')
          }
          tx.oncomplete = () => resolve()
          tx.onabort = () => reject(Error('Failed to modify disposable vault'))
        }
      }),
  )
  await c.reload()
  await click(c, 'unlock')
  await c.waitForSelector('dialog[open]')
  assert.equal(await c.locator('.hero').count(), 0)
  await click(c, 'close')
  await remove()
  const missing = await open(740)
  const disconnect = await virtual(missing)
  await click(missing, 'create')
  await click(missing, 'lock')
  await disconnect()
  await click(missing, 'unlock')
  await missing.waitForSelector('dialog[open]', { timeout: 70000 })
  assert.equal(await missing.locator('.hero').count(), 0)
  await c.evaluate(() => {
    navigator.credentials.get = async () => {
      throw new DOMException('Cancelled', 'NotAllowedError')
    }
  })
  await click(c, 'unlock')
  await c.waitForSelector('dialog[open]')
  assert.equal(await c.locator('.hero').count(), 0)
  const d = await open(390)
  const removeUnsupported = await virtual(d, false)
  await click(d, 'create')
  await d.waitForSelector('dialog[open]')
  await d.reload()
  await d.waitForSelector('[data-do=create]')
  await load(d, files)
  await click(d, 'replace')
  await d.waitForSelector('[data-do=protect]')
  await removeUnsupported()
  await virtual(d)
  await click(d, 'protect')
  await d.waitForSelector('[data-do=lock]')
  await d.reload()
  await click(d, 'unlock')
  await click(d, 'backup')
  assert.ok(
    JSON.stringify(await d.locator('.panel code').allTextContents()) ===
      JSON.stringify(await a.locator('dialog code').allTextContents()),
  )
  assert.deepEqual(errors, [])
  console.log(
    'Passkey, lock, tamper rejection, unsupported PRF, recovery, new passkey and payment reviews passed.',
  )
} finally {
  await browser.close()
}
