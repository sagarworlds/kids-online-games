import { test } from 'node:test';
import assert from 'node:assert/strict';

import { NinjaRound, TOTAL_PROBLEMS, START_SHIELDS } from '../../src/games/number-ninja/logic/round.js';
import { PRACTICE_LEVEL, planRound } from '../../src/games/number-ninja/logic/roundPlan.js';
import { LEVELS } from '../../src/games/number-ninja/logic/levels.js';
import { readMistakes } from '../../src/games/number-ninja/logic/mistakes.js';
import { problemKey } from '../../src/games/number-ninja/logic/problemGenerator.js';
import { createRng } from '../../src/engine/utils/random.js';

const TICK = 0.05;

/** Plays a whole round perfectly and returns the sums in the order their stars came out (the boss included). */
function sumsOf(round) {
  const seen = [];
  for (let i = 0; i < 40_000 && !round.finished; i++) {
    round.update(TICK);
    const star = round.problems[0];
    if (!star) continue;
    seen.push(`${problemKey(star)}${star.then ? `${star.then.op}${star.then.n}` : ''}`);
    round.submit(star.answer);
  }
  assert.ok(round.finished, 'the round should end');
  return seen;
}

const daily = (day, levelId, seed, lanes = 5) => new NinjaRound({
  ...planRound({ kind: 'daily', levelId, ops: ['+'], rng: createRng(seed), day }), lanes,
});

test('the ordinary round is made from the chosen sums, with a boss at the end', () => {
  const rng = createRng(3);
  const plan = planRound({ levelId: 'medium', ops: ['x'], rng });
  assert.deepEqual(plan, { levelId: 'medium', ops: ['x'], rng, boss: true });
  assert.deepEqual(planRound({ kind: 'stars', levelId: 'medium', ops: ['x'], rng }), plan);
});

test('the daily challenge is the same sums all day, however the screen is shaped and whatever the visit', () => {
  const day = '2026-12-22';
  const first = sumsOf(daily(day, 'easy', 1, 5));
  assert.equal(first.length, TOTAL_PROBLEMS + 1, 'twenty stars and the boss');
  assert.deepEqual(sumsOf(daily(day, 'easy', 999, 3)), first, 'the visit’s own randomness and the number of lanes change nothing');
  assert.notDeepEqual(sumsOf(daily('2026-12-23', 'easy', 1)), first, 'tomorrow is different');
  assert.notDeepEqual(sumsOf(daily(day, 'medium', 1)), first, 'and so is another level');
});

test('the daily challenge uses every kind of sum its level has, whatever is picked on the menu', () => {
  for (const levelId of ['easy', 'medium', 'hard']) {
    const plan = planRound({ kind: 'daily', levelId, ops: ['+'], rng: createRng(1), day: '2026-12-22' });
    assert.deepEqual(plan.ops, LEVELS[levelId].ops, levelId);
    assert.equal(plan.boss, true);
  }
});

test('the daily challenge needs the day, practice needs sums, and an unknown kind is refused', () => {
  const rng = createRng(1);
  assert.throws(() => planRound({ kind: 'daily', levelId: 'easy', ops: ['+'], rng }), { code: 'NO_DAY' });
  assert.throws(() => planRound({ kind: 'practice', rng }), { code: 'NOTHING_TO_PRACTISE' });
  assert.throws(() => planRound({ kind: 'sleep', levelId: 'easy', ops: ['+'], rng }), { code: 'UNKNOWN_ROUND_KIND' });
});

const missed = () => readMistakes([{ a: 7, b: 8, op: 'x' }, { a: 9, b: 4, op: '-' }, { a: 12, b: 3, op: '/' }]);

test('practice plays each missed sum once, one star at a time, slowly, without a boss', () => {
  const plan = planRound({ kind: 'practice', rng: createRng(5), sums: missed() });
  assert.equal(plan.boss, undefined);
  assert.equal(plan.totalProblems, 3);
  assert.equal(plan.level, PRACTICE_LEVEL);
  assert.equal(PRACTICE_LEVEL.maxOnScreen, 1);
  assert.ok(PRACTICE_LEVEL.fallTime.start > LEVELS.easy.fallTime.start, 'slower than the easiest level');

  const round = new NinjaRound({ ...plan });
  const seen = sumsOf(round);
  assert.deepEqual(seen.sort(), missed().map(problemKey).sort());
  assert.equal(round.results().correct, 3);
  assert.equal(round.results().boss, null);
});

test('in practice a star that lands costs no shield, and the round ends when every sum has come out', () => {
  const round = new NinjaRound({ ...planRound({ kind: 'practice', rng: createRng(5), sums: missed() }) });
  let landed = 0;
  for (let i = 0; i < 40_000 && !round.finished; i++) {
    for (const event of round.update(TICK)) if (event.type === 'landed') landed += 1;
    assert.equal(round.problems.length <= 1, true, 'never more than one star');
  }
  assert.equal(landed, 3);
  assert.equal(round.shields, START_SHIELDS);
  assert.equal(round.endReason, 'complete');
});

test('an ordinary round still loses a shield for every star that lands', () => {
  const round = new NinjaRound({ levelId: 'easy', ops: ['+'], rng: createRng(2) });
  for (let i = 0; i < 40_000 && !round.finished; i++) round.update(TICK);
  assert.equal(round.shields, 0);
  assert.equal(round.endReason, 'shields');
});
