import { GameError } from '../../../engine/utils/errors.js';

/**
 * The languages a card can show opposite English (pictures are the other choice, see partners.js). `id` is the key of the word in
 * `data/pairs.json` and the language tag put on the page, so a screen reader says the word in the right voice. English is not a choice: it is
 * always the other half of a pair.
 *
 * @typedef {'hi'|'mr'} LanguageId
 * @typedef {{ id: LanguageId, name: string, label: string, voice: string, tag: string, example: string }} Language
 *   `label` is the language's name in its own script (for the menu), `voice` the language code of the speech voice, `tag` the short mark
 *   on a card, which says the language by more than its tint, and `example` the word for "apple" the menu shows as an example.
 */

/** @type {Readonly<Record<LanguageId, Readonly<Language>>>} */
export const LANGUAGES = Object.freeze({
  hi: Object.freeze({ id: 'hi', name: 'Hindi', label: 'हिन्दी', voice: 'hi-IN', tag: 'हिं', example: 'सेब' }),
  mr: Object.freeze({ id: 'mr', name: 'Marathi', label: 'मराठी', voice: 'mr-IN', tag: 'मरा', example: 'सफरचंद' }),
});
export const LANGUAGE_IDS = Object.freeze(Object.keys(LANGUAGES));
/** The language the game was made for, and the one a child gets until they choose another. */
export const DEFAULT_LANGUAGE = 'hi';

/** The other half of every pair. */
export const ENGLISH = Object.freeze({ id: 'en', name: 'English', voice: 'en-IN', tag: 'EN' });

/**
 * @param {string} id
 * @returns {Readonly<Language>}
 * @throws {GameError} 'UNKNOWN_LANGUAGE'
 */
export function getLanguage(id) {
  if (!Object.hasOwn(LANGUAGES, id)) throw new GameError('UNKNOWN_LANGUAGE', `Unknown language "${id}"`, { id });
  return LANGUAGES[id];
}

/**
 * The word a pair has in a language.
 * @param {Record<string, any>} pair
 * @param {LanguageId} languageId
 * @returns {string|null} `null` when the pair has none (a few family words have no single Marathi word, so those pairs are left out of it).
 */
export const wordIn = (pair, languageId) => (typeof pair[languageId] === 'string' && pair[languageId] !== '' ? pair[languageId] : null);

/**
 * The tag that groups look-alike words in a language, such as आम / आँख in Hindi. Hindi's is `similar`; another language's is `similar` and
 * its capitalised id (`similarMr`), because words that look alike in one language rarely do in another.
 * @param {Record<string, any>} pair
 * @param {LanguageId} languageId
 * @returns {string|undefined}
 */
export function similarTagOf(pair, languageId) {
  return languageId === DEFAULT_LANGUAGE ? pair.similar : pair[`similar${languageId.charAt(0).toUpperCase()}${languageId.slice(1)}`];
}
