import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { parseAmount } from '../../src/games/shop-keeper/logic/amount.js';
import { validateCurrency } from '../../src/games/shop-keeper/logic/currency.js';
import { validateItems } from '../../src/games/shop-keeper/logic/items.js';
import {
  basketTotal, cheapestPicks, generateTrip, generateTrips, shoppingStarsKey, spacedPrices, startShopping, submitBasket, submitLeft, tripStatus,
} from '../../src/games/shop-keeper/logic/shopping.js';
import { MAX_BASKET_RETRIES, MAX_LEFT_TRIES, SHOPPING_LEVELS, TRIPS_PER_ROUND, getShoppingLevel } from '../../src/games/shop-keeper/logic/shoppingLevels.js';
import { cheapestMessage, leftMessage, missingMessage, overMessage } from '../../src/games/shop-keeper/logic/shoppingMessages.js';
import { createRng } from '../../src/engine/utils/random.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../../src/games/shop-keeper/data/${name}`, import.meta.url), 'utf8'));
const inr = validateCurrency(read('currency.inr.json'));
const items = validateItems(read('items.json'));
const throwsCode = (fn, code) => assert.throws(fn, (error) => error.code === code, `expected ${code}`);
const sumOf = (trip, choose) => trip.lines.reduce((total, line) => total + choose(line.prices) * line.quantity, 0);

/** Pencil at ₹14 or ₹6, two bananas at ₹8 or ₹15 each, and ₹30 to spend: the cheapest costs 22, the dearest 44. */
const trip = () => ({
  lines: [{ name: 'Pencil', icon: '✏️', quantity: 1, prices: [14, 6] }, { name: 'Banana', icon: '🍌', quantity: 2, prices: [8, 15] }],
  budget: 30,
});

// ---- making trips ------------------------------------------------------------------------

test('prices are spaced at least the gap apart, stay in the range, and every such set can come up', () => {
  const rng = createRng(3);
  const seen = new Set();
  for (let i = 0; i < 400; i++) {
    const prices = spacedPrices(2, 1, 5, 3, rng);
    assert.equal(prices.length, 2);
    assert.ok(prices[0] >= 1 && prices[1] <= 5 && prices[1] - prices[0] >= 3, `${prices}`);
    seen.add(prices.join(' '));
  }
  assert.deepEqual([...seen].sort(), ['1 4', '1 5', '2 5']);
  assert.equal(spacedPrices(3, 1, 5, 3, rng), null, 'three prices 3 apart need a range of 7');
  assert.deepEqual(spacedPrices(3, 1, 7, 3, rng), [1, 4, 7], 'and fit in one of exactly 7');
});

for (const levelId of Object.keys(SHOPPING_LEVELS)) {
  test(`${levelId}: 1000 trips can each be done with the cheapest tags and cannot be done with the dearest`, () => {
    const level = getShoppingLevel(levelId);
    const rng = createRng(11);
    for (let i = 0; i < 1000; i++) {
      const made = generateTrip(levelId, rng, { items });
      assert.equal(made.lines.length, level.lines);
      assert.equal(new Set(made.lines.map((line) => line.name)).size, level.lines, 'different things');
      assert.equal(made.lines.filter((line) => line.quantity > 1).length, level.doubledLines);
      for (const line of made.lines) {
        assert.ok([1, 2, 3].includes(line.quantity), `quantity ${line.quantity}`);
        const item = items.find((it) => it.name === line.name);
        assert.equal(line.icon, item.icon);
        assert.equal(line.prices.length, level.options);
        const rising = [...line.prices].sort((a, b) => a - b);
        assert.ok(rising[0] >= Math.max(item.min, level.priceMin) && rising.at(-1) <= Math.min(item.max, level.priceMax), `${line.name}: ${rising}`);
        assert.ok(rising.every((price, j) => j === 0 || price - rising[j - 1] >= level.priceGap), `${line.name}: ${rising}`);
      }
      const cheapest = sumOf(made, (prices) => Math.min(...prices));
      const dearest = sumOf(made, (prices) => Math.max(...prices));
      assert.equal(made.budget % level.budgetStep, 0);
      assert.ok(cheapest <= made.budget && made.budget <= (cheapest + dearest) / 2 && made.budget < dearest, `${cheapest} ${made.budget} ${dearest}`);
      assert.equal(basketTotal(made, cheapestPicks(made)), cheapest);
    }
  });
}

