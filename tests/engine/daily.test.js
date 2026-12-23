import { test } from 'node:test';
import assert from 'node:assert/strict';

import { dayKey, isDayKey, seedFromText } from '../../src/engine/utils/daily.js';
import { GameError } from '../../src/engine/utils/errors.js';

/** Every day of 2026 and 2027, as keys. */
function twoYears() {
  const days = [];
  for (let offset = 0; offset < 730; offset += 1) days.push(dayKey(new Date(2026, 0, 1 + offset)));
  return days;
}

test('a day is written as the local calendar day, year-month-day, with the zeros', () => {
  // Built from local parts, so the answers are the same in every time zone.
  assert.equal(dayKey(new Date(2026, 0, 5, 0, 0)), '2026-01-05');
  assert.equal(dayKey(new Date(2028, 1, 29, 23, 59, 59)), '2028-02-29', 'a leap day, a second before midnight');
  assert.equal(dayKey(new Date(2027, 0, 1, 0, 0)), '2027-01-01', 'the first moment of a day is that day');
  assert.match(dayKey(), /^\d{4}-\d{2}-\d{2}$/, 'by default, today');
});

test('an invalid date has no day, and says so', () => {
  for (const bad of [new Date('nope'), '2026-01-05', 1767571200000, null]) {
    assert.throws(() => dayKey(bad), (error) => error instanceof GameError && error.code === 'BAD_DATE', String(bad));
  }
});

test('only a real calendar day written as YYYY-MM-DD is a day key', () => {
  for (const good of ['2026-01-05', '2028-02-29', '2026-12-31']) assert.equal(isDayKey(good), true, good);
  for (const bad of ['2026-02-29', '2026-02-30', '2026-13-01', '2026-00-10', '2026-04-31', '2026-1-5', '2026/01/05', '2026-01-05 ',
    '2026-01-05T00:00:00', '', null, undefined, 20260105, {}]) {
    assert.equal(isDayKey(bad), false, String(bad));
  }
  assert.ok(twoYears().every(isDayKey), 'every day dayKey writes is one');
});

test('a seed from text is always the same whole number from 0 to 2^32 - 1', () => {
  // Fixed values (FNV-1a): a change here would change every child's round of the day.
  assert.equal(seedFromText(''), 2166136261);
  assert.equal(seedFromText('a'), 3826002220);
  for (const day of twoYears()) {
    const seed = seedFromText(day);
    assert.ok(Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32, `${day}: ${seed}`);
  }
});

test('two years of days, and everything kept apart on one day, get seeds of their own', () => {
  const days = twoYears();
  assert.equal(new Set(days.map((day) => seedFromText(`${day}:x`))).size, days.length);
  const keys = ['easy', 'medium', 'hard', 'spot-the-difference:easy', 'spot-the-difference:hard'];
  assert.equal(new Set(keys.map((key) => seedFromText(`2026-11-26:${key}`))).size, keys.length);
});
