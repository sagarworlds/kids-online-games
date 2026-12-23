import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { validatePlanets } from '../../src/games/planet-hop/logic/planets.js';
import {
  emptySystem, realSystem, placePlanet, formatYear, zoneAt, describePlacement, angleAt,
} from '../../src/games/planet-hop/logic/sandbox.js';

const raw = JSON.parse(readFileSync(new URL('../../src/games/planet-hop/data/planets.json', import.meta.url), 'utf8'));
const { planets } = validatePlanets(raw);
const code = (expected) => (error) => error.code === expected;

test('a new system has an empty orbit for each planet, and the real one has each planet in its own', () => {
  assert.deepEqual(emptySystem(planets), [null, null, null, null, null, null, null, null]);
  assert.deepEqual(realSystem(planets), ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']);
});

test('a planet can go in any orbit, more than once, and be taken away, without changing the system it came from', () => {
  const empty = emptySystem(planets);
  const one = placePlanet(empty, 0, 'jupiter');
  const two = placePlanet(one, 7, 'jupiter');
  assert.deepEqual(two, ['jupiter', null, null, null, null, null, null, 'jupiter']);
  assert.deepEqual(empty, emptySystem(planets));
  assert.deepEqual(placePlanet(two, 0, null), [null, null, null, null, null, null, null, 'jupiter']);
  for (const orbit of [-1, 8, 1.5]) assert.throws(() => placePlanet(empty, orbit, 'earth'), code('BAD_ORBIT'));
});

test('a year is said in days under a year and in years after that', () => {
  assert.equal(formatYear(88), '88 days');
  assert.equal(formatYear(225), '225 days');
  assert.equal(formatYear(365), '1 year');
  assert.equal(formatYear(687), '1.9 years');
  assert.equal(formatYear(4333), '12 years');
  assert.equal(formatYear(60182), '165 years');
});

test('the years of the real orbits get longer outwards, with the known values', () => {
  assert.deepEqual(planets.map((p) => formatYear(p.yearDays)), ['88 days', '225 days', '1 year', '1.9 years', '12 years', '29 years', '84 years', '165 years']);
});

test('the zones are hot inside Earth, just right at Earth, cold at Mars and frozen beyond', () => {
  assert.deepEqual(planets.map((p) => zoneAt(p)), ['hot', 'hot', 'right', 'cold', 'frozen', 'frozen', 'frozen', 'frozen']);
});

test('what is said about a placed planet has the orbit, its year, the zone, and whether it is where it really is', () => {
  assert.equal(describePlacement(planets, 2, 'earth'),
    'Earth in orbit 3: a year here lasts 1 year. That is where it really is. Here water could stay liquid: just right for life as we know it.');
  assert.equal(describePlacement(planets, 7, 'mercury'), 'Mercury in orbit 8: a year here lasts 165 years. This far out, everything is freezing cold.');
  assert.match(describePlacement(planets, 0, 'jupiter'), /^Jupiter in orbit 1: a year here lasts 88 days\. .*very hot\. .*"hot Jupiters"\.$/);
  assert.doesNotMatch(describePlacement(planets, 0, 'earth'), /hot Jupiters/);
  assert.throws(() => describePlacement(planets, 0, 'pluto'), code('UNKNOWN_PLANET'));
  assert.throws(() => describePlacement(planets, 9, 'earth'), code('BAD_ORBIT'));
});

test('a planet goes once round in its year, and inner ones go further in the same time', () => {
  const turn = (orbit, days) => angleAt(orbit, planets[orbit].yearDays, days) - angleAt(orbit, planets[orbit].yearDays, 0);
  for (let orbit = 0; orbit < 8; orbit++) assert.ok(Math.abs(turn(orbit, planets[orbit].yearDays) - 2 * Math.PI) < 1e-9);
  for (let orbit = 1; orbit < 8; orbit++) assert.ok(turn(orbit, 100) < turn(orbit - 1, 100));
});
