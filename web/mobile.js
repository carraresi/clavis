import { amounts, audiences, prices, walletTotal, giftValue, incomingValue } from './wallet.js';
import { en } from './locales/en.js';
import { ptBR } from './locales/pt-BR.js';
import { walletEN } from './locales/wallet-en.js';
import { walletPT } from './locales/wallet-pt-BR.js';
import { icon } from './icons.js';
import { journeyEN, journeyPT } from './locales/journey.js';
import { renderLesson } from './view.js';

const feeds = {
  opening: 'wallet', gift: 'gift', credit: 'receive', sent: 'send',
  deposit: 'invest', gain: 'invest', withdraw: 'wallet',
};

export function currency(cents, locale, rounded = false) {
  const digits = rounded ? 0 : 2;
  const value = (cents / 100).toLocaleString(locale, {
    minimumFractionDigits: digits, maximumFractionDigits: digits,
  });
  return (locale === 'pt-BR' ? 'US$ ' : 'US$') + value;
}

function quantity(cents, symbol, locale) {
  const n = cents / 100 / prices[symbol];
  return n.toLocaleString(locale, { maximumFractionDigits: 8 }) + ' ' + symbol;
}

function control(action, label, style = '', attrs = '') {
  return `<button type="button" class="${style}" data-action="${action}" ${attrs}>${label}</button>`;
}

function badge(name, style = '') {
  return `<span class="badge ${style}">${icon(name)}</span>`;
}

function entry(symbol, title, detail, amount, positive = false) {
  return `<div class="entry">${symbol}<div>${title}<small>${detail}</small></div>
    <strong class="${positive ? 'positive' : ''}">${amount}</strong></div>`;
}

function pair(label, value) {
  return `<div class="pair"><span>${label}</span><strong>${value}</strong></div>`;
}

const coin = `<span class="coin">${icon('btc', 36)}</span>`;
const heading = label => `<h1 tabindex="-1">${label}</h1>`;
const summary = body => `<div class="summary" role="status">${body}</div>`;
const actions = body => `<div class="actions">${body}</div>`;
const primary = (id, label, disabled) => control(id, label, 'primary', disabled ? 'disabled' : '');
const quiet = (id, label) => control(id, label, 'quiet');
const backTo = (id, label) => control(id, icon('back', 17) + label, 'back');
const heroMessage = (symbol, title, body, buttons) =>
  `<div class="celebrate">${symbol}${heading(title)}<p>${body}</p></div>${actions(buttons)}`;

function walletHome(s, t, common, locale, recommendation) {
  const show = n => s.hidden ? '•••••' : currency(n, locale);
  const item = (code, cents) => entry(badge(code.toLowerCase(), code.toLowerCase()), common.assets[code],
    s.hidden ? code : quantity(cents, code, locale), show(cents));
  const offer = (id, symbol, title, call) => control(id, `${symbol}
    <span><strong>${title}</strong><small>${call} ${icon('arrow', 16)}</small></span>`, 'offer');
  let next = offer('send', badge('send'), t.sendTip, t.trySend);
  if (s.pending) next = offer('send', badge('clock'), t.pendingTip, t.viewInvite);
  else if (recommendation === 'gift' || (!recommendation && !s.giftOpened)) next = offer('gift', coin, t.gift, t.open);
  else if (s.invested) next = offer('invest', badge('invest'), t.earnTip, t.tryEarn);

  else if (recommendation && recommendation !== 'send') {
    const copy = locale === 'pt-BR' ? journeyPT : journeyEN;
    const [title, call, symbol] = copy.suggestions[recommendation];
    next = offer(recommendation === 'review' ? 'plan' : 'try-' + recommendation, badge(symbol), title, call);
  }

  return `<div class="hero">
    ${control('privacy', t.total + icon(s.hidden ? 'closed' : 'eye', 17), 'privacy',
      `aria-label="${s.hidden ? t.show : t.hide}"`)}
    ${heading(show(walletTotal(s)).replace('US$', '<span>US$</span>'))}
    <div class="quick">${['send', 'receive', 'invest'].map(id =>
      control(id, icon(id, 23) + t[id])).join('')}</div>
  </div>
  <div class="holdings">
    ${next}
    <h2>${t.assets}</h2>
    ${item('USDT', s.cash)}${item('BTC', s.bitcoin)}${item('XAUT', s.gold)}
    ${s.invested ? entry(badge('invest'), t.invested, 'USDT', show(s.invested + s.gain)) : ''}
    ${s.pending ? entry(badge('clock'), t.reserved, t.invitation, show(s.pending)) : ''}
  </div>`;
}

