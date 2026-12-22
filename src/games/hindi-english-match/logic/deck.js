import { GameError } from '../../../engine/utils/errors.js';
import { shuffle } from '../../../engine/utils/random.js';
import { DEFAULT_LANGUAGE, similarTagOf } from './languages.js';
import { faceOf, getPartner, isPictures } from './partners.js';

/**
 * @typedef {{
 *   id: number, pairId: string, lang: import('./partners.js').PartnerId|'en', text: string, spoken: string, image: string,
 *   state: 'down'|'up'|'matched'
 * }} Card
 * `lang` is the language of the word, or `pic` for a picture card, whose `text` is the picture. `spoken` is what a tap on the face-up card
 * says (a picture card says the English word). `image` is the small picture drawn under a word, if any.
 */

/**
 * Keeps one pair for each face, the first in the given order. Two cards that look the same cannot be told apart, and one picture serves two
 * words (🌸 is both "Pink" and "Flower").
 */
function oneOfEachFace(pairs, partner) {
  const seen = new Set();
  return pairs.filter((pair) => {
    const face = faceOf(pair, partner);
    if (seen.has(face)) return false;
    seen.add(face);
    return true;
  });
}

/**
 * Picks which pairs go in the deck. With `preferSimilar`, complete groups of look-alike words in the language (in Hindi आम / आँख,
 * दादा / दादी) are taken first, because mixing them up is what makes the Hard level hard.
 */
function choosePairs(pairs, count, rng, preferSimilar, partner) {
  const pool = oneOfEachFace(shuffle(rng, pairs), partner);
  if (!preferSimilar) return pool.slice(0, count);

  const chosen = [];
  const groups = new Map();
  for (const pair of pool) {
    const tag = similarTagOf(pair, partner);
    if (tag) groups.set(tag, [...(groups.get(tag) ?? []), pair]);
  }
  for (const group of shuffle(rng, [...groups.values()])) {
    if (group.length >= 2 && chosen.length + group.length <= count) chosen.push(...group);
  }
  for (const pair of pool) {
    if (chosen.length >= count) break;
    if (!chosen.includes(pair)) chosen.push(pair);
  }
  return chosen;
}

/** The two cards of a pair: what the child's choice shows (a word or a picture), and the English word. */
function cardsFor(pair, partner) {
  const pictures = isPictures(partner);
  const face = /** @type {string} */ (faceOf(pair, partner));
  // A picture under the English word would give the answer away when the other card is a picture.
  const image = pictures ? '' : pair.image ?? '';
  return [
    { pairId: pair.pairId, lang: partner, text: face, spoken: pictures ? pair.en : face, image },
    { pairId: pair.pairId, lang: 'en', text: pair.en, spoken: pair.en, image },
  ];
}

/**
 * Builds a shuffled deck with exactly two cards per pair: one in the language (Hindi unless another is asked for) or its picture, and one
 * English. Cards match by `pairId`, never by text, so the same English word can appear in different topics.
 *
 * @param {readonly import('./pairs.js').WordPair[]} pairs The pool to draw from. A pair with no word in the language, or no picture when
 *   pictures are asked for, is not used.
 * @param {number} count How many pairs to use.
 * @param {() => number} rng
 * @param {{ preferSimilar?: boolean, needImages?: boolean, partner?: import('./partners.js').PartnerId }} [options] `needImages`: the
 *   level shows pictures under the words, so use only pairs that have one (when there are enough of them), instead of leaving some cards bare.
 * @returns {Card[]} 2 x count cards, all face down, ids 0..2*count-1 in board order.
 * @throws {GameError} 'NOT_ENOUGH_PAIRS' if the pool has fewer than `count` pairs with different faces, 'UNKNOWN_PARTNER'.
 */
export function buildDeck(pairs, count, rng, { preferSimilar = false, needImages = false, partner = DEFAULT_LANGUAGE } = {}) {
  getPartner(partner);
  const usable = pairs.filter((p) => faceOf(p, partner) !== null);
  const available = oneOfEachFace(usable, partner).length;
  if (!Number.isInteger(count) || count < 1 || count > available) {
    throw new GameError('NOT_ENOUGH_PAIRS', `Need ${count} pairs but only ${available} are available`, { count, available, partner });
  }
  const withImages = needImages ? usable.filter((p) => p.image) : usable;
  const pool = withImages.length >= count ? withImages : usable;
  const cards = choosePairs(pool, count, rng, preferSimilar, partner).flatMap((pair) => cardsFor(pair, partner));
  // Fisher–Yates (inside `shuffle`): every order is equally likely.
  return shuffle(rng, cards).map((card, id) => ({ id, ...card, state: 'down' }));
}
