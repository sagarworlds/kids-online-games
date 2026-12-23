/**
 * The sums a child missed (their stars landed), kept to practise again. Only the sum itself is saved; its answer is worked out again when it
 * is read, because saved data can be damaged or edited by hand and must never be trusted.
 *
 * @typedef {{ a: number, b: number, op: import('./levels.js').Op, answer: number }} PracticeSum
 */
import { problemKey } from './problemGenerator.js';

/** How many sums the list keeps; older ones make room for newer ones. */
export const MAX_MISTAKES = 20;
/** No level makes a number bigger than this. */
const MAX_OPERAND = 500;
/** The answer box takes four digits. */
const MAX_ANSWER = 9999;

/** The answer of each kind of sum, or null when the two numbers cannot make one (a negative or a fraction). */
const ANSWERS = Object.freeze({
  '+': (a, b) => a + b,
  '-': (a, b) => (a >= b ? a - b : null),
  x: (a, b) => a * b,
  '/': (a, b) => (b > 0 && a % b === 0 ? a / b : null),
});

const isOperand = (n) => Number.isInteger(n) && n >= 0 && n <= MAX_OPERAND;

/**
 * @param {unknown} entry A saved sum, or a star.
 * @returns {PracticeSum|null} The sum with its answer, or null when it is not a sum this game could have made.
 */
export function toSum(entry) {
  if (typeof entry !== 'object' || entry === null) return null;
  const { a, b, op } = /** @type {Record<string, unknown>} */ (entry);
  if (typeof op !== 'string' || !Object.hasOwn(ANSWERS, op) || !isOperand(a) || !isOperand(b)) return null;
  const answer = ANSWERS[op](a, b);
  return answer === null || answer > MAX_ANSWER ? null : { a, b, op: /** @type {PracticeSum['op']} */ (op), answer };
}

/**
 * @param {unknown} saved Whatever was saved.
 * @returns {PracticeSum[]} Its valid sums, newest first, each once, at most {@link MAX_MISTAKES}.
 */
export function readMistakes(saved) {
  if (!Array.isArray(saved)) return [];
  const sums = new Map();
  for (const entry of saved) {
    const sum = toSum(entry);
    if (sum && !sums.has(problemKey(sum))) sums.set(problemKey(sum), sum);
  }
  return [...sums.values()].slice(0, MAX_MISTAKES);
}

/**
 * @param {readonly PracticeSum[]} list
 * @param {{ a: number, b: number, op: string }} star
 * @returns {PracticeSum[]} The list with that sum first. Unchanged if it is not a sum that can be practised.
 */
export function withMistake(list, star) {
  const sum = toSum(star);
  return sum ? readMistakes([sum, ...list]) : [...list];
}

/**
 * @param {readonly PracticeSum[]} list
 * @param {{ a: number, b: number, op: string }} star
 * @returns {PracticeSum[]} The list without that sum.
 */
export function withoutMistake(list, star) {
  return list.filter((sum) => problemKey(sum) !== problemKey(star));
}

/** @param {number} count @returns {string} The words of the button that starts a practice round. */
export const practiseLabel = (count) => `Practise ${count} missed ${count === 1 ? 'sum' : 'sums'}`;

/** @param {readonly PracticeSum[]} list @returns {{ a: number, b: number, op: string }[]} What is saved. */
export const forSaving = (list) => list.map(({ a, b, op }) => ({ a, b, op }));
