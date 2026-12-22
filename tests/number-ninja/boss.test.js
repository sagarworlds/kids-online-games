import { test } from 'node:test';
import assert from 'node:assert/strict';

import { BOSS_POINTS, generateBoss } from '../../src/games/number-ninja/logic/boss.js';
import { NinjaRound } from '../../src/games/number-ninja/logic/round.js';
import { LEVELS, LEVEL_IDS } from '../../src/games/number-ninja/logic/levels.js';
import { hintFor, problemToSpeech, problemToText } from '../../src/games/number-ninja/logic/hints.js';
import { createRng } from '../../src/engine/utils/random.js';

const TICK = 0.05;
const apply = { '+': (x, y) => x + y, '-': (x, y) => x - y, x: (x, y) => x * y, '/': (x, y) => x / y };

/** Every non-empty choice of a level's kinds of sum. */
const choices = (ops) => Array.from({ length: 2 ** ops.length - 1 }, (_, mask) => ops.filter((_, i) => (mask + 1) & (1 << i)));

for (const levelId of LEVEL_IDS) {
  test(`${levelId}: a boss sum is whole, within the level's numbers, and made of the chosen kinds`, () => {
    const level = LEVELS[levelId];
    for (const ops of choices(level.ops)) {
      for (let seed = 1; seed <= 400; seed++) {
        const boss = generateBoss(levelId, ops, createRng(seed));
        const first = apply[boss.op](boss.a, boss.b);
        assert.ok(ops.includes(boss.op) && ops.includes(boss.then.op), `${problemToText(boss)} uses a kind that was not chosen from [${ops}]`);
        assert.equal(boss.answer, apply[boss.then.op](first, boss.then.n));
        assert.ok(Number.isInteger(boss.answer) && boss.answer >= 0 && boss.answer <= level.addSub.max, `${problemToText(boss)} = ${boss.answer}`);
        assert.ok(Number.isInteger(boss.then.n) && boss.then.n >= 1);
        if (boss.then.op === 'x') assert.ok(first <= level.factorMax && boss.then.n <= level.tables.max, problemToText(boss));
        if (boss.then.op === '/') assert.ok(boss.then.n <= level.tables.max && first % boss.then.n === 0, problemToText(boss));
      }
    }
  });
}

test('the words of a two-step sum put the brackets first', () => {
  const boss = { a: 3, b: 4, op: 'x', then: { op: '+', n: 5 }, answer: 17 };
  assert.equal(problemToText(boss), '(3 × 4) + 5');
  assert.equal(problemToSpeech(boss), '3 times 4, then plus 5');
  assert.equal(hintFor(boss), 'Do the brackets first: 3 × 4. Then + 5.');
});

/** A round with a boss, played up to the moment the boss is out. */
function roundAtBoss({ misses = 0, shields = 5 } = {}) {
  const round = new NinjaRound({ levelId: 'medium', ops: ['+', 'x'], rng: createRng(11), totalProblems: 3 + misses, shields, boss: true });
  let landed = 0;
  for (let i = 0; i < 4000 && !round.bossActive && !round.finished; i++) {
    round.update(TICK);
    const star = round.problems[0];
    if (star && !star.boss) {
      if (landed < misses) {
        if (round.update(30).some((e) => e.type === 'landed')) landed++;
      } else round.submit(star.answer);
    }
  }
  return round;
}

test('after the last star the boss comes out, slower, and the round waits for it', () => {
  const round = roundAtBoss();
  assert.equal(round.bossActive, true);
  assert.equal(round.finished, false);
  const [boss] = round.problems;
  assert.equal(boss.boss, true);
  assert.equal(boss.x, 0.5);
  assert.equal(boss.speed, 1 / (LEVELS.medium.fallTime.start * 2));
  assert.equal(round.resolved, 3, 'the boss is not one of the stars of the round');
});

test('beating the boss adds 50 points and ends the round, without touching the accuracy', () => {
  const round = roundAtBoss();
  const score = round.score;
  const [boss] = round.problems;
  assert.deepEqual(round.submit(boss.answer + 1).type, 'wrong');
  const second = round.submit(boss.answer + 2);
  assert.match(second.hint, /brackets first/);
  const result = round.submit(boss.answer);
  assert.equal(result.points, BOSS_POINTS);
  assert.equal(result.ended, true);
  assert.equal(round.score, score + BOSS_POINTS);
  const summary = round.results();
  assert.equal(summary.boss.outcome, 'beaten');
  assert.equal(summary.boss.answer, boss.answer);
  assert.equal(summary.accuracy, 1, 'wrong goes at the boss do not count');
  assert.equal(summary.endReason, 'complete');
});

test('a boss that lands costs no shield and the round still ends as complete', () => {
  const round = roundAtBoss();
  const events = round.update(100);
  assert.deepEqual(events.map((e) => e.type), ['landed', 'end']);
  assert.equal(events[0].problem.boss, true);
  assert.equal(round.shields, 5);
  const summary = round.results();
  assert.equal(summary.boss.outcome, 'missed');
  assert.equal(summary.missed, 0);
  assert.equal(summary.accuracy, 1);
  assert.equal(summary.endReason, 'complete');
});

test('the boss comes out even after a missed star, but not when the shields are gone', () => {
  const survived = roundAtBoss({ misses: 1, shields: 2 });
  assert.equal(survived.bossActive, true);
  assert.equal(survived.shields, 1);
  const broken = roundAtBoss({ misses: 1, shields: 1 });
  assert.equal(broken.finished, true);
  assert.equal(broken.endReason, 'shields');
  assert.equal(broken.results().boss, null);
});

test('an answer typed in the breath before the boss is ignored, not counted as wrong', () => {
  const round = new NinjaRound({ levelId: 'easy', ops: ['+'], rng: createRng(3), totalProblems: 1, boss: true });
  round.update(TICK);
  round.submit(round.problems[0].answer);
  assert.equal(round.bossActive, false);
  assert.equal(round.finished, false);
  assert.deepEqual(round.submit(999), { type: 'ignored' });
  assert.equal(round.wrong, 0);
});
