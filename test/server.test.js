import assert from 'node:assert/strict';
import { once } from 'node:events';
import test from 'node:test';
import { localServer } from '../scripts/server.js';

test('the local server exposes the complete app and no project files', async t => {
  const server = localServer();
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const url = `http://127.0.0.1:${server.address().port}`;
  const home = await fetch(url);
  const html = await home.text();
  assert.equal(home.status, 200);
  assert.match(html, /connect-src 'none'/);
  assert.match(html, /form-action 'none'/);
  assert.doesNotMatch(html, /unsafe-inline/);
  const files = ['/main.js', '/practice.js', '/view.js', '/icons.js', '/styles.css',
    '/mobile.js', '/wallet.js', '/locales/wallet-en.js', '/locales/wallet-pt-BR.js',
    '/clavis.svg', '/locales/en.js', '/locales/pt-BR.js'];
  for (const file of files) {
    const response = await fetch(url + file);
    assert.equal(response.status, 200, file);
    if (file.endsWith('.js')) assert.match(response.headers.get('content-type'), /javascript/);
    const source = await response.text();
    if (file !== '/main.js') assert.doesNotMatch(source, /localStorage/);
    assert.doesNotMatch(source, /fetch\(|WebSocket|sessionStorage|document\.cookie/);
  }
  for (const file of ['/.git/config', '/.env', '/docs/design.md', '/package.json', '/scripts/server.js',
    '/payments/evm.js', '/payments/recovery.js', '/payments/bitcoin.js', '/payments/package.json']) {
    assert.equal((await fetch(url + file)).status, 404);
  }
  assert.equal((await fetch(url, { method: 'POST' })).status, 405);
});
