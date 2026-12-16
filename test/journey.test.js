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
