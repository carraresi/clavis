import { assets, cashFlow, choices, formatAmount, loanOptions, receipt, recipient } from './practice.js';
import { en } from './locales/en.js';
import { ptBR } from './locales/pt-BR.js';
import { icon } from './icons.js';

const steps = ['card', 'lost', 'identify', 'payment'];
const locales = { en, 'pt-BR': ptBR };

function button(action, label, style = 'cta', glyph = 'arrow') {
  return `<button type="button" class="${style}" data-action="${action}">
    ${label}${glyph ? icon(glyph) : ''}
  </button>`;
}

function choice(action, label, glyph) {
  return button(action, icon(glyph, 23) + `<span>${label}</span>`, 'option', 'go');
}

function toggle(action, label, selected) {
  return `<button type="button" data-action="${action}" aria-pressed="${selected}">${label}</button>`;
}

function row(label, value, style = '') {
  return `<div class="row ${style}"><span>${label}</span><strong>${value}</strong></div>`;
}

function feedback(message, warning = false) {
  if (!message) return '';
  return `<p role="status" class="${warning ? 'alert' : 'note'}">${message}</p>`;
}

function labelIcon(label) {
  return label.startsWith('RIO') ? 'wave' : 'peak';
}

function homePanel({ text, money }) {
  const items = Object.entries(assets).map(([asset, { balance, network }]) => `
    <button type="button" class="item" data-action="${asset}">
      <span class="icon ${asset.toLowerCase()}">${icon(asset.toLowerCase(), 25)}</span>
      <span class="name">${text.assets[asset]}<span class="sub">${network}</span></span>
      <span class="value">${money(balance, asset)}</span>${icon('go', 17)}
    </button>`);
  return `<p>${text.home.prompt}</p>
    <div class="asset-list">${items.join('')}</div>
    ${button('cash', text.home.cash, 'textlink footlink')}`;
}

function cardPanel({ state, copy, money }) {
  const { asset, label } = state;
  return `<div class="ticket">
      <div class="small">${copy.label}</div>
      <div class="mark">${icon(labelIcon(label), 38)} ${label}</div>
      ${row(assets[asset].network, money(assets[asset].balance, asset))}
    </div>
    <p>${copy.tip}</p>
    ${button('losePhone', copy.next)}`;
}

function lostPanel({ state, copy }) {
  const notices = { email: copy.emailHint, support: copy.supportHint };
  return choice('email', copy.email, 'mail')
    + choice('backup', copy.backup, 'card')
    + choice('support', copy.support, 'help')
    + feedback(notices[state.notice], true);
}

function identifyPanel({ state, copy }) {
  const cards = choices(state.label).map(label => choice(label, label, labelIcon(label)));
  const notices = {
    reminder: copy.reminder.replace('{label}', state.label),
    wrongCard: copy.wrong,
  };
  return cards.join('')
    + feedback(notices[state.notice], state.notice === 'wrongCard')
    + button('remind', copy.remind, 'textlink', null);
}

function paymentPanel({ state, copy, money }) {
  const { asset, destination, notice } = state;
  const { network, send, fee, feeAsset } = assets[asset];
  const instructions = asset === 'BTC' ? copy.bitcoinFee : copy.tokenFee;
  const verified = destination === recipient;
  return `<div class="details">
      ${row(copy.destination, destination)}
      ${row(copy.network, network)}
      ${row(copy.received, money(send, asset))}
      ${row(copy.fee, money(fee, feeAsset))}
    </div>
    <p class="tiny space">${instructions} ${asset === 'XAUT' ? copy.goldFee : ''}</p>
    ${notice === 'wrongAddress' ? feedback(copy.wrong, true) : ''}
    ${verified ? feedback(copy.verified) : ''}
    ${button('confirm', copy.confirm)}
    ${verified ? button('restart', copy.cancel, 'textlink', null)
      : button('verify', copy.verify, 'cta secondary', null)}`;
}

