import { GameError } from '../../../engine/utils/errors.js';

/**
 * The ways Lights Out can be played. A variant says two things, which jars one tap flips and what a solved board looks like; the sizes,
 * the pars, the stars per puzzle, Undo, Restart and the hints are the same code for all of them.
 *
 * @typedef {readonly (readonly [number, number])[]} Offsets The jars a tap flips, as [rows, columns] from the jar that was tapped.
 * @typedef {{
 *   id: 'out'|'on'|'cross', label: string, hint: string, intro: string, offsets: Offsets, goalLit: boolean,
 *   tapText: string, solvedText: string, reminder: string
 * }} Variant `goalLit` is the state every jar must be in when the puzzle is solved. `reminder` is what the puzzle says is different in this
 *   way of playing; it has to be short enough for one line on a small phone.
 */

/** A tap flips the jar and the jars above, below, left and right of it. */
export const PLUS = Object.freeze([[0, 0], [-1, 0], [1, 0], [0, -1], [0, 1]].map(Object.freeze));
/** A tap flips the jar and the four jars touching its corners (an X shape). */
export const CRISS_CROSS = Object.freeze([[0, 0], [-1, -1], [-1, 1], [1, -1], [1, 1]].map(Object.freeze));

/** @type {Readonly<Record<'out'|'on'|'cross', Readonly<Variant>>>} */
export const VARIANTS = Object.freeze({
  out: Object.freeze({
    id: 'out', label: 'Lights Out', hint: 'All dark', offsets: PLUS, goalLit: false,
    intro: 'Tap a jar to flip it and the jars next to it. Set every firefly free by turning all the lights off!',
    tapText: 'Tap a jar to flip it and the jars next to it.',
    solvedText: 'All the fireflies are free!',
    reminder: '',
  }),
  on: Object.freeze({
    id: 'on', label: 'Lights On', hint: 'All glowing', offsets: PLUS, goalLit: true,
    intro: 'Tap a jar to flip it and the jars next to it. Get a firefly glowing in every single jar!',
    tapText: 'Tap a jar to flip it and the jars next to it.',
    solvedText: 'Every jar is glowing!',
    reminder: 'Light every jar.',
  }),
  cross: Object.freeze({
    id: 'cross', label: 'Criss-cross', hint: 'Corners flip', offsets: CRISS_CROSS, goalLit: false,
    intro: 'The tricky one: a tap flips the jar and the jars touching its corners, in an X. Turn all the lights off!',
    tapText: 'Tap a jar to flip it and the jars touching its corners.',
    solvedText: 'All the fireflies are free!',
    reminder: 'A tap flips the corners too.',
  }),
});

export const VARIANT_IDS = Object.freeze(Object.keys(VARIANTS));

/**
 * @param {string} id
 * @returns {Readonly<Variant>}
 * @throws {GameError} 'UNKNOWN_VARIANT'
 */
export function getVariant(id) {
  if (!Object.hasOwn(VARIANTS, id)) throw new GameError('UNKNOWN_VARIANT', `Unknown way of playing "${id}"`, { id });
  return VARIANTS[id];
}

/**
 * The key a variant's stars are saved under. The original game keeps the plain level id it has always used, so stars earned before the
 * other ways of playing existed are still there.
 *
 * @param {string} levelId
 * @param {string} [variantId]
 * @returns {string}
 * @throws {GameError} 'UNKNOWN_VARIANT'
 */
export function starsKey(levelId, variantId = 'out') {
  const { id } = getVariant(variantId);
  return id === 'out' ? levelId : `${id}-${levelId}`;
}
