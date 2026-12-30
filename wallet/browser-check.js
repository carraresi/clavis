import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
})
const errors = []
async function open(width) {
  const p = await browser.newPage({ viewport: { width, height: 844 } })
  p.setDefaultTimeout(5000)
  p.on('pageerror', () => errors.push('script'))
  p.on('request', (req) => {
    if (
      ![
        'http://127.0.0.1:3000/',
        'http://127.0.0.1:3000/app.js',
        'http://127.0.0.1:3000/style.css',
        'http://127.0.0.1:3000/clavis.svg',
      ].includes(req.url()) &&
      !req.url().startsWith('blob:')
    )
      errors.push('network')
  })
  await p.goto('http://127.0.0.1:3000/')
  await p.waitForSelector('.hero')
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
try {
  const a = await open(1280)
  await click(a, 'hide')
  assert.ok((await a.innerText('.amount')).includes('•'))
  await click(a, 'hide')
  await click(a, 'receive')
  await a.waitForSelector('dialog img')
  assert.ok((await a.innerText('code')).startsWith('bcrt1q'))
  await click(a, 'pick1')
  await a.waitForFunction(() =>
    document.querySelector('code').textContent.startsWith('0x'),
  )
  await click(a, 'close')
  await click(a, 'send')
  await a.getByText('25 USDT + 0.00008 ETH').waitFor()
  await click(a, 'pick0')
  await a.getByText('25,282 sat').waitFor()
  await click(a, 'size1')
  await a.getByText('50,282 sat').waitFor()
  await a.keyboard.press('Escape')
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
  assert.deepEqual(errors, [])
  console.log(
    'Desktop, mobile, two fresh contexts, independent verification and cancellation passed.',
  )
} finally {
  await browser.close()
}
