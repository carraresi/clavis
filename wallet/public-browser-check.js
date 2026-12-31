// Opt in explicitly. Only fresh public addresses leave these temporary profiles.
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM || '/usr/bin/chromium',
})
const click = (p, key) =>
  p
    .locator('[data-do="' + key + '"]')
    .first()
    .click()
async function profile(width) {
  const p = await browser.newPage({
    viewport: { width, height: 844 },
    locale: 'en-US',
  })
  p.setDefaultTimeout(30000)
  await p.goto('http://localhost:3000/')
  await click(p, 'temporary')
  await click(p, 'sync')
  await click(p, 'fetch')
  await p.locator('dialog').waitFor({ state: 'hidden' })
  assert.deepEqual(await p.locator('.row strong').allTextContents(), [
    '0 sat',
    '0.0 test USDT',
  ])
  return p
}
try {
  const a = await profile(390),
    b = await profile(360)
  console.log('Both fresh wallets read zero on Signet and Sepolia')
  for (const i of [0, 1]) {
    await click(b, 'receive')
    await click(b, 'pick' + i)
    await b.fill('#request', i ? '0.1' : '1000')
    await click(b, 'request')
    await b.waitForSelector('.receive img:visible')
    const buffer = Buffer.from(
      (await b.locator('.receive img').getAttribute('src')).split(',')[1],
      'base64',
    )
    await click(b, 'close')
    await click(a, 'send')
    await click(a, 'pick' + i)
    await a
      .locator('#photo')
      .setInputFiles({ name: 'request.png', mimeType: 'image/png', buffer })
    await a.waitForFunction(
      () => document.querySelector('#amount')?.value.length > 0,
    )
    assert.equal(await a.inputValue('#amount'), i ? '0.1' : '1000')
    await click(a, 'quote')
    await a
      .getByText('Insufficient confirmed test funds for this payment.', {
        exact: true,
      })
      .waitFor()
    assert.equal(await a.locator('[data-do=approve]').count(), 0)
    await click(a, 'close')
    console.log(
      i ? 'Sepolia' : 'Signet',
      'request decoded, unfunded send blocked before approval',
    )
  }
} finally {
  await browser.close()
}
