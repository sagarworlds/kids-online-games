import { Scene } from '../../../engine/Scene.js';

/**
 * @typedef {{
 *   plant: import('../logic/plants.js').PlantType, levelId: 'easy'|'medium'|'hard',
 *   state: import('../logic/simulation.js').PlantState, seed: number
 * }} RoundResult
 * @typedef {{
 *   menu: () => void,
 *   play: (choice: { plantId: string, levelId: 'easy'|'medium'|'hard' }) => void,
 *   results: (result: RoundResult) => void,
 *   trio: (choice: { levelId: 'medium'|'hard' }) => void,
 *   trioResults: (result: { levelId: 'medium'|'hard', pots: import('../logic/trio.js').Pot[], seed: number }) => void,
 *   explain: () => void,
 *   view: { supported: boolean, mode: () => '3d'|'2d', choose: (mode: '3d'|'2d') => void, fallBack: () => void }
 * }} Routes
 * Navigation between this game's scenes, built in `main.js` so scenes never import each other. `view` is the child's choice of 3D or 2D
 * (see `engine/three/view.js`). `trio` is the garden of three plants, which is flat only,
 * and `explain` shows how plants make their food.
 *
 * @typedef {{ plants: import('../logic/plants.js').PlantType[] }} PlantData
 */

/** Base for Plant Grower's scenes: a Scene that can navigate and knows the plant types. */
export class PlantScene extends Scene {
  /**
   * @param {import('../../../engine/Scene.js').Services} services
   * @param {Routes} routes
   * @param {PlantData} data
   */
  constructor(services, routes, data) {
    super(services);
    this.routes = routes;
    this.data = data;
  }

  /** @param {string} id @returns {import('../logic/plants.js').PlantType|undefined} */
  plant(id) {
    return this.data.plants.find((p) => p.id === id);
  }
}
