import { startWallet, changeWallet, audiences } from './wallet.js';
import { initialState, labels, assets } from './practice.js';

export const milestones = ['gift', 'send', 'invest', 'recover', 'plan'];
export function nextExercise(state) {
  if (state.pending) return 'send';
  if (state.invested) return 'invest';
  return milestones.find(id => !state.done.includes(id));
}

export const progressMask = done => milestones.reduce((mask, id, index) =>
  done.includes(id) ? mask | (1 << index) : mask, 0);

export function mergeProgress(state, mask) {
  if (!Number.isInteger(mask) || mask < 0 || mask > 31) return state;
  return { ...state, done: milestones.filter((id, i) => state.done.includes(id) || (mask & (1 << i))) };
}

export function startJourney(invited = false) {
  return { ...startWallet(), page: invited ? 'receive' : 'home', invited,
    answers: {}, done: [], trail: [] };
}

const blank = [null, null, null];
export const responses = state => state.answers[state.audience] || blank;
const routes = new Set(['journey', 'plan', 'invite']);

function navigate(state, action) {
  const jump = page => ({ ...state, page, lesson: null });
  if (routes.has(action)) return jump(action);
  if (state.page === 'plan') {
    if (audiences.includes(action)) return { ...state, audience: action };
    const match = /^answer-([012])-(yes|no|unknown)$/.exec(action);
    if (match) {
      const row = responses(state).slice();
      row[Number(match[1])] = match[2];
      return { ...state, answers: { ...state.answers, [state.audience]: row } };
    }
  }
  if (['home', 'journey'].includes(state.page) && action.startsWith('try-')) {
    const id = action.slice(4);
    if (id === 'plan') return jump('plan');
    if (id === 'recover') return { ...jump('lesson'), lesson: initialState() };
    if (['gift', 'send', 'invest'].includes(id)) {
      return changeWallet(jump('home'), id === 'gift' ? 'receive' : id);
    }
  }
  if (state.page === 'gift' && action === 'try-send') return changeWallet(jump('home'), 'send');
  return changeWallet(state, action);
}

// Only the five completion flags cross the host's account boundary. A host can
// replay this tab's bounded list of actions without trusting saved HTML or amounts.
export function stepJourney(state, action, replayLabel) {
  if (typeof action !== 'string' || action.length > 32) return state;
  let next = navigate(state, action);
  if (state === next) return state;
  let label;
  if (state.lesson?.screen === 'home' && Object.hasOwn(assets, action) && next.lesson?.screen === 'card') {
    label = labels.includes(replayLabel) ? replayLabel : next.lesson.label;
    next = { ...next, lesson: { ...next.lesson, label } };
  }
  const done = new Set(next.done);
  if (next.page === 'gift') done.add('gift');
  if (next.page === 'sent') done.add('send');
  if (state.page === 'position' && state.gain > 0 && action === 'withdraw' && !next.invested) done.add('invest');
  if (next.lesson?.screen === 'receipt') done.add('recover');
  if (next.page === 'plan' && responses(next).every(Boolean)) done.add('plan');
  const trail = state.trail.length < 400 ? [...state.trail, label ? [action, label] : [action]] : state.trail;
  return { ...next, done: [...done], trail };
}

export function resumeJourney(packet, invited = false) {
  if (!Array.isArray(packet?.trail) || packet.trail.length > 400) return startJourney(invited);
  let state = startJourney(packet.invited === true || invited);
  for (const step of packet.trail) {
    if (!Array.isArray(step) || typeof step[0] !== 'string') return startJourney(invited);
    state = stepJourney(state, step[0], step[1]);
  }
  return state;
}
