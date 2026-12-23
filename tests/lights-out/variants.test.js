import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createBoard, toggle, isSolved, boardFromTaps } from '../../src/games/lights-out/logic/board.js';
import { solve } from '../../src/games/lights-out/logic/solver.js';
import { generate, generateForLevel } from '../../src/games/lights-out/logic/puzzleGenerator.js';
import { newPuzzleState, tap, undo, restart } from '../../src/games/lights-out/logic/puzzleState.js';
import { hintTap } from '../../src/games/lights-out/logic/hint.js';
import { LEVEL_IDS, getLevel } from '../../src/games/lights-out/logic/levels.js';
import { VARIANTS, VARIANT_IDS, PLUS, CRISS_CROSS, getVariant, starsKey } from '../../src/games/lights-out/logic/variants.js';
import { createRng } from '../../src/engine/utils/random.js';

const lit = (board) => board.flatMap((row, r) => row.map((on, c) => (on ? `${r},${c}` : null)).filter(Boolean));
const applyTaps = (board, taps, offsets) => taps.reduce((b, [r, c]) => toggle(b, r, c, offsets), board);

// ---- the variants themselves ------------------------------------------------

test('there are three ways to play, each with words for the menu and the puzzle', () => {
  assert.deepEqual(VARIANT_IDS, ['out', 'on', 'cross']);
  for (const id of VARIANT_IDS) {
    const variant = getVariant(id);
    assert.equal(variant.id, id);
    for (const key of ['label', 'hint', 'intro', 'tapText', 'solvedText']) assert.ok(variant[key].length > 0, `${id}.${key}`);
    assert.equal(typeof variant.goalLit, 'boolean');
  }
  assert.equal(VARIANTS.out.reminder, '', 'the original game needs no reminder');
  assert.ok(VARIANTS.on.reminder && VARIANTS.cross.reminder, 'the other two say what is different');
  assert.throws(() => getVariant('diagonal'), { code: 'UNKNOWN_VARIANT' });
  assert.throws(() => getVariant('toString'), { code: 'UNKNOWN_VARIANT' });
});

test('the original game keeps its plain star keys, so stars already earned are kept; the others keep their own', () => {
  for (const level of LEVEL_IDS) {
    assert.equal(starsKey(level), level);
    assert.equal(starsKey(level, 'out'), level);
    assert.equal(starsKey(level, 'on'), `on-${level}`);
    assert.equal(starsKey(level, 'cross'), `cross-${level}`);
  }
  assert.throws(() => starsKey('easy', 'nope'), { code: 'UNKNOWN_VARIANT' });
});

test('every pattern includes the tapped jar and is symmetric (the solver relies on that)', () => {
  for (const offsets of [PLUS, CRISS_CROSS]) {
    const has = (dr, dc) => offsets.some(([a, b]) => a === dr && b === dc);
    assert.ok(has(0, 0));
    for (const [dr, dc] of offsets) assert.ok(has(-dr, -dc), `${dr},${dc} has its mirror`);
  }
});

// ---- criss-cross ------------------------------------------------------------

test('a criss-cross tap flips the jar and the jars touching its corners, only those that exist', () => {
  assert.deepEqual(lit(toggle(createBoard(3), 1, 1, CRISS_CROSS)), ['0,0', '0,2', '1,1', '2,0', '2,2']);
  assert.deepEqual(lit(toggle(createBoard(3), 0, 0, CRISS_CROSS)), ['0,0', '1,1']);
  assert.deepEqual(lit(toggle(createBoard(3), 0, 1, CRISS_CROSS)), ['0,1', '1,0', '1,2']);
  assert.deepEqual(lit(toggle(createBoard(4), 1, 2, CRISS_CROSS)), ['0,1', '0,3', '1,2', '2,1', '2,3']);
});

test('lights on: solved means every jar lit, and taps are counted from an all-lit board', () => {
  assert.equal(isSolved(createBoard(3, true), true), true);
  assert.equal(isSolved(createBoard(3, true)), false);
  assert.equal(isSolved(createBoard(3), true), false);
  assert.deepEqual(lit(boardFromTaps(3, [], VARIANTS.on)).length, 9);
  assert.deepEqual(lit(boardFromTaps(3, [[0, 0]], VARIANTS.on)), ['0,2', '1,1', '1,2', '2,0', '2,1', '2,2']);
});

// ---- solver ------------------------------------------------------------------

