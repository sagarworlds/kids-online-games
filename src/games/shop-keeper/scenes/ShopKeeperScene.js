import { Scene } from '../../../engine/Scene.js';

/**
 * @typedef {{
 *   customer: string, bill: number, paid: number, changeDue: number,
 *   status: import('../logic/scoring.js').SaleStatus, smart: boolean, pieces: number, fewest: number|null, score: number
 * }} SaleResult
 * @typedef {{
 *   levelId: 'easy'|'medium'|'hard', saleDay?: boolean, sales: import('../logic/saleGenerator.js').Sale[], index: number, results: SaleResult[]
 * }} Round
 * `saleDay`: the round is a Sale day one (every item has a percent off, and the child works out the bill).
 * @typedef {{
 *   trip: number, budget: number, spent: number, left: number, status: import('../logic/scoring.js').SaleStatus, score: number
 * }} TripResult
 * @typedef {{
 *   levelId: 'easy'|'medium'|'hard', trips: import('../logic/shopping.js').Trip[], index: number, results: TripResult[]
 * }} ShoppingRound
 * A round where the child is the customer.
 * @typedef {{
 *   menu: (options?: { role?: 'keeper'|'shopper' }) => void,
 *   play: (round: Round) => void,
 *   results: (round: Round) => void,
 *   shop: (round: ShoppingRound) => void,
 *   shopResults: (round: ShoppingRound) => void
 * }} Routes
 * Navigation between this game's scenes, built in `main.js` so scenes never import each other.
 *
 * @typedef {{ currency: import('../logic/currency.js').Currency, items: import('../logic/items.js').Item[] }} ShopData
 */

/** Base for Shop Keeper's scenes: a Scene that can navigate and knows the currency and the item list. */
export class ShopKeeperScene extends Scene {
  /**
   * @param {import('../../../engine/Scene.js').Services} services
   * @param {Routes} routes
   * @param {ShopData} data
   */
  constructor(services, routes, data) {
    super(services);
    this.routes = routes;
    this.data = data;
  }
}
