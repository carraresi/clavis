import assert from 'node:assert/strict';
import test from 'node:test';
import { advance, initialState } from '../web/practice.js';
import { en } from '../web/locales/en.js';
import { ptBR } from '../web/locales/pt-BR.js';
import { render } from '../web/view.js';

function placeholders(value) {
  if (typeof value === 'string') {
    assert.ok(value.trim());
    return (value.match(/\{\w+\}/g) ?? []).sort();
  }
  return Object.fromEntries(Object.entries(value).map(([key, text]) => [key, placeholders(text)]));
}

test('both translations include the same messages and values', () => {
  assert.deepEqual(placeholders(ptBR), placeholders(en));
});

function buttons(html) {
  return [...html.matchAll(/data-action="([^"]+)"/g)].map(match => match[1]);
}

test('all visible choices work in both languages and both themes', () => {
  const queue = [initialState()];
  const seen = new Set();
  const screens = new Set();
  while (queue.length) {
    const state = queue.shift();
    const id = JSON.stringify(state);
    if (seen.has(id)) continue;
    seen.add(id);
    screens.add(state.screen);

    let actions;
    for (const locale of ['en', 'pt-BR']) {
      for (const dark of [true, false]) {
        const { exercise, header, footer } = render(state, { locale, dark });
        assert.deepEqual(buttons(header), ['en', 'pt-BR', 'theme']);
        assert.deepEqual(buttons(footer), ['restart']);
        assert.match(exercise, /<h1 tabindex="-1">.+<\/h1>/);
        assert.match(exercise, locale === 'en' ? />Simulation</ : />Simulação</);
        assert.doesNotMatch(exercise, /undefined|NaN|\{\w+\}|<(?:form|input|textarea|iframe|script|a\s)/);
        if (!actions) actions = buttons(exercise);
        assert.deepEqual(buttons(exercise), actions);
      }
    }
    assert.ok(actions.length);
    for (const action of actions) {
      const next = advance(state, action, () => 0);
      assert.notEqual(next, state, `${state.screen} ignores ${action}`);
      queue.push(next);
    }
  }
  assert.deepEqual([...screens].sort(), [
    'card', 'cash', 'checklist', 'home', 'identify', 'lost', 'payment', 'receipt',
  ]);
});
