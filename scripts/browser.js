import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { localServer } from './server.js';

const local = localServer();
const offline = new URL('../dist/Clavis.html', import.meta.url).href;
const browser = await chromium.launch({ channel: 'chrome' });
const cases = [
  { width: 320, locale: 'pt-BR', theme: 'dark', portable: true },
  { width: 375, locale: 'en', theme: 'light', portable: false },
  { width: 430, locale: 'pt-BR', theme: 'light', portable: false },
  { width: 1280, locale: 'en', theme: 'dark', portable: true },
];

async function run({ width, locale, theme, portable }, origin) {
  const page = await browser.newPage({
    locale, colorScheme: theme, reducedMotion: 'reduce',
    viewport: { width, height: 850 },
  });
  page.setDefaultTimeout(5000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.protocol === 'data:' || url.href === offline) return;
    if (portable || url.origin !== origin) errors.push('Unexpected request to ' + url.origin);
  });
  if (portable) await page.context().setOffline(true);

  async function checkLayout() {
    const overflow = await page.evaluate(() => {
      const root = document.documentElement;
      const clipped = [...document.querySelectorAll('button, h1, .sheet, .details, .ticket')]
        .filter(el => el.scrollWidth > el.clientWidth + 1)
        .map(el => el.className || el.tagName);
      if (root.scrollWidth > root.clientWidth) clipped.push('page');
      return clipped;
    });
    assert.deepEqual(overflow, [], `Overflow at ${width}px, ${locale} on ${await page.locator('h1').innerText()}: ${overflow}`);
  }

  async function click(action) {
    await page.locator(`[data-action="${action}"]`).first().click();
    await checkLayout();
  }

  try {
    await page.goto(portable ? offline : origin);
    await page.locator('[data-action="BTC"]').waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'), locale);
    await checkLayout();
    await page.screenshot({ path: `dist/layout/${locale}-${width}.png`, fullPage: true });

    for (const asset of ['BTC', 'USDT', 'XAUT']) {
      await click(asset);
      const label = (await page.locator('.mark').innerText()).trim();
      await click('losePhone');
      await click('email');
      await click('support');
      await click('backup');
      await click('remind');
      await click(locale === 'en' ? 'pt-BR' : 'en');
      await click(label);
      await click('confirm');
      assert.equal(await page.locator('.alert').count(), 1);
      await click('verify');
      await click('confirm');
      assert.equal(await page.locator('.big').count(), 1);
      await click('checklist');
      await click('business');
      await click('personal');
      await click('restart');
      await click(locale);
    }
    await click('cash');
    await click('lend-25');
    await click('lend-50');
    assert.match(await page.locator('.alert').innerText(), /10 USDT/);
    await click('theme');
    await page.reload();
    await page.locator('[data-action="BTC"]').waitFor();
    assert.deepEqual(errors, []);
    console.log(`Passed ${width}px, ${locale}, ${portable ? 'offline' : 'local server'}`);
  } finally {
    await page.close();
  }
}

try {
  await mkdir('dist/layout', { recursive: true });
  local.listen(0, '127.0.0.1');
  await once(local, 'listening');
  const origin = `http://127.0.0.1:${local.address().port}`;
  for (const item of cases) await run(item, origin);
} finally {
  local.close();
  await browser.close();
}
