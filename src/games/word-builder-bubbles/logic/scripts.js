/**
 * How each writing system's words are broken into bubbles and slots. The game asks a word pack's script instead of knowing about
 * languages itself, so another script is another entry here.
 *
 * @typedef {{
 *   id: 'latin'|'devanagari',
 *   lang: string|null,
 *   nativeName: string|null,
 *   voice: string,
 *   unitName: string,
 *   split: (word: string) => string[],
 *   isWord: (word: string) => boolean,
 *   rule: string,
 *   lengths: Readonly<Record<'easy'|'medium'|'hard', readonly [number, number]>>|null,
 *   blurbs: Readonly<Record<'easy'|'medium'|'hard', string>>|null,
 *   display: (unit: string) => string,
 *   clueText: (clue: string) => string,
 *   alphabet: (words: readonly string[]) => readonly string[],
 *   lookAlikes: (unit: string) => string[],
 *   typed: boolean,
 *   note: string|null,
 * }} Script
 * `lang` marks the script's own text for screen readers and fonts (null for English). `split` gives a word's bubbles and slots in order.
 * `lengths` is how many units a word has at each level (null: the levels' own letter counts), and `blurbs` the menu lines that say so.
 * `alphabet` is where wrong bubbles come from, `lookAlikes` the ones Hard picks first. `typed`: a letter typed on the keyboard pops its
 * bubble. `note` is shown on the menu under the word packs.
 */

const ALPHABET = Object.freeze('abcdefghijklmnopqrstuvwxyz'.split(''));

/** Letters that are easy to mix up, in print or when you write them back to front. */
const CONFUSABLE_LETTERS = {
  b: 'dpq', d: 'bqp', p: 'qbd', q: 'pdg', m: 'nwh', n: 'mhu', u: 'nvw', v: 'uwy', w: 'vmu', i: 'ljt',
  l: 'itj', f: 'tlj', t: 'fli', a: 'oec', o: 'aec', c: 'eoa', e: 'cao', g: 'qyj', h: 'nbm', k: 'xhy',
  s: 'zc', z: 's', x: 'ky', y: 'gvj', j: 'ilg', r: 'nm',
};

/** The virama joins the consonant after it onto the one before, so both belong to one akshar (क्ष, त्त). */
const VIRAMA = '\u094D';

/**
 * Splits a Devanagari word into akshars: a consonant or vowel together with its vowel signs, dots and joined consonants, which is what
 * a child reads and writes as one unit. Splitting by code point would give bubbles holding a lone vowel sign.
 *
 * @param {string} word
 * @returns {string[]}
 */
export function splitAksharas(word) {
  const units = [];
  for (const char of word) {
    const joins = units.length > 0 && (/\p{M}/u.test(char) || units.at(-1).endsWith(VIRAMA));
    if (joins) units[units.length - 1] += char;
    else units.push(char);
  }
  return units;
}

/** Vowel signs a child mixes up: short and long (ि ी, ु ू), and the others. */
const VOWEL_SIGNS = ['ा', 'ि', 'ी', 'ु', 'ू', 'े', 'ो'];
/** Consonants that look or sound alike, both ways round. */
const TWIN_CONSONANTS = twins([['ब', 'व'], ['घ', 'ध'], ['भ', 'म'], ['थ', 'य'], ['ट', 'ठ'], ['ड', 'ढ'], ['प', 'ष']]);
/** Vowels that differ only in length or a stroke. */
const TWIN_VOWELS = twins([['अ', 'आ'], ['इ', 'ई'], ['उ', 'ऊ'], ['ए', 'ऐ'], ['ओ', 'औ']]);

function twins(pairs) {
  return Object.fromEntries(pairs.flatMap(([a, b]) => [[a, b], [b, a]]));
}

/**
 * Akshars easy to mistake for this one: the same consonant with another vowel sign (की for का) or its twin consonant with the same one
 * (वा for बा). Akshars with joined consonants are left alone.
 *
 * @param {string} akshar
 * @returns {string[]}
 */
function devanagariLookAlikes(akshar) {
  if (akshar.includes(VIRAMA)) return [];
  const syllable = akshar.match(/^([क-ह]़?)([ा-ौ]?)([ँ-ः]?)$/u);
  if (!syllable) {
    const twin = TWIN_VOWELS[akshar[0]];
    return twin ? [twin + akshar.slice(1)] : [];
  }
  const [, consonant, sign, mark] = syllable;
  const otherSigns = ['', ...VOWEL_SIGNS].filter((other) => other !== sign).map((other) => consonant + other + mark);
  const twin = TWIN_CONSONANTS[consonant];
  return twin ? [twin + sign + mark, ...otherSigns] : otherSigns;
}

/** @type {Readonly<Record<'latin'|'devanagari', Readonly<Script>>>} */
export const SCRIPTS = Object.freeze({
  latin: Object.freeze({
    id: 'latin',
    lang: null,
    nativeName: null,
    voice: 'en-IN',
    unitName: 'letters',
    split: (word) => word.split(''),
    isWord: (word) => /^[a-z]+$/.test(word),
    rule: 'must be lowercase letters a to z only',
    lengths: null,
    blurbs: null,
    display: (letter) => letter.toUpperCase(),
    clueText: (clue) => clue,
    alphabet: () => ALPHABET,
    lookAlikes: (letter) => (CONFUSABLE_LETTERS[letter] ?? '').split(''),
    typed: true,
    note: null,
  }),
  devanagari: Object.freeze({
    id: 'devanagari',
    lang: 'hi',
    nativeName: 'हिंदी',
    voice: 'hi-IN',
    unitName: 'akshars',
    split: splitAksharas,
    // Devanagari letters and signs, in the one normal form (so that two spellings of a letter cannot both be in the list).
    isWord: (word) => /^[\u0901-\u0963]+$/u.test(word) && word === word.normalize('NFC'),
    rule: 'must be Devanagari letters and signs, in their usual (NFC) form',
    lengths: Object.freeze({ easy: [2, 2], medium: [3, 3], hard: [4, 6] }),
    blurbs: Object.freeze({ easy: '2 akshars, first one given', medium: '3 akshars, picture only', hard: '4 or more akshars, clue words only' }),
    display: (akshar) => akshar,
    // The clue is the English word; the child spells it in Hindi.
    clueText: (clue) => `In Hindi: ${clue}`,
    alphabet: (words) => [...new Set(words.flatMap(splitAksharas))],
    lookAlikes: devanagariLookAlikes,
    // A Latin keyboard cannot type akshars, so keyboard players choose a bubble with the arrow keys.
    typed: false,
    note: 'Hindi words are built from akshars, such as क, मा or त्ता. With a keyboard, the arrow keys choose a bubble and Enter pops it.',
  }),
});

/**
 * @param {{ script?: string }} pack A word pack; one without a script is in Latin letters.
 * @returns {Readonly<Script>|undefined} undefined for a script the game does not know.
 */
export function scriptOf(pack) {
  return SCRIPTS[pack.script ?? 'latin'];
}
