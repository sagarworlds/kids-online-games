import { OP_SYMBOL } from './levels.js';

/**
 * @typedef {{
 *   a: number, b: number, op: import('./levels.js').Op, answer: number, then?: { op: import('./levels.js').Op, n: number }
 * }} ProblemLike  `then` is the second step of a boss star's sum (see `boss.js`).
 */

/**
 * A short strategy hint shown after two wrong tries. It teaches a method
 * instead of giving the answer away.
 * @param {ProblemLike} p
 * @returns {string}
 */
export function hintFor({ a, b, op, then }) {
  if (then) return `Do the brackets first: ${problemToText({ a, b, op })}. Then ${OP_SYMBOL[then.op]} ${then.n}.`;
  switch (op) {
    case '+':
      return `Start at ${a} and count up ${b}.`;
    case '-':
      return `Start at ${a} and count back ${b}.`;
    case 'x':
      return `Think of ${a} groups of ${b}. Try adding ${b} again and again.`;
    case '/':
      return `How many ${b}s fit into ${a}? Think: ${b} × ? = ${a}.`;
    default:
      return 'Take your time and try again.';
  }
}

const SPOKEN_OP = Object.freeze({ '+': 'plus', '-': 'minus', x: 'times', '/': 'divided by' });

/**
 * The problem as a sentence for read-aloud ("7 times 8").
 * @param {ProblemLike} p
 * @returns {string}
 */
export function problemToSpeech({ a, b, op, then }) {
  const first = `${a} ${SPOKEN_OP[op]} ${b}`;
  return then ? `${first}, then ${SPOKEN_OP[then.op]} ${then.n}` : first;
}

/**
 * The problem as shown on screen ("7 × 8").
 * @param {ProblemLike} p
 * @returns {string}
 */
export function problemToText({ a, b, op, then }) {
  const first = `${a} ${OP_SYMBOL[op]} ${b}`;
  return then ? `(${first}) ${OP_SYMBOL[then.op]} ${then.n}` : first;
}
