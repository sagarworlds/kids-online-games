import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { validateOrganisms, byId } from '../../src/games/food-chain-builder/logic/organisms.js';
import { validateHabitats } from '../../src/games/food-chain-builder/logic/habitats.js';
import { validateCleanup, pickChain, buildLoop, tryStep } from '../../src/games/food-chain-builder/logic/cleanup.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../../src/games/food-chain-builder/data/${name}`, import.meta.url), 'utf8'));
const organisms = validateOrganisms(read('organisms.json'));
const lookup = byId(organisms);
const { places, habitats } = validateHabitats(read('habitats.json'), organisms);
const cleanup = validateCleanup(read('cleanup.json'), places);
const habitat = (id) => habitats.find((h) => h.id === id);

test('every habitat has a loop: a plant, who eats whom, death, decomposers and the ground', () => {
  for (const h of habitats) {
    const chain = pickChain(h, lookup);
    assert.equal(lookup.get(chain[0]).role, 'producer', h.id);
    assert.ok(chain.length >= 3, `${h.id} has a plant and two animals (${chain})`);
    for (let i = 1; i < chain.length; i++) assert.ok(h.required.some((l) => l.from === chain[i - 1] && l.to === chain[i]), `${h.id}: ${chain[i - 1]} is eaten by ${chain[i]}`);
    assert.ok(!h.required.some((l) => l.from === chain.at(-1)), `${h.id}: nothing eats the last one`);

    const loop = buildLoop(h, lookup, cleanup);
    const ids = loop.steps.map((step) => step.id);
    assert.equal(new Set(ids).size, ids.length, h.id);
    assert.deepEqual(ids, ['plant', ...chain.slice(1).map((id) => `eats-${id}`), 'death', 'crew', 'ground'], h.id);
    assert.equal(loop.cleaners.length, 2);
    assert.ok(loop.steps.every((step) => step.icon && step.text && step.question), h.id);
  }
});

test('the loop of a habitat reads like a story', () => {
  const loop = buildLoop(habitat('grassland-easy'), lookup, cleanup);
  assert.deepEqual(loop.steps.map((step) => step.text), [
    'It all starts with grass growing in the sunshine.',
    'Rabbits eat grass.',
    'Foxes eat rabbits.',
    'One day a fox dies.',
    'Dung beetles and earthworms break down what is left. They are decomposers.',
    'The goodness goes back into the soil.',
  ]);
  assert.equal(loop.closing, 'And that goodness helps new grass grow. The loop is closed!');
  assert.match(buildLoop(habitat('desert-easy'), lookup, cleanup).steps.find((s) => s.id === 'death').text, /^One day an eagle dies\.$/);
});

test('the shortest chain with two animals is used, so a Hard web still gives a short story', () => {
  assert.deepEqual(pickChain(habitat('forest-hard'), lookup), ['oak', 'squirrel', 'owl']);
  assert.deepEqual(pickChain(habitat('pond-easy'), lookup), ['pondweed', 'snail', 'frog', 'snake']);
});

test('only the next step goes in; a wrong tap changes nothing and asks the question that leads to it', () => {
  const loop = buildLoop(habitat('grassland-easy'), lookup, cleanup);
  assert.deepEqual(tryStep(loop, 1, 'death'), { right: false, placed: 1, done: false, message: 'Not yet. Who eats grass?' });
  assert.deepEqual(tryStep(loop, 1, 'eats-rabbit'), { right: true, placed: 2, done: false, message: 'Yes! Rabbits eat grass.' });
  const last = tryStep(loop, 5, 'ground');
  assert.deepEqual(last, { right: true, placed: 6, done: true, message: 'The goodness goes back into the soil. And that goodness helps new grass grow. The loop is closed!' });
  assert.equal(tryStep(loop, 6, 'ground').right, false);
});

test('validateCleanup names the file and field for each kind of mistake', () => {
  const cases = [
    ['no cleaners', (d) => { d.cleaners = []; }, /cleanup\.json.*cleaners/],
    ['a cleaner without a fact', (d) => { delete d.cleaners[0].fact; }, /cleaners\[0\]\.fact/],
    ['a cleaner listed twice', (d) => { d.cleaners.push({ ...d.cleaners[0] }); }, /appears twice/],
    ['a place without a crew', (d) => { delete d.places.pond; }, /places\.pond/],
    ['one cleaner twice in a crew', (d) => { d.places.forest.crew = ['mushroom', 'mushroom']; }, /two different/],
    ['an unknown cleaner', (d) => { d.places.forest.crew = ['mushroom', 'dragon']; }, /"dragon"/],
    ['a cleaner nothing uses', (d) => { d.cleaners.push({ id: 'snail', plural: 'snails', icon: '🐌', fact: 'x' }); }, /"snail" is in no place/],
  ];
  for (const [what, breakIt, expected] of cases) {
    const raw = read('cleanup.json');
    breakIt(raw);
    assert.throws(() => validateCleanup(raw, places), (error) => error.code === 'INVALID_DATA' && expected.test(error.message), what);
  }
});
