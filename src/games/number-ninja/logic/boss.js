import { GameError } from '../../../engine/utils/errors.js';
import { pick, randInt, shuffle } from '../../../engine/utils/random.js';
import { getLevel } from './levels.js';
import { generateProblem } from './problemGenerator.js';

/**
 * The boss star: a sum in two steps, "(3 × 4) + 5", with the brackets done first. It comes out after the last star of a round and is a bonus: it
 * costs no shield and does not count towards the stars.
 *
 * @typedef {import('./levels.js').Op} Op
 * @typedef {{ a: number, b: number, op: Op, then: { op: Op, n: number }, answer: number }} BossProblem
 */

export const BOSS_POINTS = 50;
/** How much bigger than the others the boss star is drawn, in both views. */
export const BOSS_SCALE = 1.6;
/** The boss falls this many times slower than the round's first stars: two steps take longer to think about. */
export const BOSS_FALL_FACTOR = 2;

/**
 * First steps tried before giving up. Making one is cheap, and only about one in ten can be multiplied again when "×" alone is chosen on Hard,
 * so a few hundred never fail in practice.
 */
const TRIES = 500;

const APPLY = Object.freeze({ '+': (x, y) => x + y, '-': (x, y) => x - y, x: (x, y) => x * y, '/': (x, y) => x / y });

/** The second step for each kind, applied to the first step's answer, or null when that kind cannot follow it within the level's numbers. */
const SECOND_STEPS = {
  '+': ({ addSub: { min, max } }, first, rng) => (max - first >= min ? randInt(rng, min, max - first) : null),
  '-': ({ addSub: { min } }, first, rng) => (first >= min ? randInt(rng, min, first) : null),
  x: ({ tables, factorMax, addSub: { max } }, first, rng) => {
    // Only a first answer from the tables can be multiplied in the head.
    const biggest = Math.min(tables.max, Math.floor(max / first));
    return first >= 2 && first <= factorMax && biggest >= 2 ? randInt(rng, 2, biggest) : null;
  },
  '/': ({ tables }, first, rng) => {
    const divisors = Array.from({ length: tables.max - 1 }, (_, i) => i + 2).filter((d) => first % d === 0);
    return first >= 2 && divisors.length > 0 ? pick(rng, divisors) : null;
  },
};

/**
 * @param {'easy'|'medium'|'hard'} levelId
 * @param {readonly Op[]} ops The kinds of sum the child chose.
 * @param {() => number} rng
 * @returns {BossProblem}
 * @throws {GameError} 'UNKNOWN_LEVEL', 'NO_OPERATIONS', or 'NO_BOSS' if no two-step sum could be made.
 */
export function generateBoss(levelId, ops, rng) {
  const level = getLevel(levelId);
  const chosen = level.ops.filter((op) => ops.includes(op));
  for (let attempt = 0; attempt < TRIES; attempt++) {
    const { a, b, op, answer } = generateProblem(levelId, ops, rng);
    for (const next of shuffle(rng, chosen)) {
      const n = SECOND_STEPS[next](level, answer, rng);
      if (n !== null) return { a, b, op, then: { op: next, n }, answer: APPLY[next](answer, n) };
    }
  }
  throw new GameError('NO_BOSS', `No two-step sum could be made for ${levelId} with [${ops}]`, { levelId, ops: [...ops] });
}
