// Each amount is an integer in the smallest unit used by the exercise.
export const assets = {
  BTC:  { network: 'Bitcoin',  decimals: 8, balance: 100_000, send: 10_000, fee: 500, feeAsset: 'BTC' },
  USDT: { network: 'Ethereum', decimals: 6, balance: 100_000_000, send: 10_000_000, fee: 1_000_000, feeAsset: 'USDT' },
  XAUT: { network: 'Ethereum', decimals: 6, balance: 50_000, send: 10_000, fee: 1_000_000, feeAsset: 'USDT' },
};

// Fictional reference labels stay the same when the language changes.
export const labels = ['RIO 42', 'LUZ 42', 'RIO 24', 'LUZ 24'];
export const recipient = 'ANA-RIO-4826';
export const mismatch = 'ANA-RIO-4862';
export const loanOptions = [0, 25, 50, 75];

export function formatAmount(units, asset, locale) {
  const decimals = assets[asset].decimals;
  const amount = new Intl.NumberFormat(locale, {
    maximumFractionDigits: decimals,
    useGrouping: false,
  }).format(units / 10 ** decimals);
  return amount + ' ' + asset;
}

export function receipt(asset) {
  const { balance, send, fee, feeAsset } = assets[asset];
  const remaining = { [asset]: balance - send };
  if (feeAsset !== asset) remaining[feeAsset] = assets[feeAsset].balance;
  remaining[feeAsset] -= fee;
  return { balance, send, fee, feeAsset, remaining };
}

// A separate example, independent of the payment and its receipt.
export function cashFlow(lent) {
  if (!loanOptions.includes(lent)) throw new RangeError('Unexpected loan amount');
  const starting = 100;
  const due = 60;
  const available = starting - lent;
  return { available, lent, due, difference: available - due };
}

export function initialState() {
  return { screen: 'home', notice: null };
}

export function choices(label) {
  const [name, number] = label.split(' ');
  return labels.filter(other => other.startsWith(name) || other.endsWith(number));
}

// Only the practice card varies. No cryptographic material is generated.
export function advance(state, action, random = Math.random) {
  if (action === 'restart') return initialState();
  const next = (screen, changes = {}) => ({ ...state, screen, notice: null, ...changes });
  const here = changes => next(state.screen, changes);

  switch (state.screen) {
    case 'home':
      if (Object.hasOwn(assets, action)) {
        const label = labels[Math.floor(random() * labels.length)];
        return next('card', { asset: action, label });
      }
      if (action === 'cash') return next('cash', { lent: 50, back: 'home' });
      break;
    case 'card':
      if (action === 'losePhone') return next('lost');
      break;
    case 'lost':
      if (action === 'backup') return next('identify');
      if (action === 'email' || action === 'support') return here({ notice: action });
      break;
    case 'identify':
      if (action === 'remind') return here({ notice: 'reminder' });
      if (choices(state.label).includes(action)) {
        return action === state.label
          ? next('payment', { destination: mismatch })
          : here({ notice: 'wrongCard' });
      }
      break;
    case 'payment':
      if (action === 'verify') return here({ destination: recipient, notice: 'verified' });
      if (action === 'confirm') {
        return state.destination === recipient
          ? next('receipt')
          : here({ notice: 'wrongAddress' });
      }
      break;
    case 'receipt':
      if (action === 'checklist') return next('checklist', { group: 'personal' });
      if (action === 'cash' && state.asset === 'USDT') {
        return next('cash', { lent: 50, back: 'receipt' });
      }
      break;
    case 'cash':
      if (action === 'business') return next('checklist', { group: 'business' });
      if (action === 'back') {
        if (state.back === 'home') return initialState();
        const { back, lent, ...previous } = state;
        return { ...previous, screen: back, notice: null };
      }
      for (const lent of loanOptions) {
        if (action === 'lend-' + lent) return here({ lent });
      }
      break;
    case 'checklist':
      if (action === 'personal' || action === 'business') return here({ group: action });
      break;
  }
  return state;
}
