import { test } from 'node:test';
import assert from 'node:assert/strict';

import { bestOn, dailySeed, dayKey, withScore } from '../../src/games/number-ninja/logic/daily.js';

test('the day is the date on the device, not UTC', () => {
  // Built from local parts, so the answer is the same in every time zone.
  assert.equal(dayKey(new Date(2026, 0, 5, 0, 0)), '2026-01-05');
  assert.equal(dayKey(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
});

test('each day and level has its own seed, and it is always the same', () => {
  const seed = dailySeed('2026-12-22', 'easy');
  assert.equal(seed, dailySeed('2026-12-22', 'easy'));
  assert.ok(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32);
  assert.notEqual(seed, dailySeed('2026-12-23', 'easy'));
  assert.notEqual(seed, dailySeed('2026-12-22', 'medium'));
});

test('the seeds are the ones children have already played: a change here would change the day\'s sums', () => {
  assert.deepEqual(['easy', 'medium', 'hard'].map((level) => dailySeed('2026-12-22', level)), [3133478712, 4205679357, 489558647]);
});

test('a score is only a best when it is for that day and level', () => {
  const saved = { day: '2026-12-22', best: { easy: 120, medium: -3, hard: 'lots' } };
  assert.equal(bestOn(saved, '2026-12-22', 'easy'), 120);
  assert.equal(bestOn(saved, '2026-12-23', 'easy'), null, 'yesterday does not count');
  assert.equal(bestOn(saved, '2026-12-22', 'medium'), null, 'a damaged score does not count');
  assert.equal(bestOn(saved, '2026-12-22', 'hard'), null);
  for (const damaged of [undefined, null, 'x', 5, {}, { day: '2026-12-22' }]) assert.equal(bestOn(damaged, '2026-12-22', 'easy'), null);
});

test('a better score is kept, a worse one is not, and other levels keep theirs', () => {
  const day = '2026-12-22';
  const first = withScore(undefined, day, 'easy', 100);
  assert.deepEqual(first, { record: { day, best: { easy: 100 } }, improved: true });
  const worse = withScore(first.record, day, 'easy', 60);
  assert.deepEqual(worse, { record: { day, best: { easy: 100 } }, improved: false });
  const equal = withScore(first.record, day, 'easy', 100);
  assert.equal(equal.improved, false, 'matching the best is not a new best');
  const better = withScore(first.record, day, 'easy', 140);
  assert.deepEqual(better, { record: { day, best: { easy: 140 } }, improved: true });
  const otherLevel = withScore(better.record, day, 'hard', 30);
  assert.deepEqual(otherLevel.record, { day, best: { easy: 140, hard: 30 } });
});

test('a new day starts the bests again, and a score of nothing still counts as played', () => {
  const { record } = withScore({ day: '2026-12-21', best: { easy: 500, hard: 90 } }, '2026-12-22', 'easy', 0);
  assert.deepEqual(record, { day: '2026-12-22', best: { easy: 0 } });
  assert.equal(bestOn(record, '2026-12-22', 'easy'), 0);
});
