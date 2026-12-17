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
      colorScheme: dark ? 'dark' : 'light', reducedMotion: width === 320 || width === 768 ? 'reduce' : 'no-preference' })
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
    assert.equal(await page.getByText(/0[.,]00 USDT/).count(), 0)
    await page.getByRole('button', { name: pt ? 'Mostrar saldo' : 'Show balance' }).tap()
    await tap('Receber', 'Receive')
    const mark = await page.getByText(/^\d{4}$/).innerText()
    await check('backup')
    await tap('Trocar de celular', 'Switch phones')
    assert.equal(await page.locator('input,form').count(), 0)
    await page.getByText(mark === '1843' ? '4726' : '1843', { exact: true }).tap()
    await page.getByText(pt ? /identificação é diferente/ : /reference is different/).waitFor()
    await check('match')
    await page.getByText(mark, { exact: true }).tap()
    // Unmount the success view with motion enabled as well as reduced.
    // Animated cancels the outstanding spring when the user continues.
    await check('restored')
    await tap('Receber de Alex', 'Receive from Alex')
    await page.getByRole('radio', { name: /Bitcoin/ }).tap()
    await page.getByRole('radio', { name: /Bitcoin/, checked: true }).waitFor()
    await page.getByRole('radio', { name: pt ? 'Dólar digital' : 'Digital dollars' }).tap()
    await check('receive')
    assert.equal(await page.locator('input,canvas,form').count(), 0)
    await tap('Simular recebimento de Alex', 'Simulate a payment from Alex')
    await page.getByText(pt ? 'Você recebeu de Alex' : 'You received money from Alex').waitFor()
    await check('received')
    await tap('Enviar um presente', 'Send a gift')
    await tap('Maya', 'Maya')
    await page.locator('input').fill('26')
    await page.getByText(pt ? /ultrapassa/ : /exceeds/).waitFor()
    await tap('Metade', 'Half')
    await check('send')
    await tap('Revisar envio', 'Review transfer')
    await page.getByText(/Maya/).waitFor()
    await check('review')
    await tap('Voltar', 'Back')
    assert.equal(await page.locator('input').inputValue(), pt ? '12,5' : '12.5')
    await tap('Revisar envio', 'Review transfer')
    await tap('Confirmar envio de teste', 'Confirm test transfer')
    await page.getByText(pt ? 'Você enviou para Maya' : 'You sent money to Maya').waitFor()
    await check('sent')
    await tap('Ver carteira', 'View wallet')
    await page.getByText(/− 12[.,]50 USDT/).waitFor()
    await check('activity')
    await tap('Segurança', 'Security')
    await check('security')
    await tap('EN', 'PT')
    await page.getByText(pt ? 'Exit preview' : 'Sair da prévia').waitFor()
    assert.equal(await page.locator('html').getAttribute('lang'), pt ? 'en' : 'pt-BR')
    await tap('Exit preview', 'Sair da prévia')
    await check('confirm-exit')
    await tap('Keep practising', 'Continuar praticando')
    await tap('Wallet', 'Carteira')
    await page.getByText(/− 12[.,]50 USDT/).waitFor()
    await tap('Security', 'Segurança')
    await tap('Exit preview', 'Sair da prévia')
    await tap('Exit and clear', 'Sair e apagar')
    await page.getByText(pt ? 'Your Clavis wallet' : 'Sua carteira Clavis', { exact: true }).waitFor()
    assert.deepEqual(errors, [])
    console.log('Passed', width, pt ? 'pt-BR' : 'en', dark ? 'dark' : 'light')
    await page.close()
  }
} finally {
  await browser.close()
}
