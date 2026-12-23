import { test } from 'node:test';
import assert from 'node:assert/strict';

import { Duel } from '../../src/games/times-table-racing/logic/duel.js';
import { Race } from '../../src/games/times-table-racing/logic/race.js';
import { correctValue } from '../../src/games/times-table-racing/logic/facts.js';
import { createRaceClock, COUNTDOWN_SECONDS, FINISH_SECONDS } from '../../src/games/times-table-racing/logic/raceClock.js';
import { createCarMotion, createScenery } from '../../src/games/times-table-racing/logic/carMotion.js';
import { CAR_COLOURS, rivalCar } from '../../src/games/times-table-racing/logic/cars.js';
import { createRng } from '../../src/engine/utils/random.js';

const right = (racer) => correctValue(racer.question);

// ---- the duel ----------------------------------------------------------------------

test('both players answer four choices, on Hard too', () => {
  for (const levelId of ['easy', 'medium', 'hard']) {
    const duel = new Duel({ levelId, rng: createRng(3) });
    for (const player of [0, 1]) {
      const racer = duel.racer(player);
      assert.equal(racer.options.length, 4, levelId);
      assert.ok(racer.options.includes(right(racer)), `${levelId}: the answer is one of them`);
    }
  }
});

test('a race on Hard still asks for typing unless it is told otherwise', () => {
  assert.equal(new Race({ levelId: 'hard', rng: createRng(1) }).options, null);
  assert.equal(new Race({ levelId: 'hard', rng: createRng(1), mode: 'choice' }).options.length, 4);
});

test('each player has their own race: one answering does not move the other', () => {
  const duel = new Duel({ levelId: 'easy', tables: [5], rng: createRng(7) });
  duel.answer(0, right(duel.racer(0)), 100);
  assert.equal(duel.racer(0).correct, 1);
  assert.equal(duel.racer(1).correct, 0);
  const wrong = duel.racer(1).options.find((value) => value !== right(duel.racer(1)));
  assert.equal(duel.answer(1, wrong, 200).kind, 'wrong');
  assert.equal(duel.racer(1).wrong, 1);
  assert.equal(duel.racer(0).wrong, 0);
  assert.equal(duel.winner, null);
});

test('the first across the line wins, and the race is over for both', () => {
  const duel = new Duel({ levelId: 'medium', rng: createRng(11), length: 3 });
  for (let i = 0; i < 2; i += 1) duel.answer(0, right(duel.racer(0)), 100 * i);
  for (let i = 0; i < 2; i += 1) duel.answer(1, right(duel.racer(1)), 100 * i);
  assert.equal(duel.winner, null);
  const last = duel.answer(1, right(duel.racer(1)), 500);
  assert.equal(last.finished, true);
  assert.equal(duel.winner, 1);
  assert.throws(() => duel.answer(0, right(duel.racer(0)), 600), { code: 'RACE_FINISHED' });
  assert.equal(duel.racer(0).correct, 2, 'the answer that came too late does not count');
});

test('there are only two players', () => {
  const duel = new Duel({ levelId: 'easy', rng: createRng(1) });
  for (const player of [2, -1]) assert.throws(() => duel.racer(player), { code: 'UNKNOWN_PLAYER' });
  assert.throws(() => duel.answer(2, 4, 0), { code: 'UNKNOWN_PLAYER' });
});

test('the second car is never the colour of the first', () => {
  for (const car of CAR_COLOURS) assert.notEqual(rivalCar(car).id, car.id, car.id);
  assert.equal(rivalCar(CAR_COLOURS[0]).id, 'blue');
  assert.equal(rivalCar(CAR_COLOURS[1]).id, 'red');
});

// ---- the clock ---------------------------------------------------------------------

test('the clock counts "Ready, set, go" before it starts, then runs', () => {
  const clock = createRaceClock();
  const words = [];
  let change = null;
  let waited = 0;
  while (change !== 'go') {
    words.push(clock.banner);
    assert.equal(clock.racing, false);
    change = clock.tick(0.1);
    waited += 0.1;
  }
  assert.deepEqual([...new Set(words)], ['Ready…', 'Set…', 'Go!']);
  assert.ok(Math.abs(waited - COUNTDOWN_SECONDS) < 0.15, `about ${COUNTDOWN_SECONDS} s, not ${waited}`);
  assert.equal(clock.banner, null);
  assert.equal(clock.elapsedMs, 0, 'the countdown is not part of the race');
  clock.tick(0.5);
  clock.tick(0.25);
  assert.equal(Math.round(clock.elapsedMs), 750);
});

test('nothing moves while paused, and a finished race cannot be paused', () => {
  const clock = createRaceClock();
  assert.equal(clock.setPaused(true), true, 'the countdown can be paused');
  assert.equal(clock.setPaused(true), false, 'already paused');
  assert.equal(clock.tick(60), null);
  assert.equal(clock.countingDown, true);
  clock.setPaused(false);
  assert.equal(clock.tick(COUNTDOWN_SECONDS), 'go');
  clock.setPaused(true);
  clock.tick(60);
  assert.equal(clock.elapsedMs, 0);
  clock.setPaused(false);
  clock.finish();
  assert.equal(clock.setPaused(true), false);
  assert.equal(clock.tick(FINISH_SECONDS / 2), null);
  assert.equal(clock.done, false);
  assert.equal(clock.tick(FINISH_SECONDS / 2), 'over');
  assert.equal(clock.done, true);
  assert.equal(clock.tick(1), null);
});

test('a race cannot be finished before it has started', () => {
  assert.throws(() => createRaceClock().finish(), { code: 'ILLEGAL_TRANSITION' });
});

// ---- the cars as drawn -------------------------------------------------------------

test('a car glides forwards only, with a push and a wobble that fade', () => {
  const car = createCarMotion();
  const first = car.move(0.1, 0.5);
  assert.ok(first > 0 && car.shown === first && car.shown < 0.5);
  assert.equal(car.move(0.1, 0), 0, 'never backwards');
  assert.equal(car.shown, first);
  car.kick();
  car.shake();
  car.move(0.25, 0.5);
  assert.equal(car.boost, 0.5);
  assert.ok(car.wobble > 0.7 && car.wobble < 0.8);
  car.move(2, 0.5);
  assert.equal(car.boost, 0);
  assert.equal(car.wobble, 0);
});

test('the scenery moves faster with a faster car, and not at all with reduced motion', () => {
  const slow = createScenery(false);
  const fast = createScenery(false);
  slow.advance(0.1, 0);
  fast.advance(0.1, 0.05);
  assert.ok(fast.scroll > slow.scroll && fast.wheel > slow.wheel && slow.scroll > 0);
  const still = createScenery(true);
  still.advance(1, 0.5);
  assert.deepEqual([still.scroll, still.wheel], [0, 0]);
});
