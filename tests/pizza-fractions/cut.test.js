import { test } from 'node:test';
import assert from 'node:assert/strict';

import { slicesFor } from '../../src/games/pizza-fractions/logic/fraction.js';
import { emptyPizza } from '../../src/games/pizza-fractions/logic/pizza.js';
import { generateOrder } from '../../src/games/pizza-fractions/logic/orderGenerator.js';
import { checkOrder, hintFor, offSlices, sameAmountNote } from '../../src/games/pizza-fractions/logic/orderChecker.js';
import { newAttempt, serve } from '../../src/games/pizza-fractions/logic/counter.js';
import { starsKey } from '../../src/games/pizza-fractions/logic/scoring.js';
import { LEVELS, LEVEL_IDS } from '../../src/games/pizza-fractions/logic/levels.js';
import { TOPPINGS } from '../../src/games/pizza-fractions/logic/toppings.js';
import { createRng } from '../../src/engine/utils/random.js';

const label = (id) => TOPPINGS.find((t) => t.id === id).label;
/** An order for the given `[topping, num, den]` lines, written for a pizza of `slices`. */
const order = (slices, ...lines) => ({ id: 1, customer: 'Asha', slices, lines: lines.map(([topping, num, den]) => ({ topping, amount: { num, den } })) });
/** A pizza cut into `cut`, with each `[topping, count]` on the next `count` slices. */
function pizza(cut, ...fill) {
  const slices = fill.flatMap(([topping, count]) => Array(count).fill(topping));
  return emptyPizza(cut).map((_, i) => slices[i] ?? null);
}

test('any cut that makes the fraction is right, not only the one the order was written for', () => {
  const third = order(6, ['olive', 1, 3]);
  for (const [cut, count] of [[3, 1], [6, 2], [12, 4]]) {
    assert.equal(checkOrder(third, pizza(cut, ['olive', count])).ok, true, `${count} of ${cut} is a third`);
  }
  assert.equal(checkOrder(third, pizza(12, ['olive', 3])).ok, false, '3 of 12 is a quarter');
  assert.equal(serve(newAttempt(third), pizza(12, ['olive', 4])).status, 'first', 'another cut is still right first time');
});

test('a cut that cannot make a line is wrong, says which cuts can, and points at no slice', () => {
  const third = order(6, ['olive', 1, 3]);
  const quarters = pizza(4, ['olive', 1]);
  const result = checkOrder(third, quarters);
  assert.equal(result.ok, false);
  assert.equal(result.perLine[0].needed, null);
  assert.equal(hintFor(result, label), '4 equal slices cannot make 1/3. Pick a number of slices that 3 goes into.');
  assert.deepEqual(offSlices(third, quarters), [], 'no single slice is to blame');

  const twoSixths = order(6, ['olive', 2, 6]);
  assert.equal(hintFor(checkOrder(twoSixths, pizza(8, ['olive', 2])), label), '8 equal slices cannot make 2/6 (that is 1/3). Pick a number of slices that 3 goes into.');
});

test('the line that cannot be cut is named before a line that is only topped wrong', () => {
  const both = order(8, ['olive', 1, 2], ['mushroom', 1, 4]);
  const result = checkOrder(both, pizza(6, ['olive', 1], ['mushroom', 1]));
  assert.match(hintFor(result, label), /^6 equal slices cannot make 1\/4\./);
});

test('sameAmountNote says what the slices amount to, only when the cut is not the one the fraction is written with', () => {
  const note = (wanted, cut, ...fill) => sameAmountNote(checkOrder(wanted, pizza(cut, ...fill)));
  assert.equal(note(order(6, ['olive', 1, 3]), 6, ['olive', 2]), '2 of 6 slices is 1/3');
  assert.equal(note(order(8, ['olive', 3, 8]), 8, ['olive', 3]), '');
  assert.equal(note(order(8, ['mushroom', 1, 4], ['cheese', 1, 2]), 8, ['mushroom', 2], ['cheese', 4]), '2 of 8 slices is 1/4 and 4 of 8 slices is 1/2');
  assert.equal(note(order(6, ['olive', 1, 3]), 6, ['olive', 1]), '', 'nothing is the same amount on a wrong pizza');
});

test('stars for cutting are kept apart from the others', () => {
  assert.equal(starsKey('easy'), 'easy');
  assert.equal(starsKey('easy', false), 'easy');
  assert.equal(starsKey('medium', true), 'cut-medium');
});

for (const levelId of LEVEL_IDS) {
  test(`${levelId}: every order can be cut with one of the level's cuts, and for many orders some cuts are no good`, () => {
    const rng = createRng(11);
    const cuts = LEVELS[levelId].slices;
    let choiceMatters = 0;
    for (let i = 0; i < 1000; i++) {
      const wanted = generateOrder(levelId, rng, i + 1);
      const workable = cuts.filter((cut) => {
        const needed = wanted.lines.map((line) => slicesFor(line.amount, cut));
        return needed.every((n) => n !== null) && needed.reduce((a, b) => a + b, 0) <= cut;
      });
      assert.ok(workable.includes(wanted.slices), `the order's own cut works for ${JSON.stringify(wanted)}`);
      if (workable.length < cuts.length) choiceMatters++;
    }
    assert.ok(choiceMatters > 250, `only ${choiceMatters} of 1000 orders make the child think about the cut`);
  });
}
