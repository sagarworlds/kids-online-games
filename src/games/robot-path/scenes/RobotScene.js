import { Scene } from '../../../engine/Scene.js';

/**
 * @typedef {{ levelId?: number, made?: MadeLevel, resume?: { program: import('../logic/interpreter.js').Program } }} PuzzleParams
 * Either a numbered level (`levelId`) or a made one. `resume` carries the blocks a child had built when they switch between
 * the 3D and 2D views.
 *
 * @typedef {{
 *   level: import('../logic/levels.js').Level,
 *   title: string,
 *   onSolved: (result: { blocks: number, collected: number, totalGems: number }) => void,
 *   back?: { label: string, onClick: () => void }
 * }} MadeLevel
 * A level a child made: what the puzzle screen shows and where it goes when it is solved. Nothing about it is saved.
 *
 * @typedef {{
 *   map: () => void,
 *   puzzle: (params: PuzzleParams) => void | Promise<void>,
 *   complete: (params: { levelId: number, result: { blocks: number, collected: number, totalGems: number } }) => void,
 *   make: (params?: { draft?: import('../logic/draft.js').Draft, solved?: number }) => void,
 *   handover: (params: { draft: import('../logic/draft.js').Draft }) => void,
 *   friendDone: (params: { level: import('../logic/levels.js').Level, result: { blocks: number, collected: number, totalGems: number }, replay: () => void }) => void,
 *   view: { supported: boolean, mode: () => '3d'|'2d', choose: (mode: '3d'|'2d') => void },
 *   fallBack: (params: PuzzleParams) => void
 * }} Routes
 * Navigation between this game's scenes, built in `main.js` so scenes never import each other. `puzzle` opens a level in
 * the child's chosen view (3D or 2D); `view` is what the map and the 3D puzzle use to show and change that choice;
 * `fallBack` is for a 3D puzzle that cannot go on: it opens the same level in 2D for the rest of the visit, without
 * changing what the child chose.
 *
 * @typedef {{ worlds: import('../logic/levels.js').World[], levels: import('../logic/levels.js').Level[] }} GameData
 * The validated contents of levels.json.
 */

/** Base for Robot Path's scenes: a Scene that can navigate and knows the level data. */
export class RobotScene extends Scene {
  /**
   * @param {import('../../../engine/Scene.js').Services} services
   * @param {Routes} routes
   * @param {GameData} data
   */
  constructor(services, routes, data) {
    super(services);
    this.routes = routes;
    this.data = data;
  }
}
