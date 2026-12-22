import { el } from '../../../engine/utils/dom.js';
import { minBreakdown } from '../logic/change.js';
import { findDenomination, formatMoney } from '../logic/currency.js';
import { createPiece } from './MoneyPiece.js';

/**
 * The money the child has to spend, as notes and coins: the fewest pieces that make it, notes where a value has both.
 *
 * @param {{ amount: number, currency: import('../logic/currency.js').Currency }} options
 * @returns {HTMLElement}
 */
export function createPurse({ amount, currency }) {
  // A budget is small and round enough that the fewest pieces are a handful, which a child can count.
  const pieces = minBreakdown(amount, currency.denominations)
    .map((value) => createPiece(findDenomination(currency, value, 'note'), currency, { tag: 'div' }));
  return el('section', { class: 'purse', attrs: { 'aria-label': 'Your money' } },
    el('h2', { class: 'shop__heading', text: `You have ${formatMoney(amount, currency)}` }),
    el('div', { class: 'payment__notes' }, ...pieces));
}