/** The fewest taps for every board reachable from a solved one, found by trying every set of taps. Boards are bit masks of lit jars. */
function bruteForce(n, { offsets, goalLit }) {
  const cells = n * n;
  const effect = Array.from({ length: cells }, (_, i) => offsets.reduce((mask, [dr, dc]) => {
    const r = Math.floor(i / n) + dr;
    const c = (i % n) + dc;
    return r >= 0 && c >= 0 && r < n && c < n ? mask | (1 << (r * n + c)) : mask;
  }, 0));
  const solved = goalLit ? (1 << cells) - 1 : 0;
  const best = new Map();
  for (let taps = 0; taps < 1 << cells; taps++) {
    let board = solved;
    let weight = 0;
    for (let i = 0; i < cells; i++) if (taps & (1 << i)) { board ^= effect[i]; weight++; }
    if (!best.has(board) || weight < best.get(board)) best.set(board, weight);
  }
  return best;
}
const maskToBoard = (mask, n) => Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => Boolean(mask & (1 << (r * n + c)))));

for (const [id, sizes] of [['on', [2, 3]], ['cross', [2, 3, 4]]]) {
  const variant = VARIANTS[id];
  for (const n of sizes) {
    test(`${id}: the solver matches brute force on every ${n}x${n} board`, () => {
      const best = bruteForce(n, variant);
      for (let mask = 0; mask < 1 << (n * n); mask++) {
        const board = maskToBoard(mask, n);
        const solution = solve(board, variant);
        if (!best.has(mask)) {
          assert.equal(solution, null, `board ${mask} cannot be solved`);
          continue;
        }
        assert.equal(solution.length, best.get(mask), `board ${mask}: smallest solution`);
        assert.ok(isSolved(applyTaps(board, solution, variant.offsets), variant.goalLit), `board ${mask}: the taps really solve it`);
      }
    });
  }
}

// ---- generation, taps, undo and hints ---------------------------------------

test('every generated puzzle of every way of playing is unsolved, and solvable in at most par taps', () => {
  for (const id of VARIANT_IDS) {
    const variant = VARIANTS[id];
    for (const levelId of LEVEL_IDS) {
      const rng = createRng(19);
      for (let i = 0; i < 60; i++) {
        const puzzle = generateForLevel(levelId, rng, id);
        assert.equal(puzzle.board.length, getLevel(levelId).size);
        assert.equal(isSolved(puzzle.board, variant.goalLit), false, `${id} ${levelId}: not already solved`);
        const solution = solve(puzzle.board, variant);
        assert.ok(solution && solution.length <= puzzle.par, `${id} ${levelId}: solvable within par`);
        assert.ok(isSolved(applyTaps(puzzle.board, puzzle.solutionTaps, variant.offsets), variant.goalLit), 'the recorded taps solve it');
      }
    }
  }
  assert.throws(() => generate(3, 2, createRng(1), 'sideways'), { code: 'UNKNOWN_VARIANT' });
});

test('taps, undo and restart use the variant of the puzzle', () => {
  const rng = createRng(4);
  for (const id of VARIANT_IDS) {
    const variant = VARIANTS[id];
    const puzzle = generateForLevel('medium', rng, id);
    let s = newPuzzleState(puzzle, 'medium', id);
    s = tap(s, 1, 1);
    assert.deepEqual(s.board, toggle(puzzle.board, 1, 1, variant.offsets), `${id}: the tap flips the variant's jars`);
    assert.deepEqual(undo(s).board, puzzle.board, `${id}: undo puts them back`);
    assert.deepEqual(restart(s).board, puzzle.board);
  }
});

test('a lights-on puzzle is solved when the last jar lights up, not when the board goes dark', () => {
  let s = newPuzzleState({ board: boardFromTaps(3, [[1, 1]], VARIANTS.on), par: 1, solutionTaps: [[1, 1]] }, 'easy', 'on');
  assert.equal(s.solved, false);
  s = tap(s, 1, 1);
  assert.equal(s.solved, true);
  assert.ok(s.board.every((row) => row.every(Boolean)));
});

test('following hints solves every way of playing, even after mistakes', () => {
  for (const id of VARIANT_IDS) {
    for (const levelId of LEVEL_IDS) {
      const rng = createRng(23);
      for (let n = 0; n < 20; n++) {
        let s = newPuzzleState(generateForLevel(levelId, rng, id), levelId, id);
        for (const [r, c] of [[0, 0], [1, 1], [0, 1]].slice(0, n % 4)) s = tap(s, r, c);
        let guard = 0;
        while (!s.solved && guard++ < 60) {
          const hint = hintTap(s);
          assert.ok(hint, `${id} ${levelId}: a hint while unsolved`);
          s = tap(s, hint[0], hint[1]);
        }
        assert.equal(s.solved, true, `${id} ${levelId}: following hints solves it`);
        assert.equal(hintTap(s), null);
      }
    }
  }
});
