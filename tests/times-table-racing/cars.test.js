import { test } from 'node:test';
import assert from 'node:assert/strict';

import { CAR_COLOURS, chosenCar, unlockedBetween } from '../../src/games/times-table-racing/logic/cars.js';
import { LEVEL_IDS } from '../../src/games/times-table-racing/logic/levels.js';

test('red is free, and every other colour can be won with the stars three levels can give', () => {
  assert.equal(CAR_COLOURS[0].id, 'red');
  assert.equal(CAR_COLOURS[0].stars, 0);
  const most = LEVEL_IDS.length * 3;
  const needs = CAR_COLOURS.map((car) => car.stars);
  assert.deepEqual(needs, [...needs].sort((a, b) => a - b), 'listed in the order they unlock');
  assert.ok(needs.every((n) => n >= 0 && n <= most), `no colour needs more than ${most} stars`);
  assert.equal(needs.at(-1), most, 'the last one takes every star there is');
});

test('each colour has its own id, name and paint, none of them the ghost’s grey', () => {
  for (const field of ['id', 'label', 'hex']) assert.equal(new Set(CAR_COLOURS.map((car) => car[field])).size, CAR_COLOURS.length, field);
  assert.ok(CAR_COLOURS.every((car) => /^#[0-9a-f]{6}$/.test(car.hex) && car.hex !== '#8d99ae'));
});

test('the chosen colour is used once it is won, and red otherwise', () => {
  const colour = (id, stars) => chosenCar(id, stars).id;
  assert.equal(colour('blue', 2), 'blue');
  assert.equal(colour('gold', 9), 'gold');
  assert.equal(colour('blue', 1), 'red', 'not won yet');
  assert.equal(colour('gold', 8), 'red');
  assert.equal(colour('red', 0), 'red');
  for (const damaged of [undefined, null, '', 'pink', 7, {}, 'toString']) assert.equal(colour(damaged, 9), 'red', String(damaged));
});

test('a race that passes a colour’s stars wins it, once', () => {
  const ids = (before, after) => unlockedBetween(before, after).map((car) => car.id);
  assert.deepEqual(ids(0, 1), []);
  assert.deepEqual(ids(1, 2), ['blue']);
  assert.deepEqual(ids(2, 3), [], 'already won');
  assert.deepEqual(ids(3, 6), ['green', 'purple'], 'two at once');
  assert.deepEqual(ids(4, 4), []);
});
