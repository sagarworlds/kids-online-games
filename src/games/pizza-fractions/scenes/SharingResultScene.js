import { ResultScene } from './ResultScene.js';
import { generateProblems, sharingStarsKey, PROBLEMS_PER_ROUND } from '../logic/sharing.js';

/** Results of a sharing round: the same screen as a round of orders, with its own stars and its own way to play again. */
export class SharingResultScene extends ResultScene {
  /**
   * @param {import('./PizzaScene.js').SharingRound} round
   * @returns {import('./ResultScene.js').ResultDetails}
   */
  describe(round) {
    const { levelId } = round;
    return {
      starsKey: sharingStarsKey(levelId),
      mode: 'Sharing pizzas between friends.',
      unsolved: 'not solved',
      again: () => this.routes.share({ levelId, problems: generateProblems(levelId, PROBLEMS_PER_ROUND, this.services.rng), index: 0, results: [] }),
      changeLevel: () => this.routes.menu({ sharing: true }),
    };
  }
}
