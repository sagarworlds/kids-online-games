import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_MISTAKES, forSaving, practiseLabel, readMistakes, toSum, withMistake, withoutMistake,
} from '../../src/games/number-ninja/logic/mistakes.js';

const sum = (a, op, b) => ({ a, b, op });

test('a saved sum gets its answer worked out again, whatever the save says', () => {
  assert.deepEqual(toSum({ a: 7, b: 8, op: 'x', answer: 1 }), { a: 7, b: 8, op: 'x', answer: 56 });
  assert.equal(toSum(sum(9, '+', 4)).answer, 13);
  assert.equal(toSum(sum(9, '-', 4)).answer, 5);
  assert.equal(toSum(sum(12, '/', 4)).answer, 3);
});

test('anything that is not a sum this game could make is left out', () => {
  const bad = [
    null, 7, 'x', [], {},
    sum(1, '^', 2), sum(1, 'toString', 2), sum(1.5, '+', 2), sum(-1, '+', 2), sum('3', '+', 2),
    sum(501, '+', 2), sum(3, '-', 9), sum(9, '/', 0), sum(9, '/', 2), sum(500, 'x', 500),
  ];
  for (const entry of bad) assert.equal(toSum(entry), null, JSON.stringify(entry));
});

test('a damaged save reads as an empty list, and bad or repeated entries are dropped', () => {
  for (const saved of [undefined, null, 'oops', 42, { a: 1 }]) assert.deepEqual(readMistakes(saved), []);
  const read = readMistakes([sum(2, '+', 2), null, sum(2, '+', 2), sum(3, '?', 1), sum(5, '-', 1)]);
  assert.deepEqual(read.map((s) => `${s.a}${s.op}${s.b}`), ['2+2', '5-1']);
});

test('the list keeps the newest sums first, each once, and no more than its limit', () => {
  let list = [];
  for (let i = 1; i <= MAX_MISTAKES + 5; i++) list = withMistake(list, sum(i, '+', 1));
  assert.equal(list.length, MAX_MISTAKES);
  assert.equal(list[0].a, MAX_MISTAKES + 5, 'the newest is first');
  // Missing one that is already listed moves it to the front without repeating it.
  list = withMistake(list, sum(MAX_MISTAKES, '+', 1));
  assert.equal(list.length, MAX_MISTAKES);
  assert.equal(list[0].a, MAX_MISTAKES);
  assert.equal(list.filter((s) => s.a === MAX_MISTAKES).length, 1);
  // A sum that cannot be practised changes nothing.
  assert.deepEqual(withMistake(list, sum(1, '?', 1)), list);
});

test('an answered sum is taken off, and only the sum itself is saved', () => {
  const list = readMistakes([sum(6, 'x', 7), sum(9, '-', 3)]);
  assert.deepEqual(withoutMistake(list, sum(6, 'x', 7)).map((s) => s.a), [9]);
  assert.deepEqual(forSaving(list), [sum(6, 'x', 7), sum(9, '-', 3)]);
});

test('the practice button says how many sums there are', () => {
  assert.equal(practiseLabel(1), 'Practise 1 missed sum');
  assert.equal(practiseLabel(12), 'Practise 12 missed sums');
});
