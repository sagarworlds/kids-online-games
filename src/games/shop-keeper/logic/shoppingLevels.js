import { GameError } from '../../../engine/utils/errors.js';

/**
 * @typedef {{
 *   id: 'easy'|'medium'|'hard', label: string, blurb: string,
 *   lines: number, options: number, priceMin: number, priceMax: number, priceGap: number, budgetStep: number,
 *   doubledLines: number, showTotal: boolean
 * }} ShoppingLevel What a level of "Shopper" asks of the child.
 *
 * `lines`: how many things are on the shopping list. `options`: how many price tags each thing has on the shelf, each at least `priceGap`
 * rupees more than the one below, all from `priceMin` to `priceMax`. `budgetStep`: the money the child has is a multiple of this.
 * `doubledLines`: how many things on the list are wanted two or three times. `showTotal`: the basket is added up for the child (Easy);
 * otherwise they add it up to work out what is left.
 */

/** @type {Readonly<Record<'easy'|'medium'|'hard', Readonly<ShoppingLevel>>>} */
export const SHOPPING_LEVELS = Object.freeze({
  easy: Object.freeze({
    id: 'easy', label: 'Easy', blurb: 'Two things, your basket is added up',
    lines: 2, options: 2, priceMin: 1, priceMax: 20, priceGap: 3, budgetStep: 5, doubledLines: 0, showTotal: true,
  }),
  medium: Object.freeze({
    id: 'medium', label: 'Medium', blurb: 'Three things, you add them up',
    lines: 3, options: 2, priceMin: 5, priceMax: 60, priceGap: 5, budgetStep: 10, doubledLines: 0, showTotal: false,
  }),
  hard: Object.freeze({
    id: 'hard', label: 'Hard', blurb: 'Two of some things, three price tags',
    lines: 3, options: 3, priceMin: 10, priceMax: 150, priceGap: 10, budgetStep: 10, doubledLines: 1, showTotal: false,
  }),
});

export const TRIPS_PER_ROUND = 5;
/** After a basket that costs too much the child may try this many more; the next one shows a basket that fits. */
export const MAX_BASKET_RETRIES = 2;
/** Wrong answers for the money left before the till says it. */
export const MAX_LEFT_TRIES = 3;

/**
 * @param {string} id
 * @returns {Readonly<ShoppingLevel>}
 * @throws {GameError} 'UNKNOWN_LEVEL'
 */
export function getShoppingLevel(id) {
  const level = SHOPPING_LEVELS[id];
  if (!level) throw new GameError('UNKNOWN_LEVEL', `Unknown level "${id}"`, { id });
  return level;
}
