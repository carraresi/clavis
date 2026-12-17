import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const dist = new URL('../mobile/dist/', import.meta.url)
const origin = 'https://preview.example'
const browser = await chromium.launch(process.env.CHROME_BIN
  ? { executablePath: process.env.CHROME_BIN, args: ['--disable-dev-shm-usage'] }
  : { channel: 'chrome' })
await mkdir(new URL('layout/', dist), { recursive: true })
try {
  for (const [width, height, pt, dark] of [
    [390, 844, true, false], [320, 675, true, true], [360, 800, false, false],
    [428, 926, false, true], [1348, 820, true, false], [768, 1024, false, true]
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: true, isMobile: width < 600,
      colorScheme: dark ? 'dark' : 'light', reducedMotion: 'reduce' })
    page.setDefaultTimeout(4000)
    const errors = []
    page.on('pageerror', e => errors.push(e.message))
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()) })
    await page.route('**/*', route => {
      const url = new URL(route.request().url())
      if (url.origin !== origin || !['/', '/app.js'].includes(url.pathname) || route.request().method() !== 'GET') {
        errors.push('Unexpected request to ' + url.origin)
        return route.abort()
      }
      return route.fulfill({ path: new URL('review/' + (url.pathname === '/' ? 'index.html' : 'app.js'), dist).pathname })
    })
    await page.goto(origin + (pt ? '/' : '/?lang=en'))
    const tap = (br, en) => page.getByText(pt ? br : en, { exact: true }).first().tap()
    const check = async tag => {
      const issues = await page.evaluate(() => {
        const bad = [...document.querySelectorAll('[role=button], [role=heading], [role=tab], [role=radio]')]
          .filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)
        if (document.documentElement.scrollWidth > innerWidth) bad.push('page')
        return bad
      })
      assert.deepEqual(issues, [], tag + ' overflow ' + width + ' ' + issues.join(' '))
      assert.deepEqual(errors, [])
      await page.screenshot({ path: new URL('layout/' + width + '-' + tag + '.png', dist).pathname })
    }
    await page.getByText(pt ? 'Sua carteira Clavis' : 'Your Clavis wallet', { exact: true }).waitFor()
    await check('intro')
    await tap('Ver como entrar', 'Preview sign-in')
    await page.locator('input').waitFor()
    assert.equal(await page.locator('input').isEditable(), false)
    await check('login')
    await tap('Voltar', 'Back')
    await tap('E se eu trocar de celular?', 'What if I change phones?')
    await check('recovery')
    assert.equal(await page.locator('input').count(), 0)
    await tap('Voltar', 'Back')
    await tap('Explorar a carteira', 'Explore the wallet')
    await check('wallet')
    await page.getByRole('button', { name: pt ? 'Ocultar saldo' : 'Hide balance' }).tap()
    assert.equal(await page.getByText(/US\$/).count(), 0)
    for (const send of [false, true]) {
      await tap(send ? 'Enviar' : 'Receber', send ? 'Send' : 'Receive')
      await page.getByRole('radio', { name: /Bitcoin/ }).tap()
      await page.getByRole('radio', { name: /Bitcoin/, checked: true }).waitFor()
      assert.equal(await page.getByRole('radio', { name: /Bitcoin/ }).getAttribute('aria-checked'), 'true')
      await check(send ? 'send' : 'receive')
      assert.equal(await page.locator('input,canvas,form').count(), 0)
      await page.getByRole('tab', { name: pt ? 'Carteira' : 'Wallet' }).tap()
    }
    await tap('Segurança', 'Security')
    await check('security')
    await tap('EN', 'PT')
    await page.getByText(pt ? 'Exit preview' : 'Sair da prévia').waitFor()
    assert.equal(await page.locator('html').getAttribute('lang'), pt ? 'en' : 'pt-BR')
    await tap('Exit preview', 'Sair da prévia')
    await page.getByText(pt ? 'Your Clavis wallet' : 'Sua carteira Clavis', { exact: true }).waitFor()
    assert.deepEqual(errors, [])
    console.log('Passed', width, pt ? 'pt-BR' : 'en', dark ? 'dark' : 'light')
    await page.close()
  }
} finally {
  await browser.close()
}
