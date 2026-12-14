import assert from 'node:assert/strict';
import test from 'node:test';
import {
  advance, assets, cashFlow, choices, formatAmount, initialState, labels, receipt, recipient,
} from '../web/practice.js';

test('a practice payment cannot skip the recovery steps', () => {
  const start = initialState();
  for (const action of ['confirm', 'ETH', 'backup', 'verify', 'card', 'constructor']) {
    assert.equal(advance(start, action), start);
  }
  const lost = advance(advance(start, 'BTC'), 'losePhone');
  for (const action of ['support', 'email']) {
    const attempt = advance(lost, action);
    assert.equal(attempt.screen, 'lost');
    assert.equal(attempt.notice, action);
    assert.equal(advance(attempt, 'confirm'), attempt);
  }
});

for (const asset of Object.keys(assets)) {
  test(`${asset} requires both the original card and a verified recipient`, () => {
    for (const [index, label] of labels.entries()) {
      const card = advance(initialState(), asset, () => index / labels.length);
      assert.equal(card.label, label);
      const identify = advance(advance(card, 'losePhone'), 'backup');
      assert.equal(identify.screen, 'identify');
      const options = choices(label);
      assert.equal(new Set(options).size, 3);
      assert.ok(options.includes(label));
      for (const wrong of options.filter(value => value !== label)) {
        const attempt = advance(identify, wrong);
        assert.equal(attempt.screen, 'identify');
        assert.equal(attempt.notice, 'wrongCard');
      }
      const payment = advance(identify, label);
      assert.equal(payment.screen, 'payment');
      assert.notEqual(payment.destination, recipient);
      const blocked = advance(payment, 'confirm');
      assert.equal(blocked.screen, 'payment');
      assert.equal(blocked.notice, 'wrongAddress');
      const checked = advance(blocked, 'verify');
      assert.equal(checked.destination, recipient);
      const done = advance(checked, 'confirm');
      assert.equal(done.screen, 'receipt');
      assert.equal(advance(done, 'confirm'), done);
      assert.deepEqual(advance(done, 'restart'), initialState());
    }
  });
}

test('fees reduce only the balance of the token paying them', () => {
  assert.deepEqual(receipt('BTC').remaining, { BTC: 89_500 });
  assert.deepEqual(receipt('USDT').remaining, { USDT: 89_000_000 });
  assert.deepEqual(receipt('XAUT').remaining, { XAUT: 40_000, USDT: 99_000_000 });
  assert.equal(assets.USDT.balance, 100_000_000);
});

test('both locales preserve small amounts and token symbols', () => {
  assert.equal(formatAmount(500, 'BTC', 'pt-BR'), '0,000005 BTC');
  assert.equal(formatAmount(89_500, 'BTC', 'en'), '0.000895 BTC');
  assert.equal(formatAmount(40_000, 'XAUT', 'pt-BR'), '0,04 XAUT');
  assert.equal(formatAmount(89_000_000, 'USDT', 'en'), '89 USDT');
});

test('the loan exercise starts from its own balance and preserves the payment receipt', () => {
  assert.deepEqual([0, 25, 50, 75].map(n => cashFlow(n).difference), [40, 15, -10, -35]);
  assert.throws(() => cashFlow(-1), RangeError);
  const initial = initialState();
  const cash = advance(initial, 'cash');
  assert.equal(advance(cash, 'lend-25').lent, 25);
  assert.equal(advance(cash, 'lend-500'), cash);
  assert.deepEqual(advance(cash, 'back'), initial);
  const done = ['USDT', 'losePhone', 'backup', 'RIO 42', 'verify', 'confirm']
    .reduce((state, action) => advance(state, action, () => 0), initial);
  assert.equal(done.screen, 'receipt');
  assert.deepEqual(advance(advance(done, 'cash'), 'back'), done);
});
