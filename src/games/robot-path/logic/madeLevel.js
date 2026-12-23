import { GameError } from '../../../engine/utils/errors.js';
import { MAX_GEMS, SIZES, countGems } from './draft.js';
import { MAX_BLOCK_LIMIT, parseMap } from './levels.js';
import { fewestPlainBlocks, reachableSquares } from './solve.js';

/**
 * A child's own level: turned into a playable {@link Level}, and saved as (and read back from) a JSON file. A file, and the
 * copy kept in the save, can hold anything, so everything read is checked against the same rules as the editor's.
 *
 * @typedef {import('./draft.js').Draft} Draft
 * @typedef {import('./levels.js').Level} Level
 * @typedef {import('./levels.js').World} World
 * @typedef {'NO_WAY'|'GEM_OUT_OF_REACH'|'TOO_LONG'} LevelProblem
 */

const FILE_APP = 'kids-learning-games';
const FILE_KIND = 'robot-path-level';
const FILE_VERSION = 1;
/** A level file is a few hundred bytes, so anything much bigger is not one. */
export const MAX_FILE_BYTES = 4096;
/** A made level lets the child try a few extra blocks beyond the shortest way, and never fewer than this many. */
const SPARE_BLOCKS = 4;
const FEWEST_SLOTS = 8;

const badFile = (problem) => {
  throw new GameError('BAD_LEVEL_FILE', `not a Robot Path level: ${problem}`);
};

/**
 * The level a draft describes, if it can be solved. Its world gives the look and the blocks (plus "Pick gem" when there are
 * gems), and its par is the shortest way with plain blocks, so three stars are always possible.
 *
 * @param {Draft} draft
 * @param {World[]} worlds
 * @returns {{ ok: true, level: Level }|{ ok: false, problem: LevelProblem }}
 * @throws {GameError} 'BAD_LEVEL_FILE' if the draft breaks the rules of a board, which the editor never produces.
 */
export function levelFromDraft(draft, worlds) {
  const { world, size, map } = readDraft(draft, worlds, { shape: 'draft' });
  const { start, goal, walls, gems } = parseMap(map, [size, size], (field, problem) => badFile(`${field} ${problem}`));
  const { allowed } = worlds.find((w) => w.id === world);
  const level = {
    id: 0, world, title: 'A made level', tip: '', size: [size, size], start, goal, walls, gems, par: 1, maxBlocks: MAX_BLOCK_LIMIT,
    allowed: gems.length > 0 && !allowed.includes('pick') ? [...allowed, 'pick'] : [...allowed],
  };

  const reachable = reachableSquares(level);
  if (!reachable.has(`${goal.x},${goal.y}`)) return { ok: false, problem: 'NO_WAY' };
  if (gems.some(([x, y]) => !reachable.has(`${x},${y}`))) return { ok: false, problem: 'GEM_OUT_OF_REACH' };
  const fewest = fewestPlainBlocks(level);
  if (fewest > MAX_BLOCK_LIMIT) return { ok: false, problem: 'TOO_LONG' };
  return { ok: true, level: { ...level, par: fewest, maxBlocks: Math.min(MAX_BLOCK_LIMIT, Math.max(fewest + SPARE_BLOCKS, FEWEST_SLOTS)) } };
}

/**
 * Checks a draft that came from a file or the save.
 *
 * @param {unknown} raw
 * @param {World[]} worlds
 * @param {{ shape?: 'file'|'draft' }} [options] A file also says what it is (`app`, `kind`, `version`).
 * @returns {Draft} A clean copy holding only what a draft has.
 * @throws {GameError} 'BAD_LEVEL_FILE', saying what is wrong.
 */
export function readDraft(raw, worlds, { shape = 'file' } = {}) {
  if (!raw || typeof raw !== 'object') badFile('it is not a level');
  if (shape === 'file') {
    if (raw.app !== FILE_APP || raw.kind !== FILE_KIND) badFile('it was not saved by Robot Path');
    if (raw.version !== FILE_VERSION) badFile(`version ${raw.version} is not one this game reads`);
  }
  if (!worlds.some((w) => w.id === raw.world)) badFile(`there is no world ${raw.world}`);
  if (!SIZES.includes(raw.size)) badFile(`the board size must be one of ${SIZES.join(', ')}`);
  parseMap(raw.map, [raw.size, raw.size], (field, problem) => badFile(`${field} ${problem}`));
  const draft = { world: raw.world, size: raw.size, map: [...raw.map] };
  if (countGems(draft) > MAX_GEMS) badFile(`it has more than ${MAX_GEMS} gems`);
  return draft;
}

/** @param {Draft} draft @returns {string} The text of the level's file. */
export function writeFile(draft) {
  const { world, size, map } = draft;
  return `${JSON.stringify({ app: FILE_APP, kind: FILE_KIND, version: FILE_VERSION, world, size, map }, null, 2)}\n`;
}

/**
 * @param {string} text What a chosen file holds.
 * @param {World[]} worlds
 * @returns {Draft}
 * @throws {GameError} 'BAD_LEVEL_FILE'.
 */
export function readFile(text, worlds) {
  if (text.length > MAX_FILE_BYTES) badFile(`it is ${text.length} characters, far more than a level`);
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error;
    badFile('it is not JSON');
  }
  return readDraft(raw, worlds);
}
