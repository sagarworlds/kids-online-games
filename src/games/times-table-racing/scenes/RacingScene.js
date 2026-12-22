import { Scene } from '../../../engine/Scene.js';

/**
 * @typedef {{ levelId: 'easy'|'medium'|'hard', tables: number[], players?: 1|2 }} RaceSetup `players` is 1 unless two children race.
 * @typedef {RaceSetup & {
 *   summary: import('../logic/race.js').RaceSummary,
 *   ghost: { run: import('../logic/ghost.js').GhostRun, isDefault: boolean }
 * }} RaceOutcome
 * @typedef {RaceSetup & { winner: number, timeMs: number, racers: { correct: number, wrong: number }[] }} DuelOutcome
 * @typedef {{
 *   menu: (options?: { players?: 1|2 }) => void,
 *   play: (setup: RaceSetup) => void | Promise<void>,
 *   results: (outcome: RaceOutcome) => void,
 *   duelResults: (outcome: DuelOutcome) => void,
 *   view: { supported: boolean, mode: () => '3d'|'2d', choose: (mode: '3d'|'2d') => void, fallBack: () => void }
 * }} Routes
 * Navigation between this game's scenes, built in `main.js` so scenes never import each other. `play` opens the race in the
 * child's chosen view (3D or 2D); `view` is what the menu uses to show and change that choice, and what a 3D race uses to say
 * "carry on in 2D for the rest of this visit" (`fallBack`) without changing what the child chose.
 */

/** Base for Times-Table Racing's scenes: a Scene that can navigate. */
export class RacingScene extends Scene {
  /**
   * @param {import('../../../engine/Scene.js').Services} services
   * @param {Routes} routes
   */
  constructor(services, routes) {
    super(services);
    this.routes = routes;
  }

  /**
   * Where `element` is inside this scene's layer: where to draw on the game canvas behind it.
   * @param {HTMLElement} element
   * @returns {{ x: number, y: number, w: number, h: number }}
   */
  rectOf(element) {
    const origin = this.ui.getBoundingClientRect();
    const box = element.getBoundingClientRect();
    return { x: box.left - origin.left, y: box.top - origin.top, w: box.width, h: box.height };
  }
}
