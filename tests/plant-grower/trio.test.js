import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { validatePlants } from '../../src/games/plant-grower/logic/plants.js';
import { createWeather } from '../../src/games/plant-grower/logic/weather.js';
import { createRng } from '../../src/engine/utils/random.js';
import { createPots, isTrioFinished, liveTrioDay, trioKey, trioPlants, trioScore, trioStars, TRIO_SIZE } from '../../src/games/plant-grower/logic/trio.js';

const PLANTS = validatePlants(JSON.parse(readFileSync(new URL('../../src/games/plant-grower/data/plants.json', import.meta.url), 'utf8')));
const ids = (plants) => plants.map((plant) => plant.id);
/** The middle of every ideal range: what a child who has learnt each plant would set. */
const ideal = (plants) => Object.fromEntries(plants.map((p) => [p.id, Object.fromEntries(Object.entries(p.ideal).map(([need, [low, high]]) => [need, Math.round((low + high) / 2)]))]));

/** Lives a whole week with the same settings each day (with a heat wave and rain making up for themselves). */
function week(levelId, seed, inputsFor) {
  const plants = trioPlants(PLANTS, levelId);
  const weather = createWeather(createRng(seed), levelId);
  let pots = createPots(plants);
  for (const kind of weather) ({ pots } = liveTrioDay(pots, inputsFor(plants, kind), kind));
  return pots;
}

/** Ideal settings, with the water changed for the weather the morning shows. */
const careful = (plants, kind) => Object.fromEntries(Object.entries(ideal(plants)).map(([id, inputs]) => {
  const water = kind === 'rainy' ? Math.max(0, inputs.water - 3) : kind === 'heat' ? Math.min(10, inputs.water + 3) : inputs.water;
  return [id, { ...inputs, water }];
}));

test('the garden takes the three newest seeds of a level: none on Easy', () => {
  assert.deepEqual(ids(trioPlants(PLANTS, 'easy')), []);
  assert.deepEqual(ids(trioPlants(PLANTS, 'medium')), ['sunflower', 'tomato', 'cactus']);
  assert.deepEqual(ids(trioPlants(PLANTS, 'hard')), ['tomato', 'cactus', 'rice']);
  assert.equal(trioPlants(PLANTS, 'hard').length, TRIO_SIZE);
  // A seed added to the file out of order still counts by the level that unlocks it.
  const shuffled = [PLANTS[3], PLANTS[0], PLANTS[2], PLANTS[1]];
  assert.deepEqual(ids(trioPlants(shuffled, 'hard')), ['cactus', 'tomato', 'rice']);
});

test('one day: every pot lives the same weather with its own settings, and the old pots are not changed', () => {
  const plants = trioPlants(PLANTS, 'medium');
  const before = createPots(plants);
  const inputs = ideal(plants);
  const { pots, logs } = liveTrioDay(before, inputs, 'rainy');
  assert.deepEqual(logs.map((log) => log.weather), ['rainy', 'rainy', 'rainy']);
  for (const [i, plant] of plants.entries()) {
    assert.deepEqual(logs[i].inputs, inputs[plant.id], `${plant.id} got its own settings`);
    assert.equal(logs[i].effective.water, Math.min(10, inputs[plant.id].water + 3), `${plant.id} got the rain`);
    assert.equal(pots[i].state.day, 1);
    assert.equal(before[i].state.day, 0);
  }
  assert.throws(() => liveTrioDay(before, {}, 'sunny'), { code: 'BAD_INPUT' });
});

test('ideal care, changed for the weather, gives the garden 3 stars on Medium and Hard, for many different weeks', () => {
  for (const levelId of ['medium', 'hard']) {
    for (let seed = 1; seed <= 60; seed++) {
      const pots = week(levelId, seed, careful);
      assert.ok(isTrioFinished(pots));
      assert.equal(trioStars(pots), 3, `${levelId} week ${seed}: ${pots.map((p) => p.state.health)}`);
    }
  }
});

test('the stars are the weakest plant’s: one neglected plant holds the garden back', () => {
  const neglectCactus = (plants, kind) => ({ ...careful(plants, kind), cactus: { water: 10, sun: 0, food: 10 } });
  const pots = week('medium', 3, neglectCactus);
  assert.deepEqual(pots.map(({ state }) => state.health >= 80), [true, true, false]);
  assert.equal(trioStars(pots), 1);
});

test('the score is the average of the plants, and the stars are saved under the garden’s own key', () => {
  const pots = createPots(trioPlants(PLANTS, 'medium'));
  assert.equal(trioScore(pots), 70, 'three new seeds: 70 health and no stages, like one');
  assert.equal(isTrioFinished(pots), false);
  assert.equal(trioKey('hard'), 'garden-hard');
});
