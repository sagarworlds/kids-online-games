import { GameError } from '../../../engine/utils/errors.js';
import { PLUS } from './variants.js';

/** @typedef {boolean[][]} Board  `true` = lit (a firefly in the jar). Indexed as board[row][column]. */

/**
 * @param {number} size
 * @param {boolean} [lit] Whether every jar starts lit.
 * @returns {Board} A board with every jar the same.
 */
export function createBoard(size, lit = false) {
  return Array.from({ length: size }, () => Array(size).fill(lit));
}

/**
 * Tapping a jar flips the jars its variant says: by default itself and its up, down, left and right neighbours. Corner and edge jars flip only
 * the neighbours that exist. Returns a new board (the input is never changed), which makes undo and the solver simple.
 *
 * @param {Board} board
 * @param {number} r Row, from 0.
 * @param {number} c Column, from 0.
 * @param {import('./variants.js').Offsets} [offsets] Which jars a tap flips (see `variants.js`).
 * @returns {Board}
 * @throws {GameError} 'OUT_OF_BOARD' if (r, c) is not on the board.
 */
export function toggle(board, r, c, offsets = PLUS) {
  const size = board.length;
  if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || c < 0 || r >= size || c >= size) {
    throw new GameError('OUT_OF_BOARD', `(${r}, ${c}) is not on a ${size}x${size} board`, { r, c, size });
  }
  const next = board.map((row) => row.slice());
  for (const [dr, dc] of offsets) {
    const rr = r + dr;
    const cc = c + dc;
    if (rr >= 0 && cc >= 0 && rr < size && cc < size) next[rr][cc] = !next[rr][cc];
  }
  return next;
}

/**
 * @param {Board} board
 * @param {boolean} [goalLit] The state every jar has to reach: dark (all fireflies free) unless the variant wants them all glowing.
 * @returns {boolean} True when every jar is in that state.
 */
export function isSolved(board, goalLit = false) {
  return board.every((row) => row.every((lit) => lit === goalLit));
}

/** @param {Board} board @returns {number} How many jars are lit. */
export function countLit(board) {
  return board.reduce((sum, row) => sum + row.filter(Boolean).length, 0);
}

/**
 * The jars that hold a firefly, in reading order. When the last move solves the puzzle these are the fireflies it set free.
 * @param {Board} board
 * @returns {Array<[number, number]>} `[row, column]` pairs.
 */
export function litCells(board) {
  return board.flatMap((row, r) => row.flatMap((lit, c) => (lit ? [[r, c]] : [])));
}

/**
 * The board you get by tapping the given jars on a solved board (all dark, or all lit when that is the goal).
 * @param {number} size
 * @param {readonly (readonly [number, number])[]} taps
 * @param {{ offsets?: import('./variants.js').Offsets, goalLit?: boolean }} [rules] A variant, or the parts of one that matter here.
 * @returns {Board}
 */
export function boardFromTaps(size, taps, { offsets = PLUS, goalLit = false } = {}) {
  return taps.reduce((board, [r, c]) => toggle(board, r, c, offsets), createBoard(size, goalLit));
}