test('the cheapest tag is not always the first one on the shelf', () => {
  const rng = createRng(7);
  const firstIsCheapest = Array.from({ length: 200 }, () => generateTrip('easy', rng, { items }).lines[0])
    .filter((line) => line.prices[0] === Math.min(...line.prices)).length;
  assert.ok(firstIsCheapest > 60 && firstIsCheapest < 140, `${firstIsCheapest} of 200`);
});

test('a level, a count or an item list that cannot work is an error with the details, not a half-made trip', () => {
  const rng = createRng(1);
  throwsCode(() => generateTrip('expert', rng, { items }), 'UNKNOWN_LEVEL');
  throwsCode(() => generateTrips('easy', 0, rng, { items }), 'BAD_COUNT');
  // Every item costs the same, so no item can have two price tags.
  throwsCode(() => generateTrip('easy', rng, { items: [{ name: 'A', icon: 'a', min: 5, max: 5 }, { name: 'B', icon: 'b', min: 5, max: 5 }] }), 'SHOPPING_GENERATION_FAILED');
  assert.equal(generateTrips('hard', TRIPS_PER_ROUND, rng, { items }).length, 5);
});

// ---- paying and counting what is left -----------------------------------------------------

test('the basket total counts how many of each, and leaves out what is not chosen yet', () => {
  assert.equal(basketTotal(trip(), [null, null]), 0);
  assert.equal(basketTotal(trip(), [0, null]), 14);
  assert.equal(basketTotal(trip(), [1, 0]), 6 + 8 * 2);
  assert.equal(basketTotal(trip(), [0, 1]), 14 + 15 * 2);
  throwsCode(() => basketTotal(trip(), [2, 0]), 'BAD_PICK');
});

test('paying without a tag for everything names what is missing and uses no try', () => {
  const start = startShopping(trip());
  const result = submitBasket(start, [null, 0]);
  assert.equal(result.kind, 'incomplete');
  assert.deepEqual(result.missing, ['Pencil']);
  assert.equal(result.state, start);
});

test('a basket that costs too much says by how much, and the third one is swapped for the cheapest', () => {
  let state = startShopping(trip());
  for (let i = 1; i <= MAX_BASKET_RETRIES; i++) {
    const result = submitBasket(state, [0, 1]);
    assert.equal(result.kind, 'over');
    assert.equal(result.over, 44 - 30);
    assert.equal(result.state.basketWrong, i);
    state = result.state;
  }
  const last = submitBasket(state, [0, 1]);
  assert.equal(last.kind, 'revealed');
  assert.deepEqual(last.picks, [1, 0], 'the cheapest of each');
  assert.equal(last.state.spent, 22);
  assert.equal(last.state.phase, 'left');
  assert.equal(last.state.revealedBasket, true);
});

test('a basket that fits, even to the last rupee, is paid for and the money left comes next', () => {
  const exact = { ...trip(), budget: 22 };
  const result = submitBasket(startShopping(exact), [1, 0]);
  assert.equal(result.kind, 'paid');
  assert.equal(result.state.spent, 22);
  assert.equal(result.state.phase, 'left');
  assert.equal(submitLeft(result.state, '0').kind, 'right', 'nothing is left');
});