function activity(s, t, locale) {
  const copy = locale === 'pt-BR' ? journeyPT : journeyEN;
  const toggle = control('privacy', icon(s.hidden ? 'closed' : 'eye', 17) + (s.hidden ? copy.reveal : copy.conceal), 'quiet');
  const rows = s.entries.map(({ type, value }) => {
    const sign = ['deposit', 'withdraw'].includes(type) ? '' : value < 0 ? '− ' : '+ ';
    return entry(badge(feeds[type]), ...t.entries[type], s.hidden ? '•••••' : sign + currency(Math.abs(value), locale), sign === '+ ');
  });
  if (s.pending) rows.unshift(entry(badge('clock'), t.invitation, t.reserved, s.hidden ? '•••••' : currency(s.pending, locale)));
  return heading(t.history) + toggle + `<div>${rows.join('')}</div><p class="fine">${t.session}</p>`;
}

// There is no contact form or client database in the wallet. Only the chosen
// public service category and language cross this boundary, on a link click.
function security(s, t, locale) {
  const profile = t.profiles[s.audience];
  const choices = audiences.map(id => control(id, t.profiles[id].label, '',
    `aria-pressed="${s.audience === id}"`));
  const site = 'https://rodrigocarraresi.com' + (locale === 'en' ? '/en' : '');
  const target = site + '/contato/?topic=clavis&amp;audience=' + s.audience + '#contact-request';
  return `${heading(t.security)}
    <div class="switch" role="group" aria-label="${t.profilesLabel}">${choices.join('')}</div>
    <section class="guide" aria-live="polite">
      <h2>${profile.question}</h2>
      <p>${profile.tip}</p>
      ${control('practise', icon('key', 18) + t.practise + icon('go', 16), 'try')}
    </section>
    <section class="consult">
      <div class="eyebrow">${t.advisory}</div>
      <h2>Rodrigo Carraresi</h2>
      <p class="bio">${t.experience}</p>
      <p>${profile.offer}</p>
      <details>
        <summary>${icon('paper', 17)}${profile.preview}${icon('go', 16)}</summary>
        <div class="sample"><small>${t.planLabel}</small><strong>${profile.sample}</strong>
          <dl>${profile.example.map(([title, detail]) =>
            `<dt>${title}</dt><dd>${detail}</dd>`).join('')}</dl></div>
      </details>
      <a class="primary" href="${target}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">
        ${t.proposal} ${icon('send', 18)}<span class="visually-hidden"> ${t.outside}</span>
      </a>
      <small>rodrigocarraresi.com</small>
    </section>
    <p class="fine">${icon('shield', 17)}${t.privacy}</p>`;
}

function amountPage(s, t, locale, back) {
  const sending = s.page === 'send';
  const values = amounts[s.page];
  const title = sending ? t.sendTitle : t.investTitle;
  const prompt = sending ? t.choose : t.howMuch;
  const options = values.map(n => control('amount-' + n, currency(n, locale, true), '',
    `aria-pressed="${s.selected === n}" ${n > s.cash ? 'disabled' : ''}`));
  return back + heading(title)
    + (sending ? entry(badge('person'), 'Ana', t.example, '') : '')
    + `<p>${s.selected ? prompt : t.empty.replace('{value}', currency(values[0], locale, true))}</p>
       <div class="switch" role="group" aria-label="${prompt}">${options.join('')}</div>`
    + summary(pair(t.available, currency(s.cash, locale))
      + pair(sending ? t.after : t.afterInvest, currency(s.cash - s.selected, locale))
      + pair(sending ? t.reserved : t.invested, currency(s.selected, locale)))
    + `<p class="fine">${sending ? t.reserveNote : t.investNote}</p>`
    + actions(sending ? primary('reserve', t.reserve, !s.selected) : primary('deposit', t.deposit, !s.selected));
}

