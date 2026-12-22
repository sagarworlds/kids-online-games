import { GameError } from '../../../engine/utils/errors.js';
import { isPictures } from './partners.js';

/**
 * @typedef {{
 *   id: 'easy'|'medium'|'hard', label: string, blurb: string, pairs: number, cols: number,
 *   pictures: boolean, tinted: boolean, similarWords: boolean
 * }} LevelConfig
 * `pictures`: show a small picture under each word. `tinted`: Hindi cards orange, English blue (Easy only).
 * `similarWords`: prefer pairs whose Hindi words look alike (आम / आँख), which makes mismatches easier to make.
 */

/** @type {Readonly<Record<'easy'|'medium'|'hard', Readonly<LevelConfig>>>} */
export const LEVELS = Object.freeze({
  easy: Object.freeze({ id: 'easy', label: 'Easy', blurb: '6 pairs, with pictures', pairs: 6, cols: 4, pictures: true, tinted: true, similarWords: false }),
  medium: Object.freeze({ id: 'medium', label: 'Medium', blurb: '8 pairs, no pictures', pairs: 8, cols: 4, pictures: false, tinted: false, similarWords: false }),
  hard: Object.freeze({ id: 'hard', label: 'Hard', blurb: '10 pairs, look-alike words', pairs: 10, cols: 5, pictures: false, tinted: false, similarWords: true }),
});

export const LEVEL_IDS = Object.freeze(Object.keys(LEVELS));
/** The topic option that draws pairs from every topic. */
export const MIXED = 'Mixed';
/** "Practice" mode shows every card for this long before flipping them down. */
export const PEEK_SECONDS = 5;
/** A wrong pair stays visible this long before flipping back. */
export const FLIP_BACK_SECONDS = 1;
/**
 * The smallest a word may be made, as a share of its size in the stylesheet, to fit its card. The stylesheet's sizes are large (21px English
 * and 25px Devanagari on a phone, 38px and 46px on a desktop), and 45% of a phone's is 9px and 11px. That is below what any word needs: the
 * longest ("Pomegranate", "Grandmother") fit the narrowest card that has four columns at 10.5px. A word that would need less than the floor is
 * let break at a hyphen, or last of all in the middle, rather than made smaller.
 */
export const LEAST_WORD_SCALE = 0.45;

/**
 * @param {string} id
 * @returns {Readonly<LevelConfig>}
 * @throws {GameError} 'UNKNOWN_LEVEL'
 */
export function getLevel(id) {
  const level = LEVELS[id];
  if (!level) throw new GameError('UNKNOWN_LEVEL', `Unknown level "${id}"`, { id });
  return level;
}

/**
 * The line under a level's name on the menu. With pictures there is no small picture under a word and no look-alike words, so only the number
 * of pairs and the two colours of Easy tell the levels apart.
 * @param {string} id
 * @param {import('./partners.js').PartnerId} partner
 * @returns {string}
 * @throws {GameError} 'UNKNOWN_LEVEL'
 */
export function hintFor(id, partner) {
  const level = getLevel(id);
  if (!isPictures(partner)) return level.blurb;
  return `${level.pairs} pairs${level.tinted ? ', two colours' : ''}`;
}
