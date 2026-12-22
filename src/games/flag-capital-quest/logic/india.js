import { GameError, invalidData } from '../../../engine/utils/errors.js';
import { pick, shuffle } from '../../../engine/utils/random.js';
import { EXPLORED_AT, TRIP_LENGTH } from './levels.js';

/**
 * The India pack: the 28 states and their capitals, asked as four-choice questions. It shares the trip's length, stars and "answered right
 * twice" rule with the world quiz, but has no map: a map of the states would have to draw borders that are disputed.
 *
 * @typedef {{ code: string, name: string, capital: string[], level: 'easy'|'medium', fact: string }} State
 *   `capital` lists every accepted capital; `code` is an id of this game ("IN-KA").
 * @typedef {{ kind: 'capital'|'state', code: string, options: { code: string, label: string }[] }} StateQuestion
 *   `capital`: "What is the capital of …?", the options are capitals. `state`: "… is the capital of which state?", the options are states.
 *   The right option is the one whose code is `code`.
 */

const FILE = 'india.json';
const OPTION_COUNT = 4;

/** @type {Readonly<Record<'easy'|'medium'|'hard', Readonly<{ id: string, label: string, blurb: string, states: readonly string[], reverse: boolean }>>>} */
export const INDIA_LEVELS = Object.freeze({
  easy: Object.freeze({ id: 'easy', label: 'Easy', blurb: 'Capitals of 12 well-known states', states: Object.freeze(['easy']), reverse: false }),
  medium: Object.freeze({ id: 'medium', label: 'Medium', blurb: 'Capitals of all 28 states', states: Object.freeze(['easy', 'medium']), reverse: false }),
  hard: Object.freeze({ id: 'hard', label: 'Hard', blurb: 'All 28 states, and which state a capital is in', states: Object.freeze(['easy', 'medium']), reverse: true }),
});

/** Stars for each India level are kept apart from the world quiz's, under these keys. */
export const indiaStarsKey = (levelId) => `india-${levelId}`;

/**
 * @param {string} id
 * @returns {(typeof INDIA_LEVELS)['easy']}
 * @throws {GameError} 'UNKNOWN_LEVEL'
 */
export function getIndiaLevel(id) {
  const level = INDIA_LEVELS[id];
  if (!level) throw new GameError('UNKNOWN_LEVEL', `Unknown level "${id}"`, { id });
  return level;
}

/**
 * @param {any} data
 * @returns {{ states: State[] }}
 * @throws {GameError} 'INVALID_DATA' naming the field.
 */
export function validateStates(data) {
  if (!Array.isArray(data?.states) || data.states.length === 0) invalidData(FILE, 'states', 'must be a non-empty array');
  const codes = new Set();
  const names = new Set();
  data.states.forEach((s, i) => {
    const at = `states[${i}]`;
    if (typeof s?.code !== 'string' || !/^IN-[A-Z]{2}$/.test(s.code)) invalidData(FILE, `${at}.code`, 'must look like IN-KA');
    if (codes.has(s.code)) invalidData(FILE, `${at}.code`, `"${s.code}" appears twice`);
    codes.add(s.code);
    if (typeof s.name !== 'string' || !s.name || names.has(s.name)) invalidData(FILE, `${at}.name`, 'must be a name not used before');
    names.add(s.name);
    if (!Array.isArray(s.capital) || s.capital.length === 0 || s.capital.some((c) => typeof c !== 'string' || !c)) invalidData(FILE, `${at}.capital`, 'must be a list of names');
    if (s.level !== 'easy' && s.level !== 'medium') invalidData(FILE, `${at}.level`, 'must be easy or medium');
    if (typeof s.fact !== 'string' || s.fact.length < 20 || !/[.!]$/.test(s.fact)) invalidData(FILE, `${at}.fact`, 'must be one sentence ending in a full stop');
  });
  return data;
}

/** A capital two states share (Chandigarh) cannot be asked as "which state", which would have two right answers. */
export function capitalIsShared(state, states) {
  return states.some((other) => other.code !== state.code && other.capital.some((c) => state.capital.includes(c)));
}

/**
 * @param {'capital'|'state'} kind
 * @param {State} state
 * @param {readonly State[]} states Every state; wrong choices come from all of them.
 * @param {() => number} rng
 * @returns {StateQuestion}
 */
export function makeStateQuestion(kind, state, states, rng) {
  const others = shuffle(rng, states.filter((s) => s.code !== state.code));
  if (kind === 'state') {
    const options = [state, ...others.slice(0, OPTION_COUNT - 1)].map((s) => ({ code: s.code, label: s.name }));
    return { kind, code: state.code, options: shuffle(rng, options) };
  }
  // No button may show one of this state's capitals, or repeat another button's.
  const used = new Set(state.capital);
  const wrong = [];
  for (const other of others) {
    const label = other.capital[0];
    if (wrong.length < OPTION_COUNT - 1 && !used.has(label)) { used.add(label); wrong.push({ code: other.code, label }); }
  }
  return { kind, code: state.code, options: shuffle(rng, [{ code: state.code, label: pick(rng, state.capital) }, ...wrong]) };
}

/**
 * One round: ten questions, each about a different state of the level. States not yet learnt (answered right twice) come first.
 *
 * @param {{ states: readonly State[], levelId: 'easy'|'medium'|'hard', progress: import('./progress.js').Progress, rng: () => number, count?: number }} options
 * @returns {StateQuestion[]}
 * @throws {GameError} 'UNKNOWN_LEVEL', or 'NO_STATES' if the level has fewer states than questions.
 */
export function buildStatesRound({ states, levelId, progress, rng, count = TRIP_LENGTH }) {
  const level = getIndiaLevel(levelId);
  const pool = states.filter((s) => level.states.includes(s.level));
  if (pool.length < count) throw new GameError('NO_STATES', `${levelId} has ${pool.length} states, too few for ${count} questions`, { levelId });
  const learnt = (s) => (progress[s.code]?.correct ?? 0) >= EXPLORED_AT;
  const queue = [...shuffle(rng, pool.filter((s) => !learnt(s))), ...shuffle(rng, pool.filter(learnt))];
  return shuffle(rng, queue.slice(0, count)).map((state) => {
    const reverse = level.reverse && !capitalIsShared(state, states) && rng() < 0.5;
    return makeStateQuestion(reverse ? 'state' : 'capital', state, states, rng);
  });
}

/** The words of a question. @param {StateQuestion} question @param {State} state The state it is about. */
export const questionText = (question, state) =>
  question.kind === 'state' ? `${state.capital[0]} is the capital of which state?` : `What is the capital of ${state.name}?`;
