import { turn } from './interpreter.js';
import { START_DIR } from './levels.js';

/**
 * A level a child is making: a square board drawn with the same characters as levels.json (see `parseLevels`), in the
 * look and with the blocks of one of the four worlds. Every function here returns a new draft and leaves its input alone.
 *
 * @typedef {{ world: number, size: number, map: string[] }} Draft
 * @typedef {'wall'|'gem'|'robot'|'goal'|'erase'} Tool
 * @typedef {'NEEDED'|'OCCUPIED'|'TOO_MANY_GEMS'} PlaceProblem
 *   NEEDED: the robot and the battery cannot be wiped away; OCCUPIED: one of them is on that square already;
 *   TOO_MANY_GEMS: the board has {@link MAX_GEMS}.
 */

/** Board sides a child can choose. Six squares are the most that stay at least 48px each across a 320px phone. */
export const SIZES = Object.freeze([5, 6]);
export const MAX_GEMS = 5;

const ARROWS = Object.freeze(Object.fromEntries(Object.entries(START_DIR).map(([arrow, dir]) => [dir, arrow])));

/** @param {string} ch @returns {boolean} Whether this square holds the robot. */
export const isRobot = (ch) => Object.hasOwn(START_DIR, ch);

/** @param {Draft} draft @returns {number} */
export const countGems = (draft) => draft.map.join('').split('*').length - 1;

const withCell = (map, x, y, ch) => map.map((row, j) => (j === y ? row.slice(0, x) + ch + row.slice(x + 1) : row));

/** Where the robot (or the battery) stands, or null. @returns {{ x: number, y: number }|null} */
function find(map, matches) {
  for (let y = 0; y < map.length; y++) {
    const x = [...map[y]].findIndex(matches);
    if (x >= 0) return { x, y };
  }
  return null;
}

/**
 * A fresh board: the robot bottom left facing up and the battery top right, so there is already a small puzzle to change.
 * @param {{ world: number, size?: number }} options
 * @returns {Draft}
 */
export function createDraft({ world, size = SIZES[0] }) {
  const empty = Array.from({ length: size }, () => '.'.repeat(size));
  return { world, size, map: withCell(withCell(empty, 0, size - 1, ARROWS.N), size - 1, 0, 'G') };
}

/**
 * Puts the chosen thing on a square. A rock or a gem tapped again is taken off; the robot tapped again turns to the right.
 *
 * @param {Draft} draft
 * @param {{ x: number, y: number }} at
 * @param {Tool} tool
 * @returns {{ draft: Draft, problem: PlaceProblem|null }} With a problem, the draft comes back unchanged.
 */
export function place(draft, { x, y }, tool) {
  const here = draft.map[y][x];
  const refused = (problem) => ({ draft, problem });
  const changed = (map) => ({ draft: { ...draft, map }, problem: null });
  const occupied = isRobot(here) || here === 'G';

  if (tool === 'erase') return occupied ? refused('NEEDED') : changed(withCell(draft.map, x, y, '.'));
  if (tool === 'wall' || tool === 'gem') {
    const ch = tool === 'wall' ? '#' : '*';
    if (occupied) return refused('OCCUPIED');
    if (here === ch) return changed(withCell(draft.map, x, y, '.'));
    if (tool === 'gem' && countGems(draft) >= MAX_GEMS) return refused('TOO_MANY_GEMS');
    return changed(withCell(draft.map, x, y, ch));
  }
  if (tool === 'robot') {
    if (isRobot(here)) return changed(withCell(draft.map, x, y, ARROWS[turn(START_DIR[here], 'right')]));
    if (here === 'G') return refused('OCCUPIED');
    const old = find(draft.map, isRobot);
    return changed(withCell(withCell(draft.map, old.x, old.y, '.'), x, y, draft.map[old.y][old.x]));
  }
  // The battery.
  if (here === 'G') return changed(draft.map);
  if (isRobot(here)) return refused('OCCUPIED');
  const old = find(draft.map, (ch) => ch === 'G');
  return changed(withCell(withCell(draft.map, old.x, old.y, '.'), x, y, 'G'));
}

/**
 * Makes the board bigger or smaller, keeping the bottom-left corner (where a new board's robot starts) where it is: rows
 * come and go at the top, columns on the right. A robot or battery that would be left off the board moves to a free corner.
 *
 * @param {Draft} draft
 * @param {number} size One of {@link SIZES}.
 * @returns {Draft}
 */
export function resize(draft, size) {
  if (size === draft.size) return draft;
  const extra = size - draft.size;
  const rows = extra > 0 ? [...Array.from({ length: extra }, () => '.'.repeat(draft.size)), ...draft.map] : draft.map.slice(-extra);
  let map = rows.map((row) => (row + '.'.repeat(Math.max(extra, 0))).slice(0, size));

  const corners = { robot: [[0, size - 1], [0, 0], [size - 1, size - 1]], goal: [[size - 1, 0], [size - 1, size - 1], [0, 0]] };
  const restore = (kind, ch, present) => {
    if (find(map, present)) return;
    const [x, y] = corners[kind].find(([cx, cy]) => !isRobot(map[cy][cx]) && map[cy][cx] !== 'G');
    map = withCell(map, x, y, ch);
  };
  const robot = find(draft.map, isRobot);
  restore('robot', draft.map[robot.y][robot.x], isRobot);
  restore('goal', 'G', (ch) => ch === 'G');
  return { ...draft, size, map };
}

/** @returns {string} Which way the robot faces, in words. @param {string} ch A robot square's character. */
export const facing = (ch) => ({ N: 'up', E: 'right', S: 'down', W: 'left' })[START_DIR[ch]];
