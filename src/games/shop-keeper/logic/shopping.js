import { GameError } from '../../../engine/utils/errors.js';
import { pick, randInt, sample, shuffle } from '../../../engine/utils/random.js';
import { parseAmount } from './amount.js';
import { MAX_BASKET_RETRIES, MAX_LEFT_TRIES, getShoppingLevel } from './shoppingLevels.js';

/**
 * Shopping: the child is the customer. A trip is a shopping list, the money the child has, and for each thing on the list a few price tags on
 * the shelf. The child picks one tag for each thing without spending more than they have, then says how much money is left. Every trip can be
 * done, because the cheapest tags always fit, and takes some thought, because the dearest ones never do. All money is whole rupees.
 *
 * @typedef {{ name: string, icon: string, quantity: number, prices: number[] }} ShopLine `prices` are what one of the thing costs on each of
 *   its tags, in the order the shelf shows them; `quantity` is how many the list asks for.
 * @typedef {{ lines: ShopLine[], budget: number }} Trip `budget` is the money the child has.
 * @typedef {(number|null)[]} Picks For each line, which tag is chosen (an index into its `prices`), or null.
 * @typedef {'basket'|'left'|'done'} Phase First the basket is chosen, then the money left is said.
 * @typedef {{
 *   trip: Trip, phase: Phase, basketWrong: number, leftWrong: number, spent: number|null, revealedBasket: boolean, revealedLeft: boolean
 * }} Shopping The state of one trip. Every function returns a *new* one and never changes the one it was given.
 */

const MAX_ATTEMPTS = 500;

/** What `lines` cost when each line takes the tag that `choose` says. */
const costOf = (lines, choose) => lines.reduce((total, line) => total + choose(line.prices) * line.quantity, 0);

/**
 * `count` whole prices from `lo` to `hi`, each at least `gap` more than the one before, every such set equally likely.
 *
 * @param {number} count
 * @param {number} lo
 * @param {number} hi
 * @param {number} gap At least 1.
 * @param {() => number} rng
 * @returns {number[]|null} In rising order; null when the range cannot hold that many prices that far apart.
 */
export function spacedPrices(count, lo, hi, gap, rng) {
  // Take the gaps out (down to 1 apart), pick distinct numbers in what is left, then put the gaps back.
  const room = hi - lo + 1 - (count - 1) * (gap - 1);
  if (room < count) return null;
  const picked = sample(rng, Array.from({ length: room }, (_, i) => lo + i), count).sort((a, b) => a - b);
  return picked.map((price, i) => price + i * (gap - 1));
}

/** The part of an item's prices that a level uses. */
const rangeFor = (item, level) => ({ lo: Math.max(item.min, level.priceMin), hi: Math.min(item.max, level.priceMax) });

/** Whether an item can be given as many tags as the level wants, far enough apart. */
function canHaveTags(item, level) {
  const { lo, hi } = rangeFor(item, level);
  return hi - lo >= (level.options - 1) * level.priceGap;
}

function makeLine(item, level, quantity, rng) {
  const { lo, hi } = rangeFor(item, level);
  // Shuffled so that the cheapest tag is not always the first, which would answer the question for the child.
  return { name: item.name, icon: item.icon, quantity, prices: shuffle(rng, spacedPrices(level.options, lo, hi, level.priceGap, rng)) };
}

/**
 * One shopping trip for a level.
 *
 * The money the child has is at least what the cheapest tags cost and at most halfway to what the dearest cost, so that picking tags at random
 * often costs too much.
 *
 * @param {'easy'|'medium'|'hard'} levelId
 * @param {() => number} rng
 * @param {{ items: readonly import('./items.js').Item[] }} data
 * @returns {Trip}
 * @throws {GameError} 'UNKNOWN_LEVEL', or 'SHOPPING_GENERATION_FAILED' when the items cannot make a trip for the level.
 */
export function generateTrip(levelId, rng, { items }) {
  const level = getShoppingLevel(levelId);
  const usable = items.filter((item) => canHaveTags(item, level));
  const failed = () => new GameError('SHOPPING_GENERATION_FAILED', `Could not make a ${levelId} shopping trip from the item list`, { levelId, usable: usable.length });
  if (usable.length < level.lines) throw failed();
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const chosen = sample(rng, usable, level.lines);
    const doubled = new Set(sample(rng, chosen.map((_, i) => i), level.doubledLines));
    const lines = chosen.map((item, i) => makeLine(item, level, doubled.has(i) ? randInt(rng, 2, 3) : 1, rng));
    const cheapest = costOf(lines, (prices) => Math.min(...prices));
    const dearest = costOf(lines, (prices) => Math.max(...prices));
    const first = Math.ceil(cheapest / level.budgetStep);
    const last = Math.floor((cheapest + dearest) / 2 / level.budgetStep);
    if (first <= last) return { lines, budget: pick(rng, Array.from({ length: last - first + 1 }, (_, i) => (first + i) * level.budgetStep)) };
  }
  throw failed();
}

