import { forSaving, readMistakes, withMistake, withoutMistake } from '../logic/mistakes.js';

/**
 * The child's list of missed sums, kept in the game's save under `extra.mistakes`. It takes the reward service as a dependency, so it works
 * with anything that can read and update a save.
 */
export class MistakeStore {
  #rewards;
  #slug;

  /** @param {{ rewards: import('../../../engine/services/RewardService.js').RewardService, slug: string }} options */
  constructor({ rewards, slug }) {
    this.#rewards = rewards;
    this.#slug = slug;
  }

  /** @returns {import('../logic/mistakes.js').PracticeSum[]} The sums to practise, newest first; damaged entries are left out. */
  load() {
    return readMistakes(this.#rewards.getSave(this.#slug).extra?.mistakes);
  }

  /** Adds a sum whose star landed. @param {{ a: number, b: number, op: string }} star */
  remember(star) {
    this.#save(withMistake(this.load(), star));
  }

  /** Takes off a sum that has now been answered. @param {{ a: number, b: number, op: string }} star */
  forget(star) {
    this.#save(withoutMistake(this.load(), star));
  }

  #save(sums) {
    this.#rewards.update(this.#slug, (save) => { save.extra = { ...save.extra, mistakes: forSaving(sums) }; });
  }
}
