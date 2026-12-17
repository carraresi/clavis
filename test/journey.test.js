import assert from 'node:assert/strict';
import test from 'node:test';
import { startJourney, stepJourney, resumeJourney, mergeProgress, progressMask } from '../web/journey.js';
import { renderJourney, planText } from '../web/journey-view.js';

const play = (state,...actions) => actions.reduce((s,a) => stepJourney(s,a),state);
test('milestones represent completed practice, not visits or cancelled actions', () => {
  const started = play(startJourney(), 'gift','try-send','reserve','cancel','invest','deposit','withdraw');
  assert.deepEqual(started.done,['gift']);
  const paid = play(started,'send','reserve','preview','accept','home','invest','deposit','advance','withdraw');
  assert.deepEqual(paid.done,['gift','send','invest']);
  const card = play(paid,'journey','try-recover','BTC');
  const verified = play(card,'losePhone','backup',card.lesson.label,'verify','confirm');
  assert.equal(verified.lesson.screen,'receipt');
  const done = play(verified,'plan','family','answer-0-yes','answer-1-no','answer-2-unknown');
  assert.equal(progressMask(done.done),31);
  assert.deepEqual(resumeJourney(done),done);
  assert.equal(progressMask(mergeProgress(startJourney(),31).done),31);
  for (const locale of ['pt-BR','en']) {
    const page = renderJourney(done,{locale,dark:true});
    assert.match(page.exercise,/audience=family/);
    assert.match(page.exercise,locale==='en'?/What to check/:/O que confirmar/);
    assert.match(planText(done,locale),locale==='en'?/Not sure/:/Não sei/);
  }
  assert.doesNotMatch(renderJourney(play(done,'company'),{locale:'en'}).exercise,/download=/);
});
test('a shared gift is simulated once and restored from validated actions', () => {
  const gift = play(startJourney(true),'gift','home','gift');
  assert.equal(gift.entries.length,2);
  assert.deepEqual(resumeJourney(gift),gift);
  assert.doesNotMatch(renderJourney(play(gift,'history'),{locale:'en'}).exercise,/Rodrigo/);
  assert.equal(resumeJourney({trail:[['gift']],cash:999}).cash,50000);
  assert.equal(resumeJourney({trail:[['<img src=x>']]}).page,'home');
  assert.equal(mergeProgress(gift,32),gift);
});

test('home follows completion flags, including resumed and out-of-order practice', () => {
  for (const locale of ['en', 'pt-BR']) {
    const offer = s => renderJourney(s, { locale }).exercise.match(/class="offer" data-action="([^"]+)"/)?.[1];
    for (const [mask, action, page] of [
      [0, 'gift', 'gift'], [1, 'send', 'send'], [3, 'try-invest', 'invest'],
      [7, 'try-recover', 'lesson'], [15, 'try-plan', 'plan'], [31, 'plan', 'plan'],
      [9, 'send', 'send'], [23, 'try-recover', 'lesson'],
    ]) {
      const state = mergeProgress(startJourney(), mask);
      assert.equal(offer(state), action);
      assert.equal(stepJourney(state, action).page, page);
    }
    const pending = play(startJourney(), 'send','reserve','home','invest','deposit','home');
    assert.equal(offer(pending), 'send');
    assert.equal(offer(play(pending, 'send', 'cancel')), 'invest');
  }
});

test('privacy covers activity and reservations, can be changed there and follows the user home', () => {
  for (const locale of ['en', 'pt-BR']) {
    const state = play(startJourney(),'gift','home','send','reserve','home','privacy','history');
    const html = s => renderJourney(s, { locale }).exercise;
    assert.doesNotMatch(html(state), /US\$|950|25,00/);
    assert.equal(html(state).match(/•••••/g).length, 3);
    const shown = stepJourney(state,'privacy');
    assert.match(html(shown), /US\$/);
    assert.equal(stepJourney(shown,'home').hidden, false);
  }
});

test('download groups open items and removes testing instructions for completed topics', () => {
  for (const locale of ['en','pt-BR']) for (const audience of ['individual','family','company']) {
    const mixed = play(startJourney(),'plan',audience,'answer-0-yes','answer-1-no','answer-2-unknown');
    const file = planText(mixed,locale);
    assert.match(file, /What to test|O que testar/);
    assert.match(file, /What to check|O que confirmar/);
    const done = planText(play(mixed,'answer-1-yes','answer-2-yes'),locale);
    assert.doesNotMatch(done, /What to test|O que testar|What to check|O que confirmar|Choose one|Escolha uma/);
    assert.match(done, /repeat the checks|repetir os testes/);
  }
});
