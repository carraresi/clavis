import { initialState, advance } from './practice.js';
import { render } from './view.js';

let state = initialState();
const preferences = {
  locale: /^pt(-BR)?$/i.test(navigator.language) ? 'pt-BR' : 'en',
  dark: matchMedia('(prefers-color-scheme: dark)').matches,
};

function draw() {
  const { title, header, exercise, footer } = render(state, preferences);
  document.title = title;
  document.documentElement.lang = preferences.locale;
  document.documentElement.dataset.theme = preferences.dark ? 'dark' : 'light';
  document.querySelector('#header').innerHTML = header;
  document.querySelector('#exercise').innerHTML = exercise;
  document.querySelector('#footer').innerHTML = footer;
}

document.addEventListener('click', event => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const { action } = button.dataset;
  const previous = state;

  if (action === 'theme') preferences.dark = !preferences.dark;
  else if (action === 'en' || action === 'pt-BR') preferences.locale = action;
  else state = advance(state, action);

  draw();
  if (previous.screen !== state.screen || action === 'restart') {
    document.querySelector('h1').focus({ preventScroll: true });
    window.scrollTo(0, 0);
    return;
  }

  const controls = Array.from(document.querySelectorAll('button[data-action]'));
  const focus = controls.find(item => item.dataset.action === action)
    ?? controls.find(item => item.dataset.action === 'confirm');
  focus?.focus({ preventScroll: true });
  if (previous !== state) {
    document.querySelector('[role="status"]')?.scrollIntoView({ block: 'nearest' });
  }
});

draw();
