import { initialState, advance } from './practice.js';

export const amounts = {
  send: [1000, 2500, 5000],
  invest: [5000, 10000, 25000],
};
export const audiences = ['individual', 'family', 'company'];

// All values are illustrative USD cents. Prices only translate the same
// balance into units for display. A reservation still belongs to the sender.
export const prices = { BTC: 100000, USDT: 1, XAUT: 4000 };
export const giftValue = 5000;
export const incomingValue = 1000;
export const opening = { cash: 50000, bitcoin: 25000, gold: 20000 };

export function walletTotal(s) {
  return s.cash + s.bitcoin + s.gold + s.pending + s.invested + s.gain;
}

export function startWallet() {
  const state = {
    ...opening, page: 'home', audience: 'individual', hidden: false,
    giftOpened: false, pending: 0, invested: 0, gain: 0, selected: 0,
    lesson: null, entries: [],
  };
  state.entries = [{ type: 'opening', value: walletTotal(state) }];
  return state;
}

function record(s, type, value, changes) {
  return { ...s, ...changes, entries: [{ type, value }, ...s.entries] };
}

function openAmounts(s, page, preferred) {
  const list = amounts[page];
  const selected = preferred <= s.cash ? preferred : list.find(n => n <= s.cash) ?? 0;
  return { ...s, page, selected };
}

export function changeWallet(s, action) {
  const go = (page, changes = {}) => ({ ...s, page, lesson: null, ...changes });
  if (['home', 'history', 'security'].includes(action)) return go(action);
  if (s.page === 'lesson') {
    return { ...s, lesson: advance(s.lesson, action) };
  }
  if (s.page === 'security') {
    if (audiences.includes(action)) return { ...s, audience: action };
    if (action === 'practise') return go('lesson', { lesson: initialState() });
  }
  if (action === 'privacy' && ['home', 'history'].includes(s.page)) return { ...s, hidden: !s.hidden };
  if (s.page === 'home') {
    if (action === 'receive') return go('receive');
    if (action === 'send') return s.pending ? go('pending') : openAmounts(s, 'send', 2500);
    if (action === 'invest') return s.invested ? go('position') : openAmounts(s, 'invest', 10000);
  }
  if (!s.giftOpened && ['home', 'receive'].includes(s.page) && action === 'gift') {
    return record(s, 'gift', giftValue, {
      page: 'gift', giftOpened: true, bitcoin: s.bitcoin + giftValue,
    });
  }
  if (s.page === 'receive' && s.giftOpened && action === 'credit') {
    return record(s, 'credit', incomingValue, { page: 'credit', bitcoin: s.bitcoin + incomingValue });
  }
  if (s.page === 'send' || s.page === 'invest') {
    const list = amounts[s.page];
    const chosen = list.find(value => action === 'amount-' + value);
    if (chosen && chosen <= s.cash) return { ...s, selected: chosen };
    const n = s.selected;
    if (!list.includes(n) || n > s.cash) return s;
    if (s.page === 'send' && action === 'reserve' && !s.pending) {
      return go('pending', { pending: n, cash: s.cash - n });
    }
    if (s.page === 'invest' && action === 'deposit' && !s.invested) {
      return record(s, 'deposit', n, { page: 'position', invested: n, cash: s.cash - n });
    }
  }
  if (s.page === 'pending' && s.pending) {
    if (action === 'cancel') return go('home', { cash: s.cash + s.pending, pending: 0 });
    if (action === 'preview') return go('recipient');
  }
  if (s.page === 'recipient' && s.pending) {
    if (action === 'pending') return go('pending');
    if (action === 'accept') return record(s, 'sent', -s.pending, { page: 'sent', pending: 0 });
  }
  if (s.page === 'position' && s.invested) {
    if (action === 'advance' && !s.gain) {
      const gain = Math.round(s.invested * 4 / 1000);
      return record(s, 'gain', gain, { gain });
    }
    if (action === 'withdraw') {
      const value = s.invested + s.gain;
      return record(s, 'withdraw', value, {
        page: 'home', cash: s.cash + value, invested: 0, gain: 0,
      });
    }
    if (action === 'liquidity') return go('lesson', { lesson: advance(initialState(), 'cash') });
  }
  return s;
}
