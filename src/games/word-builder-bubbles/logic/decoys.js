import { shuffle } from '../../../engine/utils/random.js';
import { SCRIPTS } from './scripts.js';

/**
 * Chooses wrong letters for the bubbles. A decoy is never a letter that is in the word, otherwise popping it would
 * (correctly) fill a slot and it would not be a decoy at all. They are all different from each other.
 *
 * With `similar` (Hard) the decoys are picked first from letters that look like letters of the word (b for d, m for n;
 * की for का), which is the real mix-up in spelling; any gap is filled with other letters.
 *
 * @param {string|readonly string[]} word Its letters or units.
 * @param {number} count
 * @param {() => number} rng
 * @param {{ similar?: boolean, script?: Readonly<import('./scripts.js').Script>, alphabet?: readonly string[] }} [options]
 *   `alphabet` is where the other decoys come from (by default the script's own).
 * @returns {string[]} `count` distinct units, none in `word`.
 */
export function chooseDecoys(word, count, rng, { similar = false, script = SCRIPTS.latin, alphabet = script.alphabet([]) } = {}) {
  const inWord = new Set(word);
  const decoys = [];
  const take = (letter) => {
    if (decoys.length < count && !inWord.has(letter) && !decoys.includes(letter)) decoys.push(letter);
  };
  if (similar) {
    const lookAlikes = shuffle(rng, [...inWord].flatMap((letter) => script.lookAlikes(letter)));
    for (const letter of lookAlikes) take(letter);
  }
  for (const letter of shuffle(rng, alphabet)) take(letter);
  return decoys;
}
