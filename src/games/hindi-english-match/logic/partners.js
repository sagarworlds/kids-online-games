import { GameError } from '../../../engine/utils/errors.js';
import { DEFAULT_LANGUAGE, ENGLISH, LANGUAGES, LANGUAGE_IDS, wordIn } from './languages.js';

/**
 * A card can show one of two things opposite its English word: the word in Hindi or Marathi, or, for a child who cannot read those yet,
 * the picture of the thing. This module is what the two have in common, so the deck, the menu and the board need not care which it is.
 *
 * @typedef {import('./languages.js').LanguageId|'pic'} PartnerId
 */

/**
 * The choice that matches a picture with its English word. `voice` is English because a picture card that is tapped says the English word
 * for what it shows; there is no tag, since a picture is not mistaken for a word.
 */
export const PICTURES = Object.freeze({ id: 'pic', name: 'Picture', choice: 'Pictures', label: '🍎 🐶', voice: ENGLISH.voice, tag: '' });

/** Everything English can be matched with, in the order the menu offers it. */
export const PARTNERS = Object.freeze({ ...LANGUAGES, [PICTURES.id]: PICTURES });
export const PARTNER_IDS = Object.freeze([...LANGUAGE_IDS, PICTURES.id]);

/** @param {string} id @returns {boolean} Whether this choice is the pictures, not a language. */
export const isPictures = (id) => id === PICTURES.id;

/**
 * @param {string} id
 * @returns {Readonly<{ id: PartnerId, name: string, choice?: string, label: string, voice: string, tag: string }>}
 * @throws {GameError} 'UNKNOWN_PARTNER'
 */
export function getPartner(id) {
  if (!Object.hasOwn(PARTNERS, id)) throw new GameError('UNKNOWN_PARTNER', `Unknown thing to match English with: "${id}"`, { id });
  return PARTNERS[id];
}

/**
 * What a pair shows on this side: its word in a language, or its picture.
 * @param {Record<string, any>} pair
 * @param {PartnerId} partnerId
 * @returns {string|null} `null` when the pair has none (a few pairs have no picture, or no Marathi word), so a round leaves it out.
 */
export function faceOf(pair, partnerId) {
  if (!isPictures(partnerId)) return wordIn(pair, partnerId);
  return typeof pair.image === 'string' && pair.image !== '' ? pair.image : null;
}

/**
 * The speech voice for what a card says when it is tapped.
 * @param {PartnerId|'en'} side The `lang` of a card.
 * @returns {string} A language code such as "mr-IN".
 * @throws {GameError} 'UNKNOWN_PARTNER'
 */
export const voiceOf = (side) => (side === 'en' ? ENGLISH.voice : getPartner(side).voice);

/**
 * The key a choice's stars are saved under. Hindi keeps the plain level id, as every save made before there was a second choice has it, so
 * nothing already earned is lost; the others add their id.
 * @param {PartnerId} partnerId
 * @param {'easy'|'medium'|'hard'} levelId
 * @returns {string}
 */
export const levelKey = (partnerId, levelId) => (partnerId === DEFAULT_LANGUAGE ? levelId : `${partnerId}-${levelId}`);

/**
 * What a child chose last, read from a save's `extra`, which can hold anything, so it is never trusted. The key is still called `language`,
 * as saves made before there were pictures have it.
 * @param {any} extra
 * @returns {PartnerId}
 */
export function readPartner(extra) {
  const id = extra?.language;
  return typeof id === 'string' && Object.hasOwn(PARTNERS, id) ? /** @type {PartnerId} */ (id) : DEFAULT_LANGUAGE;
}

/**
 * @param {any} extra
 * @param {PartnerId} partnerId
 * @returns {object} A new `extra` that remembers the choice; the rest of `extra` is kept.
 * @throws {GameError} 'UNKNOWN_PARTNER'
 */
export function withPartner(extra, partnerId) {
  getPartner(partnerId);
  return { ...(extra && typeof extra === 'object' ? extra : {}), language: partnerId };
}

/**
 * Whether these pairs have enough different faces to deal a round. Two pairs with the same picture count once, because two cards that look
 * the same cannot be told apart.
 * @param {readonly Record<string, any>[]} pairs
 * @param {PartnerId} partnerId
 * @param {number} count Pairs the round needs.
 * @returns {boolean}
 */
export function canFill(pairs, partnerId, count) {
  const faces = new Set(pairs.map((pair) => faceOf(pair, partnerId)).filter((face) => face !== null));
  return faces.size >= count;
}
