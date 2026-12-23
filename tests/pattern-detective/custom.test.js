import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  newDraft, startRange, gapRange, gapOf, tidy, draftProblem, draftItems, buildCustomPuzzle, placesIn,
  SHAPE_PLACES, NUMBER_PLACES, MAX_STEP, MAX_DOUBLING_START, UNIT_MAX, NUMBER_RULES,
} from '../../src/games/pattern-detective/logic/custom.js';
import { same, allDistinct } from '../../src/games/pattern-detective/logic/equality.js';
import { MAX_NUMBER } from '../../src/games/pattern-detective/logic/levels.js';
import { createRng } from '../../src/engine/utils/random.js';
import { followsSimpleRule } from './rules.js';

const A = { shape: 'circle', color: 'red' };
const B = { shape: 'square', color: 'blue' };
const C = { shape: 'star', color: 'green' };

const shapes = (unit, gap = null) => ({ kind: 'shapes', unit, gap });
const numbers = (rule, start, step, gap = null) => ({ kind: 'numbers', rule, start, step, gap });

test('a new pattern starts empty for shapes and as an easy adding one for numbers', () => {
  assert.deepEqual(newDraft('shapes'), { kind: 'shapes', unit: [], gap: null });
  assert.deepEqual(draftItems(newDraft('shapes')), []);
  assert.equal(draftProblem(newDraft('numbers')), null);
  assert.deepEqual(draftItems(newDraft('numbers')), [2, 5, 8, 11, 14]);
});

test('a shape pattern needs at least two shapes that are not all the same', () => {
  assert.match(draftProblem(shapes([])), /at least two/);
  assert.match(draftProblem(shapes([A])), /at least two/);
  assert.match(draftProblem(shapes([A, A])), /different/);
  assert.match(draftProblem(shapes([A, { ...A }, { ...A }])), /different/);
  assert.equal(draftProblem(shapes([A, B])), null);
  assert.equal(draftProblem(shapes([A, A, B])), null);
  assert.equal(draftProblem(shapes([A, { ...A, color: 'blue' }])), null, 'two colours of one shape are a pattern');
});

test('the preview is the part repeated, or the numbers of the rule', () => {
  assert.deepEqual(draftItems(shapes([A, B])), [A, B, A, B, A, B]);
  assert.deepEqual(draftItems(shapes([A, A, B])), [A, A, B, A, A, B]);
  assert.deepEqual(draftItems(numbers('add', 4, 4)), [4, 8, 12, 16, 20]);
  assert.deepEqual(draftItems(numbers('subtract', 50, 5)), [50, 45, 40, 35, 30]);
  assert.deepEqual(draftItems(numbers('double', 3, 1)), [3, 6, 12, 24, 48]);
  assert.equal(placesIn(shapes([])), SHAPE_PLACES);
  assert.equal(placesIn(numbers('add', 1, 1)), NUMBER_PLACES);
});

test('the hidden place is the last one unless another is chosen, and never one that hides the rule', () => {
  assert.equal(gapOf(shapes([A, B])), 5);
  assert.deepEqual(gapRange(shapes([A, B, C])), { min: 3, max: 5 }, 'a whole part stays in front of the gap');
  assert.equal(gapOf(shapes([A, B, C], 1)), 3, 'a place too early is moved on');
  assert.equal(gapOf(shapes([A, B], 2)), 2);
  assert.deepEqual(gapRange(numbers('add', 1, 1)), { min: 1, max: 4 });
  assert.deepEqual(gapRange(numbers('double', 1, 1)), { min: 2, max: 4 }, 'two numbers must show the doubling');
  assert.equal(gapOf(numbers('add', 1, 1, 9)), 4);
});

test('tidying keeps every number pattern within 0 to 200 and leaves shapes alone', () => {
  for (const rule of Object.keys(NUMBER_RULES)) {
    for (let step = 1; step <= MAX_STEP; step++) {
      for (const start of [-50, 0, 1, 7, 100, 199, 200, 999]) {
        const tidied = tidy(numbers(rule, start, step));
        const { min, max } = startRange(rule, tidied.step);
        assert.ok(tidied.start >= min && tidied.start <= max);
        assert.ok(draftItems(tidied).every((n) => Number.isInteger(n) && n >= 0 && n <= MAX_NUMBER), `${rule} ${tidied.start} by ${tidied.step}: ${draftItems(tidied)}`);
      }
    }
  }
  assert.equal(tidy(numbers('add', 5, 99)).step, MAX_STEP);
  assert.equal(tidy(numbers('add', 5, 0)).step, 1);
  assert.ok((MAX_DOUBLING_START + 1) * 2 ** (NUMBER_PLACES - 1) > MAX_NUMBER, 'the doubling limit is the largest that fits');
  const draft = shapes([A, B]);
  assert.equal(tidy(draft), draft);
});

