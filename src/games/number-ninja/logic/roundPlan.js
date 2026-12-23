/**
 * How each kind of round is set up. The play screen is the same for all of them; only what it is given differs.
 *
 * - `stars`: the ordinary round, 20 sums of the chosen kinds and then a boss star.
 * - `daily`: today's challenge, the same round with the level's sums fixed by the day, so trying again is a fair race against your best score.
 * - `practice`: the sums missed before, one at a time and slowly, with no shields to lose and no boss.
 *
 * @typedef {'stars'|'daily'|'practice'} RoundKind
 */
import { GameError } from '../../../engine/utils/errors.js';
import { createRng, shuffle } from '../../../engine/utils/random.js';
import { dailySeed } from './daily.js';
import { LEVELS, getLevel } from './levels.js';

/** A practice round is calm: one star on screen, falling slowly, never speeding up. */
export const PRACTICE_LEVEL = Object.freeze({
  ...LEVELS.easy, id: 'practice', label: 'Practice', fallTime: Object.freeze({ start: 16, min: 16 }), maxOnScreen: 1,
});

/**
 * @param {{
 *   kind?: RoundKind, levelId: 'easy'|'medium'|'hard', ops: readonly import('./levels.js').Op[], rng: () => number,
 *   day?: string, sums?: readonly import('./mistakes.js').PracticeSum[]
 * }} choice `day` (see `dayKey`) is needed for the daily challenge and `sums` for practice.
 * @returns {Omit<ConstructorParameters<typeof import('./round.js').NinjaRound>[0], 'lanes'>} The options for a new `NinjaRound`.
 * @throws {GameError} 'UNKNOWN_ROUND_KIND', 'NO_DAY' for a challenge without a day, or 'NOTHING_TO_PRACTISE' for practice without sums.
 */
export function planRound({ kind = 'stars', levelId, ops, rng, day, sums = [] }) {
  if (kind === 'stars') return { levelId, ops, rng, boss: true };
  if (kind === 'daily') {
    if (!day) throw new GameError('NO_DAY', 'The daily challenge needs the day', { kind });
    // Every kind of sum the level has, whatever is picked on the menu, so the challenge is the same for everyone on that level.
    return { levelId, ops: [...getLevel(levelId).ops], rng: createRng(dailySeed(day, levelId)), boss: true };
  }
  if (kind === 'practice') {
    if (sums.length === 0) throw new GameError('NOTHING_TO_PRACTISE', 'There are no missed sums to practise', { kind });
    const queue = shuffle(rng, sums);
    return {
      levelId: PRACTICE_LEVEL.id, level: PRACTICE_LEVEL, ops: [...new Set(sums.map((sum) => sum.op))], rng,
      totalProblems: queue.length, loseShields: false, nextSum: () => queue.shift(),
    };
  }
  throw new GameError('UNKNOWN_ROUND_KIND', `Unknown kind of round "${kind}"`, { kind });
}
