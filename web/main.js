import { startJourney, stepJourney } from './journey.js';
import { renderJourney } from './journey-view.js';

const localeKey = 'clavis.wallet.language';
function language() {
  try {
    const saved = localStorage.getItem(localeKey);
    if (saved === 'en' || saved === 'pt-BR') return saved;
  } catch { /* Offline files and private tabs can disable storage. */ }
  return /^pt(?:-|$)/i.test(navigator.language) ? 'pt-BR' : 'en';
}

let wallet = startJourney();
const preferences = {
  locale: language(),
  dark: matchMedia('(prefers-color-scheme: dark)').matches,
};

function redraw() {
  const { title, header, exercise, footer } = renderJourney(wallet, preferences);
  document.title = title;
  document.documentElement.lang = preferences.locale;
  document.documentElement.dataset.theme = preferences.dark ? 'dark' : 'light';
  document.querySelector('#header').innerHTML = header;
  document.querySelector('#exercise').innerHTML = exercise;
  document.querySelector('#footer').innerHTML = footer;
}

// Keep the sample and its next step together when opened on a small screen.
document.addEventListener('toggle', event => {
  const panel = event.target;
  if (panel.open && panel.matches('.consult details') && document.activeElement === panel.querySelector('summary')) {
    panel.closest('.consult').scrollIntoView({ block: 'nearest' });
  }
}, true);

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button || button.disabled) return;
  const { action } = button.dataset;
  const previous = wallet;
  const changeLanguage = action === 'en' || action === 'pt-BR';
  const keepSample = document.querySelector('.consult details')?.open;
  if (action === 'theme') preferences.dark = !preferences.dark;
  else if (changeLanguage) {
    preferences.locale = action;
    try { localStorage.setItem(localeKey, action); } catch { /* Keep it in memory instead. */ }
  } else wallet = stepJourney(wallet, action);

  redraw();
  if (previous.page !== wallet.page || previous.lesson?.screen !== wallet.lesson?.screen) {
    document.querySelector('h1').focus({ preventScroll: true });
    window.scrollTo(0, 0);
    return;
  }
  if (keepSample && wallet.page === 'security') document.querySelector('.consult details').open = true;
  const controls = Array.from(document.querySelectorAll('button[data-action]'));
  const focus = changeLanguage ? document.querySelector('.lang')
    : controls.find(item => item.dataset.action === action)
      ?? controls.find(item => ['confirm', 'withdraw'].includes(item.dataset.action));
  focus?.focus({ preventScroll: true });
  if (action.startsWith('answer-')) document.querySelector('.plan-result')?.scrollIntoView({block: 'start'});
  if (previous.lesson !== wallet.lesson) {
    document.querySelector('[role="status"]')?.scrollIntoView({ block: 'nearest' });
  }
});
redraw();
