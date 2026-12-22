import { THREE_STARS_AT, TWO_STARS_AT } from './levels.js';

/** @typedef {'first'|'retry'|'failed'} SentenceStatus */

/**
 * Stars from the sentences built right on the first whistle: 7 or more = 3, 5 or more = 2, otherwise 1.
 * @param {readonly { status: SentenceStatus }[]} results
 * @returns {1|2|3}
 */
export function roundStars(results) {
  const firstTry = results.filter((r) => r.status === 'first').length;
  if (firstTry >= THREE_STARS_AT) return 3;
  if (firstTry >= TWO_STARS_AT) return 2;
  return 1;
}

/** The kinds of mistake made when building a sentence. */
export const BUILD_MISTAKES = Object.freeze(['order', 'punctuation', 'extra']);

/**
 * Adds up the mistakes of every sentence by kind.
 * @param {readonly { mistakes: Record<string, number> }[]} results
 * @param {readonly string[]} [kinds] The kinds the mode counts.
 * @returns {Record<string, number>}
 */
export function mistakeTotals(results, kinds = BUILD_MISTAKES) {
  return Object.fromEntries(kinds.map((kind) => [kind, results.reduce((sum, r) => sum + (r.mistakes[kind] ?? 0), 0)]));
}

/** Score kept for "best": 10 for a sentence right first time, 5 after a retry. */
export const roundScore = (results) => results.reduce((sum, r) => sum + { first: 10, retry: 5, failed: 0 }[r.status], 0);
