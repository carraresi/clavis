import { renderWallet } from './mobile.js';
import { icon } from './icons.js';
import { milestones, responses, nextExercise } from './journey.js';
import { audiences } from './wallet.js';
import { walletPT } from './locales/wallet-pt-BR.js';
import { walletEN } from './locales/wallet-en.js';
import { journeyPT, journeyEN } from './locales/journey.js';

const actionButton = (id, label, style = 'quiet', attrs = '') =>
  `<button type="button" class="${style}" data-action="${id}" ${attrs}>${label}</button>`;

export function planText(s, locale) {
  const t = locale === 'pt-BR' ? journeyPT : journeyEN;
  const profile = (locale === 'pt-BR' ? walletPT : walletEN).profiles[s.audience];
  const answers = responses(s);
  const sections = ['Clavis · ' + t.plan + ' · ' + profile.label];
  for (const [value, heading] of [['no', t.todo], ['unknown', t.unknown + ' · ' + t.choices[2]], ['yes', t.tested]]) {
    const items = t.questions[s.audience].flatMap(([topic, question, next], i) =>
      answers[i] === value ? [topic + ' · ' + (value === 'yes' ? question : next)] : []);
    if (items.length) sections.push([heading, ...items].join('\n'));
  }
  if (answers.every(answer => answer === 'yes')) sections.push(t.checked);
  return sections.join('\n\n');
}

function planScreen(s, t, core, locale) {
  const answers = responses(s);
  const items = t.questions[s.audience];
  const options = audiences.map(id => actionButton(id, core.profiles[id].label, '',
    `aria-pressed="${id === s.audience}"`)).join('');
  const questions = items.map(([name, text], i) => `<fieldset class="plan-question">
    <legend><small>${name}</small>${text}</legend><div class="switch">${['yes','no','unknown'].map((value, j) =>
      actionButton('answer-' + i + '-' + value, t.choices[j], '', `aria-pressed="${answers[i] === value}"`)).join('')}</div></fieldset>`).join('');
  const pending = items.map(([name,, next], i) => answers[i] === 'yes' ? '' :
    `<li><strong>${answers[i] === 'unknown' ? t.unknown : t.todo} · ${name}</strong>${next}</li>`).join('');
  const result = answers.every(Boolean) ? `<section class="plan-result">
    <p class="plan-success">${icon('check',18)} ${t.ready}</p>
    ${pending ? `<ul>${pending}</ul>` : `<p>${t.checked}</p>`}
    <a class="quiet" download="Clavis-${locale}-${s.audience}.txt" href="data:text/plain;charset=utf-8,${encodeURIComponent(planText(s, locale))}">${icon('paper',18)} ${t.download}</a>
  </section>` : '';
  return `<h2>${t.lead}</h2><p>${t.tip}</p><div class="switch" role="group" aria-label="${core.profilesLabel}">${options}</div>
    ${questions}<div aria-live="polite" class="plan-output">${result}</div>`;
}

function consultCard(s, t, core, locale) {
  const path = (locale === 'en' ? '/en' : '') + '/contato/?topic=clavis&amp;audience=' + s.audience + '#contact-request';
  return `<section class="consult journey-consult">
    <h2>${t.signature}</h2><p>${t.offers[s.audience]}</p>
    <a class="primary" href="https://rodrigocarraresi.com${path}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">
      ${t.proposal} ${icon('send', 17)}<span class="visually-hidden"> ${t.outside}</span>
    </a><small>rodrigocarraresi.com</small></section>`;
}

export function renderJourney(s, preferences, hosted = false) {
  const { locale } = preferences;
  const core = locale === 'pt-BR' ? walletPT : walletEN;
  const t = locale === 'pt-BR' ? journeyPT : journeyEN;
  const custom = ['journey','plan','invite'].includes(s.page);
  const recommendation = s.page === 'home' ? nextExercise(s) || 'review' : null;
  const result = renderWallet(custom ? { ...s, page: s.page === 'plan' ? 'security' : 'home' } : s, preferences, recommendation);
  const share = hosted ? actionButton('invite', icon('gift',18) + t.share, 'quiet share-entry') : '';
  const count = `${s.done.length} ${t.count}`;
  const meter = `<div class="steps-meter" aria-hidden="true">${milestones.map(id=>`<i class="${s.done.includes(id) ? 'filled' : ''}"></i>`).join('')}</div>`;
  const startPlan = actionButton('plan', icon('paper',18) + t.start + icon('go',16), 'quiet start-plan');
  if (s.page === 'home') {
    const next = milestones.indexOf(nextExercise(s));
    const label = s.pending ? core.viewInvite : s.invested ? core.tryEarn : next < 0 ? t.all : t.next + ' · ' + t.steps[next][0];
    result.exercise += `<div class="journey-home">${actionButton('journey',
      `<span><strong>${t.title}</strong><b>${count} ${icon('go',15)}</b></span>${meter}<small>${label}</small>`, 'steps-link')}${share}</div>`;
  } else if (custom) {
    const title = s.page === 'plan' ? t.plan : s.page === 'invite' ? t.share : t.title;
    let body;
    if (s.page === 'journey') {
      body = `<p>${count} · ${t.intro}</p>${meter}<ol class="step-list">${milestones.map((id, i) => {
        const done = s.done.includes(id);
        const status = done ? icon('check',18) + `<span class="visually-hidden">${t.complete}</span>` : i + 1;
        return `<li>${actionButton('try-' + id, `<span class="step-dot">${status}</span>
          <span><strong>${t.steps[i][0]}</strong><small>${t.steps[i][1]}</small></span>${icon('go',16)}`, done ? 'step-done' : 'step-next')}</li>`;
      }).join('')}</ol>${share}`;
    } else if (s.page === 'plan') {
      body = planScreen(s,t,core,locale);
      if (responses(s).every(Boolean)) body += consultCard(s,t,core,locale) + actionButton('journey',t.title);
    } else {
      body = `<div class="invite-note">${icon('gift',32)}<p>${t.message}</p></div><p>${t.explain}</p>
        <div class="share-options"></div><p class="share-status" role="status"></p>`;
    }
    result.title = 'Clavis · ' + title;
    result.exercise = `<div class="subpage journey-page">${actionButton('home', icon('back',17)+t.back, 'back')}
      <h1 tabindex="-1">${title}</h1>${body}</div>`;
  } else if (s.page === 'gift') {
    result.exercise += `<div class="journey-after">${actionButton('try-send',core.trySend)}${share}</div>`;
  } else if (s.page === 'lesson' && s.lesson.screen === 'receipt') {
    result.exercise += `<div class="journey-after">${startPlan}${consultCard(s,t,core,locale)}</div>`;
  } else if (s.page === 'security') {
    result.exercise = result.exercise.replace('<section class="consult">',startPlan + '<section class="consult">');
  }
  return result;
}
