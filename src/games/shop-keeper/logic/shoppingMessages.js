import { formatMoney } from './currency.js';

/**
 * What the shop says while the child is the customer. Money goes through the currency file, so another currency changes every sentence.
 */

const listOf = (names) => (names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** @param {readonly string[]} names The things on the list with no price tag chosen. @returns {string} */
export const missingMessage = (names) => `Pick a price tag for ${listOf(names)} first.`;

/**
 * @param {number} over How much the basket costs beyond the money.
 * @param {import('./currency.js').Currency} currency
 * @returns {string}
 */
export const overMessage = (over, currency) => `That is ${formatMoney(over, currency)} more than you have. Swap something for a cheaper one.`;

/**
 * @param {number} spent What the cheapest basket costs.
 * @param {import('./currency.js').Currency} currency
 * @returns {string}
 */
export const cheapestMessage = (spent, currency) => `Still too much. The cheapest of each costs ${formatMoney(spent, currency)}, so that is what you bought.`;

/**
 * The answer to what the child says is left.
 *
 * @param {{ kind: 'right'|'wrong'|'revealed', left: number, wrongCount?: number }} result
 * @param {{ budget: number, spent: number }} money
 * @param {import('./currency.js').Currency} currency
 * @returns {string}
 */
export function leftMessage(result, { budget, spent }, currency) {
  const money = (n) => formatMoney(n, currency);
  if (result.kind === 'right') return `Yes! ${money(result.left)} is left. Well counted!`;
  if (result.kind === 'revealed') return `${money(budget)} take away ${money(spent)} leaves ${money(result.left)}.`;
  if (result.wrongCount === 1) return 'Not quite. Take what you spent away from what you had.';
  // Second miss: give the two numbers and a way to work it out.
  return `Not quite. You had ${money(budget)} and spent ${money(spent)}. Count up from ${money(spent)} to ${money(budget)}.`;
}
