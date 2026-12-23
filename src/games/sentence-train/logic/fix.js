/**
 * "Fix the sentence": the words are already in order, but the capital letters and the mark at the end are wrong, and the child puts them
 * right. Everything here is pure: a puzzle is made from a sentence, and each move gives a new one.
 *
 * @typedef {'.'|'?'|'!'} Mark
 * @typedef {{
 *   words: readonly string[], mark: Mark|null, locked: readonly boolean[], markLocked: boolean
 * }} FixBoard
 * `words` are the words as they are on the train (without the end mark); `locked` words and a locked mark were put right by a hint.
 * @typedef {{ ok: true } | { ok: false, reason: 'incomplete' } | { ok: false, reason: 'wrong', wrongWords: number[], wrongMark: boolean }} FixResult
 */

import { pick } from '../../../engine/utils/random.js';
import { getLevel } from './levels.js';

export const MARKS = Object.freeze(['.', '?', '!']);

export const MARK_NAMES = Object.freeze({ '.': 'full stop', '?': 'question mark', '!': 'exclamation mark' });

/** How many of each kind of mistake the results list. */
export const FIX_MISTAKES = Object.freeze(['capital', 'mark']);

/** @param {string} word @returns {boolean} Whether its first letter is a capital. */
export const isCapital = (word) => word[0] !== word[0].toLowerCase();

/** @param {string} word @param {boolean} capital @returns {string} The word with a capital or a small first letter. */
export const setCapital = (word, capital) => (capital ? word[0].toUpperCase() : word[0].toLowerCase()) + word.slice(1);

/**
 * The right answer: the sentence's words without the end mark, and the mark.
 * @param {import('./sentences.js').SentenceEntry} entry
 * @returns {{ words: string[], mark: Mark }}
 */
export function answerFor(entry) {
  const last = entry.words[entry.words.length - 1];
  return { words: [...entry.words.slice(0, -1), last.slice(0, -1)], mark: /** @type {Mark} */ (last.slice(-1)) };
}

function freeze(words, mark, locked, markLocked) {
  return Object.freeze({ words: Object.freeze(words), mark, locked: Object.freeze(locked), markLocked });
}

/**
 * The sentence with every first letter small and no end mark. Where the level asks for it, one word that should be small has a capital it
 * must lose, so "make everything capital" is not an answer.
 *
 * @param {import('./sentences.js').SentenceEntry} entry
 * @param {string} levelId
 * @param {() => number} rng
 * @returns {FixBoard}
 */
export function makePuzzle(entry, levelId, rng) {
  const answer = answerFor(entry);
  const words = answer.words.map((word) => setCapital(word, false));
  if (getLevel(levelId).fix.wrongCapital) {
    // Only words that should be small, and never the first one, which should not be.
    const small = answer.words.map((word, i) => i).filter((i) => i > 0 && !isCapital(answer.words[i]));
    if (small.length > 0) {
      const i = pick(rng, small);
      words[i] = setCapital(words[i], true);
    }
  }
  return freeze(words, null, words.map(() => false), false);
}

/**
 * Makes a word's first letter capital, or small again. A word a hint put right cannot be changed.
 * @param {FixBoard} board
 * @param {number} index
 * @returns {FixBoard} The same board when the word is locked or there is no such word.
 */
export function toggleCapital(board, index) {
  if (!Number.isInteger(index) || index < 0 || index >= board.words.length || board.locked[index]) return board;
  const words = [...board.words];
  words[index] = setCapital(words[index], !isCapital(words[index]));
  return freeze(words, board.mark, [...board.locked], board.markLocked);
}

/**
 * Puts a mark at the end, or takes it away with `null`.
 * @param {FixBoard} board
 * @param {Mark|null} mark
 * @returns {FixBoard} The same board when nothing changes (a hint locked it, or it is already there).
 */
export function placeMark(board, mark) {
  if (board.markLocked || board.mark === mark) return board;
  return freeze([...board.words], mark, [...board.locked], false);
}

/**
 * @param {FixBoard} board
 * @param {import('./sentences.js').SentenceEntry} entry
 * @returns {FixResult}
 */
export function checkFix(board, entry) {
  if (board.mark === null) return { ok: false, reason: 'incomplete' };
  const answer = answerFor(entry);
  const wrongWords = board.words.map((word, i) => i).filter((i) => board.words[i] !== answer.words[i]);
  const wrongMark = board.mark !== answer.mark;
  if (wrongWords.length === 0 && !wrongMark) return { ok: true };
  return { ok: false, reason: 'wrong', wrongWords, wrongMark };
}

/** What to look at in the words that are wrong, without giving away which letter to change. */
function capitalHelp(wrongWords, entry) {
  const answer = answerFor(entry);
  if (wrongWords.includes(0)) return 'A sentence starts with a capital letter.';
  const name = wrongWords.find((i) => isCapital(answer.words[i]));
  if (name !== undefined) return answer.words[name] === 'I' ? 'The word "I" is always a capital letter.' : 'A name starts with a capital letter.';
  return 'Only the first word, names and "I" start with a capital letter.';
}

/**
 * What the train driver says after a wrong whistle.
 * @param {{ wrongWords: readonly number[], wrongMark: boolean }} result
 * @param {import('./sentences.js').SentenceEntry} entry
 * @returns {string}
 */
export function fixHelp({ wrongWords, wrongMark }, entry) {
  const parts = [];
  if (wrongWords.length > 0) parts.push(capitalHelp(wrongWords, entry));
  if (wrongMark) parts.push('Is it telling, asking or showing surprise? Choose the end mark to match.');
  return parts.join(' ');
}

/**
 * Puts the first wrong thing right and locks it: the words from the left, then the mark.
 * @param {FixBoard} board
 * @param {import('./sentences.js').SentenceEntry} entry
 * @returns {{ board: FixBoard, word: number } | { board: FixBoard, mark: Mark } | null} Null when everything is already right.
 */
export function hintFix(board, entry) {
  const answer = answerFor(entry);
  const index = board.words.findIndex((word, i) => word !== answer.words[i]);
  if (index >= 0) {
    const words = [...board.words];
    words[index] = answer.words[index];
    const locked = [...board.locked];
    locked[index] = true;
    return { board: freeze(words, board.mark, locked, board.markLocked), word: index };
  }
  if (board.mark !== answer.mark) return { board: freeze([...board.words], answer.mark, [...board.locked], true), mark: answer.mark };
  return null;
}

/** The board as it should be, locks and all. @param {FixBoard} board @param {import('./sentences.js').SentenceEntry} entry @returns {FixBoard} */
export function solveFix(board, entry) {
  const answer = answerFor(entry);
  return freeze([...answer.words], answer.mark, [...board.locked], board.markLocked);
}
