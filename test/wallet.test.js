import assert from 'node:assert/strict';
import test from 'node:test';
import { startWallet, changeWallet, walletTotal, audiences } from '../web/wallet.js';
import { renderWallet, currency } from '../web/mobile.js';

function steps(...actions) {
  return actions.reduce(changeWallet, startWallet());
}

test('the welcome gift is included in the eventual thousand and can be opened once', () => {
  assert.equal(walletTotal(startWallet()), 95000);
  const s = steps('receive', 'gift', 'home', 'gift', 'receive', 'gift');
  assert.equal(walletTotal(s), 100000);
  assert.equal(s.entries.length, 2);
  assert.equal(currency(walletTotal(s), 'pt-BR'), 'US$ 1.000,00');
  assert.equal(currency(walletTotal(s), 'en'), 'US$1,000.00');
  assert.equal(changeWallet(s, 'credit').bitcoin, 31000);
});

test('accepting or cancelling a reservation settles it exactly once', () => {
  const invite = steps('send', 'reserve', 'home', 'send');
  assert.equal(invite.page, 'pending');
  assert.equal(walletTotal(invite), 95000);
  assert.equal(invite.cash, 47500);
  assert.equal(changeWallet(invite, 'cancel').cash, 50000);
  assert.equal(changeWallet(invite, 'accept'), invite);
  const settled = changeWallet(changeWallet(invite, 'preview'), 'accept');
  assert.equal(settled.pending, 0);
  assert.equal(changeWallet(settled, 'accept'), settled);
  assert.equal(walletTotal(settled), 92500);
  assert.equal(settled.entries[0].value, -2500);
});

test('a reservation cannot be invested and exhausted funds cannot be spent', () => {
  let s = steps('invest', 'amount-25000', 'deposit', 'home');
  for (let n = 0; n < 5; n++) {
    s = ['send', 'amount-5000', 'reserve', 'preview', 'accept', 'home'].reduce(changeWallet, s);
  }
  assert.equal(s.cash, 0);
  const empty = changeWallet(s, 'send');
  assert.equal(changeWallet(empty, 'reserve'), empty);
  assert.equal(changeWallet(empty, 'amount-1000'), empty);
  assert.equal(['invest', 'withdraw'].reduce(changeWallet, s).cash, 25000);
  const held = steps('send', 'reserve', 'home', 'invest', 'deposit', 'home');
  assert.equal(held.cash, 37500);
  assert.equal(walletTotal(held), 95000);
});

test('one simulated month increases the total once and withdrawal is an internal move', () => {
  const position = steps('invest', 'deposit', 'advance');
  assert.equal(position.gain, 40);
  assert.equal(walletTotal(position), 95040);
  assert.equal(changeWallet(position, 'advance'), position);
  const result = changeWallet(position, 'withdraw');
  assert.equal(walletTotal(result), 95040);
  assert.equal(result.cash, 50040);
  assert.equal(changeWallet(result, 'withdraw'), result);
});

test('the personal, family and business links carry only the public enquiry context', () => {
  for (const audience of audiences) {
    const s = steps('gift', 'home', 'send', 'reserve', 'security', audience);
    for (const locale of ['pt-BR', 'en']) {
      const { exercise } = renderWallet(s, { locale, dark: false });
      const links = [...exercise.matchAll(/href="([^"]+)"/g)];
      assert.equal(links.length, 1);
      const url = new URL(links[0][1].replaceAll('&amp;', '&'));
      assert.equal(url.origin, 'https://rodrigocarraresi.com');
      assert.equal(url.pathname, locale === 'en' ? '/en/contato/' : '/contato/');
      assert.deepEqual([...url.searchParams], [['topic', 'clavis'], ['audience', audience]]);
      assert.equal(url.hash, '#contact-request');
      assert.match(exercise, /rel="noopener noreferrer"/);
      assert.match(exercise, /<details>/);
      assert.match(exercise, locale === 'en' ? /Request a proposal/ : /Pedir uma proposta/);
      assert.doesNotMatch(exercise, /<form|<input|<textarea|<iframe/);
      assert.match(exercise, new RegExp('data-action="' + audience + '" aria-pressed="true"'));
      assert.equal(changeWallet(changeWallet(s, 'practise'), 'security').audience, audience);
    }
  }
});

test('page controls, labels and numbers survive both languages and both themes', () => {
  const cases = [
    [], ['privacy'], ['gift'], ['gift', 'home'], ['receive'], ['gift', 'home', 'receive'],
    ['gift', 'home', 'receive', 'credit'], ['send'], ['send', 'reserve'], ['send', 'reserve', 'preview'],
    ['send', 'reserve', 'preview', 'accept'], ['invest'], ['invest', 'deposit'],
    ['invest', 'deposit', 'advance'], ['invest', 'deposit', 'liquidity'], ['history'],
    ['security'], ['security', 'family'], ['security', 'company'], ['security', 'practise'],
  ];
  for (const actions of cases) {
    const s = steps(...actions);
    let controls;
    for (const locale of ['pt-BR', 'en']) {
      for (const dark of [true, false]) {
        const { exercise, footer, header } = renderWallet(s, { locale, dark });
        assert.doesNotMatch(exercise + header + footer, /undefined|NaN|\{\w+\}|<input|<form/);
        assert.equal((exercise.match(/<h1 /g) ?? []).length, 1);
        assert.equal((exercise.match(/<a /g) ?? []).length, s.page === 'security' ? 1 : 0);
        const ids = [...(exercise + footer).matchAll(/data-action="([^"]+)"/g)].map(m => m[1]);
        if (!controls) controls = ids;
        assert.deepEqual(controls, ids);
        if (s.page === 'gift') assert.match(exercise, locale === 'en' ? /0\.0005 BTC/ : /0,0005 BTC/);
        if (s.page === 'position') assert.match(exercise, locale === 'en' ? /0\.4%/ : /0,4%/);
      }
    }
  }
});