test('the money left: a slip costs nothing, a wrong one counts, and the third shows it', () => {
  let state = submitBasket(startShopping(trip()), [1, 0]).state;
  for (const slip of ['', ' ', 'eight', '-8', '1.5']) {
    const result = submitLeft(state, slip);
    assert.equal(result.kind, 'invalid', JSON.stringify(slip));
    assert.equal(result.state, state);
  }
  for (let i = 1; i < MAX_LEFT_TRIES; i++) {
    const result = submitLeft(state, '10');
    assert.equal(result.kind, 'wrong');
    assert.equal(result.wrongCount, i);
    state = result.state;
  }
  const last = submitLeft(state, '10');
  assert.equal(last.kind, 'revealed');
  assert.equal(last.left, 8);
  assert.equal(last.state.phase, 'done');
  throwsCode(() => submitLeft(last.state, '8'), 'WRONG_PHASE');
  throwsCode(() => submitBasket(last.state, [1, 0]), 'WRONG_PHASE');
});

test('a trip counts as right first time, right after a retry, or not right when an answer had to be shown', () => {
  const paid = submitBasket(startShopping(trip()), [1, 0]).state;
  assert.equal(tripStatus(submitLeft(paid, ' 8 ').state), 'first');
  assert.equal(tripStatus(submitLeft(submitLeft(paid, '9').state, '8').state), 'retry');
  const swapped = submitBasket(submitBasket(startShopping(trip()), [0, 1]).state, [1, 0]).state;
  assert.equal(tripStatus(submitLeft(swapped, '8').state), 'retry', 'a basket that was too dear counts too');

  let shown = startShopping(trip());
  for (let i = 0; i <= MAX_BASKET_RETRIES; i++) shown = submitBasket(shown, [0, 1]).state;
  assert.equal(tripStatus(submitLeft(shown, '8').state), 'failed', 'the basket was shown');
  let missed = paid;
  for (let i = 0; i < MAX_LEFT_TRIES; i++) missed = submitLeft(missed, '1').state;
  assert.equal(tripStatus(missed), 'failed', 'the money left was shown');
  throwsCode(() => tripStatus(paid), 'WRONG_PHASE');
});

// ---- words and keys -----------------------------------------------------------------------

test('the shop says what is missing, how much too much, and how to work out what is left', () => {
  assert.equal(missingMessage(['Kite']), 'Pick a price tag for Kite first.');
  assert.equal(missingMessage(['Kite', 'Pencil']), 'Pick a price tag for Kite and Pencil first.');
  assert.equal(missingMessage(['Kite', 'Pencil', 'Apple']), 'Pick a price tag for Kite, Pencil and Apple first.');
  assert.equal(overMessage(7, inr), 'That is ₹7 more than you have. Swap something for a cheaper one.');
  assert.equal(cheapestMessage(22, inr), 'Still too much. The cheapest of each costs ₹22, so that is what you bought.');
  const money = { budget: 30, spent: 22 };
  assert.equal(leftMessage({ kind: 'right', left: 8 }, money, inr), 'Yes! ₹8 is left. Well counted!');
  assert.equal(leftMessage({ kind: 'wrong', left: 8, wrongCount: 1 }, money, inr), 'Not quite. Take what you spent away from what you had.');
  assert.equal(leftMessage({ kind: 'wrong', left: 8, wrongCount: 2 }, money, inr), 'Not quite. You had ₹30 and spent ₹22. Count up from ₹22 to ₹30.');
  assert.equal(leftMessage({ kind: 'revealed', left: 8 }, money, inr), '₹30 take away ₹22 leaves ₹8.');
});

test('shopping stars are kept under their own keys', () => {
  assert.deepEqual(['easy', 'medium', 'hard'].map(shoppingStarsKey), ['shop-easy', 'shop-medium', 'shop-hard']);
});

test('a typed amount is up to six digits, spaces around allowed, and nothing else', () => {
  assert.equal(parseAmount(' 85 '), 85);
  assert.equal(parseAmount(0), 0);
  assert.equal(parseAmount('000012'), 12);
  for (const typed of ['', '1234567', '8 5', '-1', '1e3', '₹5', null, undefined, {}]) assert.equal(parseAmount(typed), null, String(typed));
});