function receiptPanel({ state, copy, text, money }) {
  const { asset } = state;
  const { balance, send, fee, feeAsset, remaining } = receipt(asset);
  return `<div class="details">
      ${row(copy.start, money(balance, asset))}
      ${row(copy.sent, money(send, asset))}
      ${row(text.payment.fee, money(fee, feeAsset))}
      ${row(copy.balance, money(remaining[asset], asset), 'big')}
      ${feeAsset === asset ? '' : row(copy.feeBalance, money(remaining[feeAsset], feeAsset))}
    </div>
    ${button('checklist', copy.next)}
    ${asset === 'USDT' ? button('cash', text.home.cash, 'textlink footlink')
      : button('restart', copy.again, 'textlink', null)}`;
}

function cashPanel({ copy, state }) {
  const { available, lent, due, difference } = cashFlow(state.lent);
  const options = loanOptions.map(n => toggle('lend-' + n, n, lent === n));
  const result = difference < 0 ? copy.short : copy.left;
  return `<p>${copy.prompt}</p>
    <div class="amounts" role="group" aria-label="${copy.choices}">${options.join('')}</div>
    <progress max="100" value="${available}" aria-label="${copy.available}"></progress>
    <div class="details">
      ${row(copy.available, available + ' USDT')}
      ${row(copy.lent, lent + ' USDT')}
      ${row(copy.due, due + ' USDT')}
    </div>
    ${feedback(result.replace('{amount}', Math.abs(difference) + ' USDT'), difference < 0)}
    ${button('back', copy.back)}
    ${button('business', copy.next, 'textlink', null)}`;
}

function checklistPanel({ state, copy }) {
  const team = state.group === 'business';
  const questions = team ? copy.workItems : copy.homeItems;
  return `<div class="amounts" role="group" aria-label="${copy.panel}">
      ${toggle('personal', copy.personal, !team)}
      ${toggle('business', copy.business, team)}
    </div>
    <ul>${questions.map(question => `<li>${icon('check')}${question}</li>`).join('')}</ul>
    ${button('restart', copy.again)}`;
}

const panels = {
  home: homePanel,
  card: cardPanel,
  lost: lostPanel,
  identify: identifyPanel,
  payment: paymentPanel,
  receipt: receiptPanel,
  cash: cashPanel,
  checklist: checklistPanel,
};

function introduction(state, copy, money) {
  const step = steps.indexOf(state.screen) + 1;
  let body = copy.body;
  if (state.screen === 'payment') {
    const { network, send } = assets[state.asset];
    body = body.replace('{amount}', `<strong>${money(send, state.asset)}</strong>`)
      .replace('{network}', network)
      .replace('{recipient}', `<strong class="address">${recipient}</strong>`);
  }
  return `<div class="lead">
    ${step ? `<progress max="${steps.length}" value="${step}" aria-label="${copy.tag}"></progress>` : ''}
    <div class="tag">${step ? `${step} / ${steps.length} &nbsp;·&nbsp; ` : icon('key')}${copy.tag}</div>
    <h1 tabindex="-1">${copy.title}</h1>
    <p>${body}</p>
    <p class="hint">${icon('shield')}<span>${copy.hint}</span></p>
  </div>`;
}

// All content comes from fixed local strings and the practice model.
export function render(state, { locale, dark }) {
  const text = locales[locale];
  const copy = text[state.screen];
  const money = (units, asset) => formatAmount(units, asset, locale);
  const panel = panels[state.screen]({ state, copy, text, money });

  return {
    title: text.title,
    header: `<div class="group">
        <span class="word">clavis<span class="dot">.</span></span>
        <span class="brand">${text.brand}</span>
      </div>
      <div class="group">
        <div class="language" role="group" aria-label="${text.language}">
          ${toggle('en', 'EN', locale === 'en')}
          ${toggle('pt-BR', 'PT-BR', locale === 'pt-BR')}
        </div>
        <button type="button" class="theme" data-action="theme" aria-label="${dark ? text.light : text.dark}">
          ${icon(dark ? 'sun' : 'moon')}
        </button>
      </div>`,
    exercise: `${introduction(state, copy, money)}
      <section class="sheet" aria-labelledby="panel">
        <div class="top"><h2 id="panel">${copy.panel}</h2><span class="chip">${text.simulation}</span></div>
        ${panel}
      </section>`,
    footer: `<span>${text.footer}</span>${button('restart', text.restart, 'textlink', 'reset')}`,
  };
}
