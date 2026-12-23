import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  SHARING_LEVELS, PROBLEMS_PER_ROUND, allProblems, generateProblems, getSharingLevel, shareOut, parseShare, startSharing, answerShare,
  sharingStarsKey,
} from '../../src/games/pizza-fractions/logic/sharing.js';
import { answerMessage, fairMessage, questionFor, unfairMessage } from '../../src/games/pizza-fractions/logic/sharingMessages.js';
import { LEVEL_IDS, MAX_RETRIES } from '../../src/games/pizza-fractions/logic/levels.js';
import { createRng } from '../../src/engine/utils/random.js';

for (const levelId of LEVEL_IDS) {
  test(`${levelId}: every problem needs cutting, can be shared fairly with one of the cuts, and enough differ for a round`, () => {
    const level = getSharingLevel(levelId);
    const problems = allProblems(levelId);
    assert.ok(problems.length >= PROBLEMS_PER_ROUND, `${problems.length} problems`);
    for (const problem of problems) {
      assert.notEqual(problem.pizzas % problem.friends, 0, `${JSON.stringify(problem)} comes to whole pizzas`);
      assert.ok(level.friends.includes(problem.friends) && problem.pizzas >= 1 && problem.pizzas <= level.maxPizzas);
      if (!level.moreThanOneEach) assert.ok(problem.pizzas < problem.friends, `${JSON.stringify(problem)} is more than one each`);
      assert.ok(level.cuts.some((cut) => shareOut(problem, cut).left === 0), `no cut shares ${JSON.stringify(problem)}`);
    }
    assert.ok(level.friends.every((friends) => level.cuts.includes(friends)), 'cutting into as many slices as there are friends always works');
  });
}

test('a round is made of different problems, and more than a level has cannot be asked for', () => {
  const round = generateProblems('easy', PROBLEMS_PER_ROUND, createRng(3));
  assert.equal(new Set(round.map((p) => `${p.pizzas}/${p.friends}`)).size, PROBLEMS_PER_ROUND);
  assert.throws(() => generateProblems('easy', allProblems('easy').length + 1, createRng(3)), { code: 'BAD_COUNT' });
  assert.throws(() => getSharingLevel('tiny'), { code: 'UNKNOWN_LEVEL' });
  assert.deepEqual(Object.keys(SHARING_LEVELS), [...LEVEL_IDS]);
});

test('shareOut deals one each in turn and says what is left over', () => {
  assert.deepEqual(shareOut({ pizzas: 3, friends: 4 }, 4), { slices: 12, each: 3, left: 0 });
  assert.deepEqual(shareOut({ pizzas: 3, friends: 4 }, 2), { slices: 6, each: 1, left: 2 });
  assert.deepEqual(shareOut({ pizzas: 5, friends: 3 }, 3), { slices: 15, each: 5, left: 0 });
});

test('parseShare takes two whole numbers and refuses anything else', () => {
  assert.deepEqual(parseShare(' 3 ', '4'), { num: 3, den: 4 });
  assert.deepEqual(parseShare('0', '4'), { num: 0, den: 4 });
  for (const [top, bottom] of [['', '4'], ['3', ''], ['3', '0'], ['1.5', '2'], ['-3', '4'], ['three', '4'], ['1000', '4']]) {
    assert.equal(parseShare(top, bottom), null, `${top}/${bottom}`);
  }
});

test('any fraction of the same size is right; two more tries after a wrong one, then the answer is shown', () => {
  const start = startSharing({ pizzas: 3, friends: 4 });
  assert.equal(answerShare(start, { num: 3, den: 4 }).status, 'first');
  assert.equal(answerShare(start, { num: 6, den: 8 }).kind, 'right');
  let attempt = start;
  const kinds = [];
  for (let i = 0; i <= MAX_RETRIES; i++) {
    const outcome = answerShare(attempt, { num: 4, den: 3 });
    kinds.push(outcome.kind);
    attempt = outcome.attempt;
  }
  assert.deepEqual(kinds, ['wrong', 'wrong', 'revealed']);
  const second = answerShare(answerShare(start, { num: 1, den: 4 }).attempt, { num: 3, den: 4 });
  assert.equal(second.status, 'retry');
  assert.equal(sharingStarsKey('hard'), 'share-hard');
});

test('the words: the question, a cut that does not come out even, and every kind of answer', () => {
  assert.equal(questionFor({ pizzas: 1, friends: 2 }), 'Share 1 pizza between 2 friends.');
  assert.equal(unfairMessage(shareOut({ pizzas: 3, friends: 4 }, 2), 4), '2 slices left over. Everyone should get the same, so cut the pizzas a different way.');
  assert.equal(unfairMessage(shareOut({ pizzas: 1, friends: 4 }, 2), 4), '2 slices are not enough for 4 friends. Cut the pizzas into more slices.');
  assert.equal(unfairMessage(shareOut({ pizzas: 1, friends: 2 }, 1), 2), '1 slice is not enough for 2 friends. Cut the pizzas into more slices.');
  assert.equal(fairMessage(1), 'Fair! Each friend has 1 slice.');
  assert.equal(fairMessage(3), 'Fair! Each friend has 3 slices.');

  const start = startSharing({ pizzas: 3, friends: 4 });
  const shared = { cut: 8, each: 6 };
  const say = (attempt, answer) => answerMessage(answerShare(attempt, answer), { ...shared, answer });
  assert.equal(say(start, { num: 3, den: 4 }), 'Yes! 3 pizzas shared by 4 friends is 3/4 each.');
  assert.equal(say(start, { num: 6, den: 8 }), 'Yes! 3 pizzas shared by 4 friends is 3/4 each. 6/8 is the same as 3/4.');
  assert.equal(say(start, { num: 8, den: 6 }), 'Not quite. Top: the slices one friend has. Bottom: the slices in one whole pizza. You have 2 tries left.');
  const once = answerShare(start, { num: 1, den: 2 }).attempt;
  assert.equal(say(once, { num: 1, den: 2 }), 'Not quite. Each friend has 6 slices, and a whole pizza is 8 slices. You have 1 try left.');
  const twice = answerShare(once, { num: 1, den: 2 }).attempt;
  assert.equal(say(twice, { num: 1, den: 2 }), 'Each friend gets 6/8 of a pizza, which is the same as 3/4.');

  const five = startSharing({ pizzas: 5, friends: 3 });
  assert.equal(answerMessage(answerShare(five, { num: 5, den: 3 }), { cut: 3, each: 5, answer: { num: 5, den: 3 } }),
    'Yes! 5 pizzas shared by 3 friends is 5/3 each. That is 1 and 2/3 pizzas.');
});