function subpage(s, t, locale) {
  const back = backTo('home', t.back);
  const usd = n => currency(n, locale);
  const withValue = (text, n) => text.replace('{value}', usd(n));
  const btc = n => quantity(n, 'BTC', locale);
  switch (s.page) {
    case 'history': return activity(s, t, locale);
    case 'security': return security(s, t, locale);
    case 'send':
    case 'invest': return amountPage(s, t, locale, back);
    case 'receive':
      if (!s.giftOpened) return back + heroMessage(coin, t.receiveTitle, t.waiting, primary('gift', t.open));
      return back + heading(t.receiveTitle) + `<p>${t.receiveNote}</p>`
        + summary(pair(t.from, 'Ana') + pair(t.amount, btc(incomingValue)) + pair(t.worth, usd(incomingValue)))
        + actions(primary('credit', t.credit));
    case 'gift':
    case 'credit': {
      const first = s.page === 'gift';
      const n = first ? giftValue : incomingValue;
      return heroMessage(first ? coin : badge('receive'), withValue(t.received, n),
        (first ? t.giftNote : t.creditNote).replace('{btc}', btc(n)),
        primary('home', t.view) + quiet('history', t.statement));
    }
    case 'pending':
      return back + heading(t.invitation) + `<strong class="figure">${usd(s.pending)}</strong><p>${t.pendingNote}</p>`
        + summary(pair(t.status, t.pending) + pair(t.reserved, quantity(s.pending, 'USDT', locale)))
        + actions(primary('preview', t.preview) + quiet('cancel', t.cancel));
    case 'recipient':
      return heroMessage(badge('gift'), withValue(t.youGot, s.pending), t.recipientNote,
        primary('accept', t.accept) + quiet('pending', t.goBack));
    case 'sent':
      return heroMessage(badge('check'), withValue(t.sent, -s.entries[0].value), t.sentNote,
        primary('history', t.statement) + quiet('home', t.back));
    case 'position': {
      const balance = s.invested + s.gain;
      const withdraw = withValue(t.withdraw, balance);
      return back + heading(t.earnTip) + `<div class="figure">${usd(balance)}</div>`
        + summary(pair(t.principal, usd(s.invested))
          + pair(t.gains.replace('{days}', s.gain ? 30 : 0), usd(s.gain)) + pair(t.liquid, usd(s.cash)))
        + `<p class="fine">${t.exampleRate}</p>` + quiet('liquidity', t.liquidity)
        + actions(s.gain ? primary('withdraw', withdraw)
          : primary('advance', t.advance) + quiet('withdraw', withdraw));
    }
    case 'lesson':
      return backTo('security', t.end) + `<p class="fine">${t.practiceNote}</p>` + renderLesson(s.lesson, locale);
    default: throw new Error('Unknown page');
  }
}

export function renderWallet(state, { locale, dark }, recommendation = null) {
  const isPT = locale === 'pt-BR';
  const base = isPT ? walletPT : walletEN;
  const invite = isPT ? journeyPT : journeyEN;
  const t = state.invited ? { ...base, gift:invite.gift, waiting:invite.waiting, receiveTitle:state.giftOpened ? base.receiveTitle : invite.invite,
    giftNote:invite.credit, entries:{...base.entries, gift:[invite.origin,base.entries.gift[1]]} } : base;
  const common = isPT ? ptBR : en;
  const section = state.page === 'history' ? 'history' :
    ['security', 'lesson'].includes(state.page) ? 'security' : 'home';
  const menu = [['home', 'wallet'], ['history', 'clock'], ['security', 'shield']];
  const nextLanguage = isPT ? 'en' : 'pt-BR';
  return {
    title: 'Clavis · ' + (section === 'home' ? t.title : t[section]),
    header: `<span class="brand">clavis<b>.</b></span><span class="mode">${t.mode}</span>
      <div class="tools">${control(nextLanguage, isPT ? 'EN' : 'PT-BR', 'lang',
        `aria-label="${isPT ? 'English' : 'Português brasileiro'}" lang="${nextLanguage}"`)}
      ${control('theme', icon(dark ? 'sun' : 'moon', 19), 'theme',
        `aria-label="${dark ? common.light : common.dark}"`)}</div>`,
    exercise: state.page === 'home' ? walletHome(state, t, common, locale, recommendation)
      : `<div class="subpage ${state.page}">${subpage(state, t, locale)}</div>`,
    footer: `<nav aria-label="${t.menu}">${menu.map(([id, name]) =>
      control(id, icon(name) + t[id], '', section === id ? 'aria-current="page"' : '')).join('')}</nav>`,
  };
}
