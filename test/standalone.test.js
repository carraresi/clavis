import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { standalone } from '../scripts/standalone.js';

test('the offline file contains the exact scripts and styles its policy permits', async () => {
  const page = await standalone();
  assert.doesNotMatch(page, /unsafe-inline|src="|href="\.|<form|<input/);
  for (const tag of ['script', 'style']) {
    const source = page.split('<' + tag + '>')[1].split('</' + tag + '>')[0];
    const digest = createHash('sha256').update(source).digest('base64');
    assert.ok(page.includes(tag + "-src 'sha256-" + digest + "'"));
  }
});

test('the offline app starts in Portuguese and keeps progress on a language change', async () => {
  const page = await standalone();
  const script = page.split('<script>')[1].split('</script>')[0];
  const elements = { '#header': {}, '#exercise': {}, '#footer': {}, h1: { focus() {} } };
  let click;
  const document = {
    documentElement: { dataset: {} },
    querySelector: key => elements[key],
    querySelectorAll: () => [],
    addEventListener: (event, listener) => { if (event === 'click') click = listener; },
  };
  runInNewContext(script, {
    document, navigator: { language: 'pt-BR' },
    matchMedia: () => ({ matches: false }), window: { scrollTo() {} },
  });
  const activate = action => click({ target: { closest: () => ({ dataset: { action } }) } });
  assert.equal(document.documentElement.lang, 'pt-BR');
  activate('gift');
  activate('home');
  assert.match(elements['#exercise'].innerHTML, /1\.000,00/);
  activate('security');
  activate('practise');
  activate('BTC');
  const card = elements['#exercise'].innerHTML.match(/(RIO|LUZ) (42|24)/)[0];
  activate('losePhone');
  activate('en');
  activate('theme');
  assert.equal(document.documentElement.lang, 'en');
  assert.equal(document.documentElement.dataset.theme, 'dark');
  activate('backup');
  activate(card);
  activate('confirm');
  assert.match(elements['#exercise'].innerHTML, /Payment stopped/);
  activate('verify');
  activate('confirm');
  assert.match(elements['#exercise'].innerHTML, /0\.000895 BTC/);
  activate('restart');
  assert.match(elements['#exercise'].innerHTML, /Choose an asset/);
  activate('home');
  assert.match(elements['#exercise'].innerHTML, /1,000\.00/);
});
