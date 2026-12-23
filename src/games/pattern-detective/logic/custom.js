/**
 * A pattern a child makes for a friend: the choices they can make, whether those make a fair puzzle yet, and the case built from
 * them. Pure rules, no DOM. The case is built by the same functions as the generated cases, so a made puzzle is hinted and offered
 * wrong cards in the same way.
 */
import { GameError } from '../../../engine/utils/errors.js';
import { MAX_NUMBER } from './levels.js';
import { indexOfItem } from './equality.js';
import { repeatingPuzzle } from './generators/repeating.js';
import { ADDING, TAKING_AWAY, stepPuzzle } from './generators/arithmetic.js';
import { ratioPuzzle } from './generators/multiply.js';

/** The repeating part is two or three shapes, like the generated cases. */
export const UNIT_MIN = 2;
export const UNIT_MAX = 3;
/** Shapes are shown six at a time and numbers five: enough to see the rule, and short enough for a phone. */
export const SHAPE_PLACES = 6;
export const NUMBER_PLACES = 5;
export const MAX_STEP = 25;
/** 12, 24, 48, 96, 192: the largest first number whose doubling still stays within 200. */
export const MAX_DOUBLING_START = 12;

/** The number rules a child can choose from. `hasStep` says whether a size of jump is asked for. */
export const NUMBER_RULES = Object.freeze({
  add: Object.freeze({ id: 'add', label: 'Add', hasStep: true }),
  subtract: Object.freeze({ id: 'subtract', label: 'Take away', hasStep: true }),
  double: Object.freeze({ id: 'double', label: 'Double', hasStep: false }),
});

/**
 * @typedef {{ kind: 'shapes', unit: import('./equality.js').Token[], gap: number|null }} ShapeDraft
 * @typedef {{ kind: 'numbers', rule: 'add'|'subtract'|'double', start: number, step: number, gap: number|null }} NumberDraft
 * @typedef {ShapeDraft|NumberDraft} Draft
 * The child's choices so far. `gap` is the place to hide, counting from 0; null means the last one.
 */

/** @param {'shapes'|'numbers'} kind @returns {Draft} Where a new pattern of that kind starts. */
export const newDraft = (kind) => (kind === 'numbers'
  ? { kind, rule: 'add', start: 2, step: 3, gap: null }
  : { kind: 'shapes', unit: [], gap: null });

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * The first numbers that keep the whole sequence within 0 to 200.
 * @param {NumberDraft['rule']} rule
 * @param {number} step The size of each jump (not used by doubling).
 * @returns {{ min: number, max: number }}
 */
export function startRange(rule, step) {
  if (rule === 'double') return { min: 1, max: MAX_DOUBLING_START };
  const span = step * (NUMBER_PLACES - 1);
  return rule === 'add' ? { min: 0, max: MAX_NUMBER - span } : { min: span, max: MAX_NUMBER };
}

/** @param {Draft} draft @returns {number} How many places the pattern has. */
export const placesIn = (draft) => (draft.kind === 'numbers' ? NUMBER_PLACES : SHAPE_PLACES);

/**
 * The places that can be hidden. Enough stays in front of the gap for the friend to work the rule out: one whole repeating part, or
 * the two numbers that show the ratio of a doubling.
 * @param {Draft} draft
 * @returns {{ min: number, max: number }}
 */
export function gapRange(draft) {
  const max = placesIn(draft) - 1;
  if (draft.kind === 'numbers') return { min: draft.rule === 'double' ? 2 : 1, max };
  return { min: Math.max(draft.unit.length, UNIT_MIN), max };
}

/** @param {Draft} draft @returns {number} The place that is hidden. */
export function gapOf(draft) {
  const { min, max } = gapRange(draft);
  return clamp(draft.gap ?? max, min, max);
}

/**
 * Brings the numbers back inside their limits after one of them changed (a bigger jump leaves less room for the first number), so
 * that a number pattern can never be an impossible one.
 * @param {Draft} draft
 * @returns {Draft} A new draft; shapes are returned as they are.
 */
export function tidy(draft) {
  if (draft.kind !== 'numbers') return draft;
  const step = clamp(draft.step, 1, MAX_STEP);
  const { min, max } = startRange(draft.rule, step);
  return { ...draft, step, start: clamp(draft.start, min, max) };
}

/**
 * Why a pattern cannot be given to a friend yet, in words for the child.
 * @param {Draft} draft
 * @returns {string|null} null when it is ready.
 */
export function draftProblem(draft) {
  if (draft.kind === 'numbers') return null; // `tidy` keeps numbers inside their limits
  if (draft.unit.length < UNIT_MIN) return 'Add at least two shapes to make a part that repeats.';
  if (draft.unit.every((token) => indexOfItem([draft.unit[0]], token) === 0)) return 'Use at least two different shapes or colours.';
  return null;
}

/**
 * The whole pattern, the hidden place included, as the maker sees it.
 * @param {Draft} draft
 * @returns {import('./equality.js').Item[]} Empty until the child has added a shape.
 */
export function draftItems(draft) {
  const places = Array.from({ length: placesIn(draft) }, (_, i) => i);
  if (draft.kind === 'shapes') return draft.unit.length ? places.map((i) => draft.unit[i % draft.unit.length]) : [];
  const { rule, start, step } = draft;
  return places.map((i) => {
    if (rule === 'double') return start * 2 ** i;
    return rule === 'add' ? start + step * i : start - step * i;
  });
}

/**
 * The case the friend gets.
 * @param {Draft} draft
 * @param {() => number} rng Chooses and orders the wrong cards.
 * @returns {import('./puzzle.js').Puzzle}
 * @throws {GameError} 'BAD_PATTERN' if the draft is not ready (see `draftProblem`).
 */
export function buildCustomPuzzle(draft, rng) {
  const problem = draftProblem(draft);
  if (problem) throw new GameError('BAD_PATTERN', problem, { draft });
  const missingIndex = gapOf(draft);
  if (draft.kind === 'shapes') return repeatingPuzzle(draft.unit, { length: SHAPE_PLACES, missingIndex }, rng);

  const { rule, start: first, step } = tidy(draft);
  if (rule === 'double') return ratioPuzzle({ first, ratio: 2, length: NUMBER_PLACES, missingIndex }, rng);
  return stepPuzzle(rule === 'add' ? ADDING : TAKING_AWAY, { first, step, length: NUMBER_PLACES, missingIndex }, rng);
}