/**
 * A round's trips.
 * @param {'easy'|'medium'|'hard'} levelId
 * @param {number} count
 * @param {() => number} rng
 * @param {Parameters<typeof generateTrip>[2]} data
 * @returns {Trip[]}
 */
export function generateTrips(levelId, count, rng, data) {
  if (!Number.isInteger(count) || count < 1) throw new GameError('BAD_COUNT', 'count must be a whole number of 1 or more', { count });
  return Array.from({ length: count }, () => generateTrip(levelId, rng, data));
}

/**
 * Which tag to take on each line to spend the least.
 * @param {Trip} trip
 * @returns {number[]}
 */
export const cheapestPicks = (trip) => trip.lines.map((line) => line.prices.indexOf(Math.min(...line.prices)));

/**
 * What the chosen tags cost, counting the quantity on each line. Lines with nothing chosen cost nothing.
 *
 * @param {Trip} trip
 * @param {Picks} picks
 * @returns {number}
 * @throws {GameError} 'BAD_PICK' when a pick is not one of the line's tags.
 */
export function basketTotal(trip, picks) {
  return trip.lines.reduce((total, line, i) => {
    const chosen = picks[i];
    if (chosen === null || chosen === undefined) return total;
    const price = line.prices[chosen];
    if (price === undefined) throw new GameError('BAD_PICK', `${line.name} has no tag number ${chosen}`, { name: line.name, chosen });
    return total + price * line.quantity;
  }, 0);
}

/**
 * @param {Trip} trip
 * @returns {Shopping} The child at the shelf, nothing chosen yet.
 */
export const startShopping = (trip) => Object.freeze({
  trip, phase: 'basket', basketWrong: 0, leftWrong: 0, spent: null, revealedBasket: false, revealedLeft: false,
});

const moved = (state, changes) => Object.freeze({ ...state, ...changes });

function expectPhase(state, phase) {
  if (state.phase !== phase) throw new GameError('WRONG_PHASE', `Expected the ${phase} step but the trip is at "${state.phase}"`, { phase: state.phase });
}

/**
 * The child presses "Pay".
 * - `incomplete`: something on the list has no tag chosen (`missing` names them); no try is used.
 * - `paid`: the basket fits in the money, so the money left comes next.
 * - `over`: it costs `over` rupees too much; the child may swap and try again, `MAX_BASKET_RETRIES` times.
 * - `revealed`: the last retry also cost too much. `picks` is the cheapest basket, which is bought instead.
 *
 * @param {Shopping} state
 * @param {Picks} picks
 * @returns {{ kind: 'incomplete'|'paid'|'over'|'revealed', state: Shopping, missing?: string[], over?: number, picks?: number[] }}
 */
export function submitBasket(state, picks) {
  expectPhase(state, 'basket');
  const { trip } = state;
  const missing = trip.lines.filter((_, i) => picks[i] === null || picks[i] === undefined).map((line) => line.name);
  if (missing.length > 0) return { kind: 'incomplete', state, missing };
  const total = basketTotal(trip, picks);
  if (total <= trip.budget) return { kind: 'paid', state: moved(state, { phase: 'left', spent: total }) };
  const over = total - trip.budget;
  const basketWrong = state.basketWrong + 1;
  if (basketWrong <= MAX_BASKET_RETRIES) return { kind: 'over', state: moved(state, { basketWrong }), over };
  const best = cheapestPicks(trip);
  return { kind: 'revealed', state: moved(state, { basketWrong, phase: 'left', spent: basketTotal(trip, best), revealedBasket: true }), over, picks: best };
}

/**
 * The child says how much money is left.
 * `invalid` (not a whole number) costs nothing; `revealed` means the third wrong answer, so the till says it.
 *
 * @param {Shopping} state
 * @param {string|number} typed
 * @returns {{ kind: 'invalid'|'right'|'wrong'|'revealed', state: Shopping, left?: number, wrongCount?: number }}
 */
export function submitLeft(state, typed) {
  expectPhase(state, 'left');
  const amount = parseAmount(typed);
  if (amount === null) return { kind: 'invalid', state };
  const left = state.trip.budget - state.spent;
  if (amount === left) return { kind: 'right', state: moved(state, { phase: 'done' }), left };
  const leftWrong = state.leftWrong + 1;
  if (leftWrong >= MAX_LEFT_TRIES) return { kind: 'revealed', state: moved(state, { leftWrong, phase: 'done', revealedLeft: true }), left };
  return { kind: 'wrong', state: moved(state, { leftWrong }), left, wrongCount: leftWrong };
}

/**
 * How a finished trip went, in the same words as a sale in the shop.
 *
 * @param {Shopping} state
 * @returns {import('./scoring.js').SaleStatus} `first`: both answers right first time; `retry`: right after a wrong one; `failed`: an answer
 *   had to be shown.
 */
export function tripStatus(state) {
  expectPhase(state, 'done');
  if (state.revealedBasket || state.revealedLeft) return 'failed';
  return state.basketWrong + state.leftWrong === 0 ? 'first' : 'retry';
}

/** The key a level's shopping stars are saved under, apart from the other ways of playing. */
export const shoppingStarsKey = (levelId) => `shop-${levelId}`;
