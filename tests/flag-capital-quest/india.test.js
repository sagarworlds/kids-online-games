import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  INDIA_LEVELS, buildStatesRound, capitalIsShared, indiaStarsKey, makeStateQuestion, questionText, validateStates,
} from '../../src/games/flag-capital-quest/logic/india.js';
import { createRng } from '../../src/engine/utils/random.js';

const data = JSON.parse(readFileSync(new URL('../../src/games/flag-capital-quest/data/india.json', import.meta.url), 'utf8'));
const { states } = validateStates(data);
const byCode = new Map(states.map((s) => [s.code, s]));

test('all 28 states are there, 12 of them for Easy', () => {
  assert.equal(states.length, 28);
  assert.equal(states.filter((s) => s.level === 'easy').length, 12);
  const capital = Object.fromEntries(states.map((s) => [s.name, s.capital[0]]));
  assert.equal(capital.Karnataka, 'Bengaluru');
  assert.equal(capital.Maharashtra, 'Mumbai');
  assert.equal(capital['Tamil Nadu'], 'Chennai');
  assert.equal(capital.Punjab, 'Chandigarh');
  assert.equal(capital.Haryana, 'Chandigarh');
});

test('bad data is refused, naming the field', () => {
  const good = states[0];
  const bad = (change, field) => {
    assert.throws(() => validateStates({ states: [{ ...good, ...change }] }), (error) => error.code === 'INVALID_DATA' && error.message.includes(field), `${field} was accepted`);
  };
  bad({ code: 'KA' }, 'states[0].code');
  bad({ name: '' }, 'states[0].name');
  bad({ capital: [] }, 'states[0].capital');
  bad({ capital: 'Patna' }, 'states[0].capital');
  bad({ level: 'hard' }, 'states[0].level');
  bad({ fact: 'Too short.' }, 'states[0].fact');
  assert.throws(() => validateStates({ states: [good, good] }), /appears twice/);
  assert.throws(() => validateStates({ states: [] }), /non-empty/);
});

for (const levelId of Object.keys(INDIA_LEVELS)) {
  test(`${levelId}: ten questions about different states of the level, each with four different choices and one right one`, () => {
    for (let seed = 1; seed <= 300; seed++) {
      const questions = buildStatesRound({ states, levelId, progress: {}, rng: createRng(seed) });
      assert.equal(questions.length, 10);
      assert.equal(new Set(questions.map((q) => q.code)).size, 10, 'no state twice');
      for (const q of questions) {
        const state = byCode.get(q.code);
        if (levelId === 'easy') assert.equal(state.level, 'easy', `${state.name} is not one of Easy's states`);
        assert.equal(q.options.length, 4);
        assert.equal(new Set(q.options.map((o) => o.label)).size, 4, `repeated choice for ${state.name}: ${q.options.map((o) => o.label)}`);
        assert.equal(q.options.filter((o) => o.code === q.code).length, 1);
        if (q.kind === 'capital') {
          assert.ok(state.capital.includes(q.options.find((o) => o.code === q.code).label));
          assert.ok(q.options.filter((o) => o.code !== q.code).every((o) => !state.capital.includes(o.label)), `a wrong choice is also ${state.name}'s capital`);
        } else {
          assert.equal(levelId, 'hard', 'only Hard asks which state a capital is in');
          assert.equal(capitalIsShared(state, states), false, `${state.name} shares its capital, so "which state" has two answers`);
        }
      }
    }
  });
}

test('Hard asks both ways round', () => {
  const kinds = new Set();
  for (let seed = 1; seed <= 20; seed++) for (const q of buildStatesRound({ states, levelId: 'hard', progress: {}, rng: createRng(seed) })) kinds.add(q.kind);
  assert.deepEqual([...kinds].sort(), ['capital', 'state']);
});

test('Punjab and Haryana share Chandigarh, so neither is asked as "which state"', () => {
  const shared = states.filter((s) => capitalIsShared(s, states)).map((s) => s.name).sort();
  assert.deepEqual(shared, ['Haryana', 'Punjab']);
});

test('states not yet learnt come first', () => {
  // Every state learnt but three: all three are asked.
  const notLearnt = ['IN-KA', 'IN-SK', 'IN-TR'];
  const progress = Object.fromEntries(states.filter((s) => !notLearnt.includes(s.code)).map((s) => [s.code, { correct: 2, explored: true }]));
  for (let seed = 1; seed <= 20; seed++) {
    const codes = buildStatesRound({ states, levelId: 'medium', progress, rng: createRng(seed) }).map((q) => q.code);
    for (const code of notLearnt) assert.ok(codes.includes(code), `${code} was left out with seed ${seed}`);
  }
});

test('the words of each kind of question', () => {
  const karnataka = byCode.get('IN-KA');
  const rng = createRng(1);
  assert.equal(questionText(makeStateQuestion('capital', karnataka, states, rng), karnataka), 'What is the capital of Karnataka?');
  assert.equal(questionText(makeStateQuestion('state', karnataka, states, rng), karnataka), 'Bengaluru is the capital of which state?');
});

test('India stars are kept apart from the world quiz', () => {
  assert.equal(indiaStarsKey('easy'), 'india-easy');
  assert.throws(() => buildStatesRound({ states, levelId: 'expert', progress: {}, rng: createRng(1) }), (error) => error.code === 'UNKNOWN_LEVEL');
  assert.throws(() => buildStatesRound({ states: states.slice(0, 3), levelId: 'easy', progress: {}, rng: createRng(1) }), (error) => error.code === 'NO_STATES');
});
