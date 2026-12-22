import { GameError } from '../../../engine/utils/errors.js';
import { shuffle } from '../../../engine/utils/random.js';
import { equals } from './fraction.js';
import { MAX_RETRIES } from './levels.js';

/**
 * Sharing problems: "share 3 pizzas between 4 friends". The child cuts every pizza the same way, hands the slices round, and says what
 * fraction of a pizza each friend got, which is where 3 ÷ 4 = 3/4 comes from. Pure rules, no DOM.
 *
 * @typedef {'easy'|'medium'|'hard'} LevelId
 * @typedef {{ pizzas: number, friends: number }} Problem
 * @typedef {{
 *   id: LevelId, label: string, blurb: string, friends: readonly number[], maxPizzas: number, moreThanOneEach: boolean,
 *   cuts: readonly number[]
 * }} SharingLevel  `moreThanOneEach`: there may be more pizzas than friends, so a share is more than a whole one. `cuts` always
 *   includes every number in `friends`, so that every problem can be shared.
 * @typedef {{ problem: Problem, wrong: number }} ShareAttempt  `wrong` counts the answers already rejected.
 */

/** @type {Readonly<Record<LevelId, Readonly<SharingLevel>>>} */
export const SHARING_LEVELS = Object.freeze({
  easy: Object.freeze({ id: 'easy', label: 'Easy', blurb: 'Share between 2, 4 or 8', friends: Object.freeze([2, 4, 8]), maxPizzas: 3, moreThanOneEach: false, cuts: Object.freeze([2, 4, 8]) }),
  medium: Object.freeze({ id: 'medium', label: 'Medium', blurb: 'Share between 3, 4 or 6', friends: Object.freeze([3, 4, 6]), maxPizzas: 5, moreThanOneEach: false, cuts: Object.freeze([2, 3, 4, 6, 8, 12]) }),
  hard: Object.freeze({ id: 'hard', label: 'Hard', blurb: 'Fifths too, and sometimes more than one each', friends: Object.freeze([3, 5, 8]), maxPizzas: 7, moreThanOneEach: true, cuts: Object.freeze([3, 4, 5, 6, 8, 10]) }),
});

export const PROBLEMS_PER_ROUND = 6;

/**
 * Where a sharing round's stars are saved, apart from the pizza orders'.
 * @param {LevelId} levelId
 * @returns {string}
 */
export const sharingStarsKey = (levelId) => `share-${levelId}`;

/**
 * @param {string} id
 * @returns {Readonly<SharingLevel>}
 * @throws {GameError} 'UNKNOWN_LEVEL'
 */
export function getSharingLevel(id) {
  const level = SHARING_LEVELS[id];
  if (!level) throw new GameError('UNKNOWN_LEVEL', `Unknown sharing level "${id}"`, { id });
  return level;
}

/**
 * Every problem a level can ask. A share that comes to a whole number of pizzas ("6 between 3") is left out: there is nothing to cut.
 * @param {LevelId} levelId
 * @returns {Problem[]}
 */
export function allProblems(levelId) {
  const { friends, maxPizzas, moreThanOneEach } = getSharingLevel(levelId);
  return friends.flatMap((people) => Array.from({ length: maxPizzas }, (_, i) => i + 1)
    .filter((pizzas) => pizzas % people !== 0 && (moreThanOneEach || pizzas < people))
    .map((pizzas) => ({ pizzas, friends: people })));
}

/**
 * A round's problems, all different.
 * @param {LevelId} levelId
 * @param {number} count
 * @param {() => number} rng
 * @returns {Problem[]}
 * @throws {GameError} 'BAD_COUNT' when the level has fewer different problems than asked for.
 */
export function generateProblems(levelId, count, rng) {
  const all = allProblems(levelId);
  if (!Number.isInteger(count) || count < 1 || count > all.length) {
    throw new GameError('BAD_COUNT', `${levelId} has ${all.length} different sharing problems, so a round cannot have ${count}`, { levelId, count });
  }
  return shuffle(rng, all).slice(0, count);
}

/**
 * Handing the slices round, one each in turn until there are not enough for another round.
 * @param {Problem} problem
 * @param {number} cut Slices each pizza is cut into.
 * @returns {{ slices: number, each: number, left: number }} `left` is what could not be handed round: the cut is fair when it is 0.
 */
export function shareOut({ pizzas, friends }, cut) {
  const slices = pizzas * cut;
  return { slices, each: Math.floor(slices / friends), left: slices % friends };
}

/**
 * The fraction typed in two boxes, or null when either is not a whole number (of up to 3 digits) or the bottom one is 0.
 * @param {string} top
 * @param {string} bottom
 * @returns {{ num: number, den: number }|null}
 */
export function parseShare(top, bottom) {
  const whole = (text) => (/^\d{1,3}$/.test(text.trim()) ? Number(text.trim()) : null);
  const num = whole(top);
  const den = whole(bottom);
  return num === null || den === null || den === 0 ? null : { num, den };
}

/** @param {Problem} problem @returns {Readonly<ShareAttempt>} */
export const startSharing = (problem) => Object.freeze({ problem, wrong: 0 });

/**
 * What an answer does. Any fraction of the same size as pizzas/friends is right ("6/8" for 3 pizzas between 4). The same tries as for an order:
 * two more after a wrong answer, then the answer is shown.
 *
 * @param {ShareAttempt} attempt
 * @param {{ num: number, den: number }} answer
 * @returns {{ kind: 'right'|'wrong'|'revealed', attempt: ShareAttempt, status?: import('./scoring.js').OrderStatus, retriesLeft?: number }}
 */
export function answerShare(attempt, answer) {
  const { problem, wrong } = attempt;
  if (equals(answer, { num: problem.pizzas, den: problem.friends })) return { kind: 'right', attempt, status: wrong === 0 ? 'first' : 'retry' };
  const next = Object.freeze({ problem, wrong: wrong + 1 });
  if (next.wrong > MAX_RETRIES) return { kind: 'revealed', attempt: next, status: 'failed' };
  return { kind: 'wrong', attempt: next, retriesLeft: MAX_RETRIES - next.wrong + 1 };
}