test('every number pattern that can be made has one right answer, offered once among four different cards', () => {
  const rng = createRng(5);
  for (const rule of Object.keys(NUMBER_RULES)) {
    for (let step = 1; step <= (NUMBER_RULES[rule].hasStep ? MAX_STEP : 1); step++) {
      const { min, max } = startRange(rule, step);
      for (const start of new Set([min, min + 1, Math.floor((min + max) / 2), max - 1, max])) {
        const range = gapRange(numbers(rule, start, step));
        for (let gap = range.min; gap <= range.max; gap++) {
          const puzzle = buildCustomPuzzle(numbers(rule, start, step, gap), rng);
          assert.equal(puzzle.missingIndex, gap);
          assert.equal(puzzle.answer, puzzle.items[gap]);
          assert.deepEqual(puzzle.items, draftItems(numbers(rule, start, step)));
          assert.equal(puzzle.options.length, 4);
          assert.equal(new Set(puzzle.options).size, 4);
          assert.equal(puzzle.options.filter((o) => o === puzzle.answer).length, 1);
          assert.ok(puzzle.options.every((o) => Number.isInteger(o) && o >= 0 && o <= MAX_NUMBER));
          const fits = [];
          for (let v = 0; v <= MAX_NUMBER; v++) if (followsSimpleRule(puzzle.items.map((x, i) => (i === gap ? v : x)))) fits.push(v);
          assert.deepEqual(fits, [puzzle.answer], `${rule} ${puzzle.items} with ${gap} hidden fits ${fits}`);
        }
      }
    }
  }
});

test('every shape pattern that can be made has one right answer: only it makes the row repeat', () => {
  const rng = createRng(6);
  const tokens = [A, B, C];
  const units = tokens.flatMap((x) => tokens.flatMap((y) => [[x, y], ...tokens.map((z) => [x, y, z])]));
  const repeats = (row) => [2, UNIT_MAX].some((period) => row.every((item, i) => same(item, row[i % period])));
  let made = 0;
  for (const unit of units) {
    if (draftProblem(shapes(unit))) continue;
    const range = gapRange(shapes(unit));
    for (let gap = range.min; gap <= range.max; gap++) {
      const puzzle = buildCustomPuzzle(shapes(unit, gap), rng);
      assert.ok(same(puzzle.answer, puzzle.items[gap]));
      assert.equal(puzzle.options.length, 4);
      assert.ok(allDistinct(puzzle.options));
      assert.deepEqual(puzzle.hint.highlight, unit.map((_, i) => i), 'the hint circles the part the child made');
      const fits = tokens.filter((v) => repeats(puzzle.items.map((x, i) => (i === gap ? v : x))));
      assert.deepEqual(fits, [puzzle.answer], `${unit.map((t) => t.color)} with ${gap} hidden`);
      made += 1;
    }
  }
  assert.ok(made > 60, `checked ${made}`);
});

test('a made number case is explained and hinted like a generated one', () => {
  const rng = createRng(7);
  assert.equal(buildCustomPuzzle(numbers('add', 4, 4), rng).ruleText, 'Add 4 each time (+4).');
  assert.equal(buildCustomPuzzle(numbers('subtract', 50, 5), rng).ruleText, 'Take away 5 each time (−5).');
  assert.equal(buildCustomPuzzle(numbers('double', 3, 1), rng).ruleText, 'Double the number each time (×2).');
  assert.deepEqual(buildCustomPuzzle(numbers('add', 4, 4), rng).hint.between, ['+4', '+4', '+4', null]);
  assert.deepEqual(buildCustomPuzzle(numbers('double', 3, 1, 2), rng).hint.between, ['×2', null, null, '×2']);
});

test('a pattern that is not ready cannot be turned into a case', () => {
  assert.throws(() => buildCustomPuzzle(shapes([A]), createRng(1)), (error) => error.code === 'BAD_PATTERN' && /at least two/.test(error.message));
});
