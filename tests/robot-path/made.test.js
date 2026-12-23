// A level a child makes: changing the board, checking it can be solved, and saving it to a file and reading it back.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { GameError } from '../../src/engine/utils/errors.js';
import { MAX_GEMS, countGems, createDraft, facing, place, resize } from '../../src/games/robot-path/logic/draft.js';
import { execute } from '../../src/games/robot-path/logic/interpreter.js';
import { MAX_BLOCK_LIMIT, parseLevels } from '../../src/games/robot-path/logic/levels.js';
import { MAX_FILE_BYTES, levelFromDraft, readDraft, readFile, writeFile } from '../../src/games/robot-path/logic/madeLevel.js';
import { fewestPlainBlocks } from '../../src/games/robot-path/logic/solve.js';
import { shortestCollectingLength, shortestCommands } from './solver.js';

const { worlds, levels } = parseLevels(JSON.parse(readFileSync(new URL('../../src/games/robot-path/data/levels.json', import.meta.url), 'utf8')));
const draftOf = (map, world = 1) => ({ world, size: map.length, map });
const tap = (draft, x, y, tool) => place(draft, { x, y }, tool);
const problemOf = (map, world) => levelFromDraft(draftOf(map, world), worlds).problem;
const bad = (act, about) => assert.throws(act, (error) => error instanceof GameError && error.code === 'BAD_LEVEL_FILE' && about.test(error.message));

describe('changing the board', () => {
  test('a new board has the robot bottom left facing up and the battery top right', () => {
    assert.deepEqual(createDraft({ world: 2 }), { world: 2, size: 5, map: ['....G', '.....', '.....', '.....', '^....'] });
  });

  test('rocks and gems go on and come off, and never cover the robot or the battery', () => {
    const start = createDraft({ world: 1 });
    const rock = tap(start, 2, 2, 'wall');
    assert.equal(rock.draft.map[2], '..#..');
    assert.equal(rock.problem, null);
    assert.equal(tap(rock.draft, 2, 2, 'wall').draft.map[2], '.....');
    assert.equal(tap(rock.draft, 2, 2, 'gem').draft.map[2], '..*..');
    for (const tool of ['wall', 'gem']) {
      assert.deepEqual(tap(start, 0, 4, tool), { draft: start, problem: 'OCCUPIED' });
      assert.deepEqual(tap(start, 4, 0, tool), { draft: start, problem: 'OCCUPIED' });
    }
    assert.equal(start.map[2], '.....', 'the board given in is not changed');
  });

  test(`no more than ${MAX_GEMS} gems`, () => {
    let draft = createDraft({ world: 3 });
    for (let x = 0; x < MAX_GEMS; x++) draft = tap(draft, x, 2, 'gem').draft;
    assert.equal(countGems(draft), MAX_GEMS);
    assert.equal(tap(draft, 0, 3, 'gem').problem, 'TOO_MANY_GEMS');
    assert.equal(tap(draft, 0, 2, 'gem').problem, null, 'taking one off is still allowed');
  });

  test('the robot moves, turns right when tapped again, and cannot stand on the battery; nor can they be wiped away', () => {
    const start = createDraft({ world: 1 });
    const moved = tap(start, 2, 2, 'robot').draft;
    assert.deepEqual(moved.map, ['....G', '.....', '..^..', '.....', '.....']);
    let turned = moved;
    for (const way of ['right', 'down', 'left', 'up']) {
      turned = tap(turned, 2, 2, 'robot').draft;
      assert.equal(facing(turned.map[2][2]), way);
    }
    assert.equal(tap(start, 4, 0, 'robot').problem, 'OCCUPIED');
    assert.equal(tap(start, 0, 4, 'goal').problem, 'OCCUPIED');
    assert.equal(tap(start, 0, 4, 'erase').problem, 'NEEDED');
    assert.equal(tap(start, 4, 0, 'erase').problem, 'NEEDED');
  });

  test('the battery moves, over a rock or a gem, and wiping a square empties it', () => {
    const rock = tap(createDraft({ world: 1 }), 1, 1, 'wall').draft;
    assert.deepEqual(tap(rock, 1, 1, 'goal').draft.map, ['.....', '.G...', '.....', '.....', '^....']);
    assert.equal(tap(rock, 1, 1, 'erase').draft.map[1], '.....');
  });

  test('a bigger board keeps everything where it was from the bottom left', () => {
    const draft = tap(createDraft({ world: 1 }), 1, 4, 'wall').draft;
    assert.deepEqual(resize(draft, 6).map, ['......', '....G.', '......', '......', '......', '^#....']);
    assert.equal(resize(draft, 5), draft);
  });

  test('a smaller board brings a robot or battery that fell off back to a free corner', () => {
    let draft = resize(createDraft({ world: 1 }), 6);
    draft = tap(draft, 5, 0, 'robot').draft; // cut off by both the top row and the right column
    draft = tap(draft, 5, 5, 'goal').draft;
    const small = resize(draft, 5);
    assert.deepEqual(small.map, ['....G', '.....', '.....', '.....', '^....']);
    assert.equal(levelFromDraft(small, worlds).ok, true);
    // A free corner is found even when the usual one is taken.
    const robotInGoalCorner = tap(tap(createDraft({ world: 1, size: 6 }), 4, 1, 'robot').draft, 5, 0, 'goal').draft;
    assert.deepEqual(resize(robotInGoalCorner, 5).map, ['....^', '.....', '.....', '.....', '....G']);
  });
});

describe('can it be solved', () => {
  test('the fewest plain blocks match the test solver on every shipped level', () => {
    for (const level of levels) assert.equal(fewestPlainBlocks(level), shortestCollectingLength(level), `level ${level.id}`);
  });

  test('a solvable board becomes a level the robot can really finish, with the shortest way as its par', () => {
    const made = levelFromDraft(draftOf(['....G', '.###.', '.....', '.#...', '^....']), worlds);
    assert.equal(made.ok, true);
    const commands = shortestCommands(made.level);
    assert.equal(made.level.par, commands.length);
    assert.equal(execute(made.level, { main: commands.map((type) => ({ type })), f: [] }).outcome.status, 'success');
    assert.ok(made.level.maxBlocks >= made.level.par && made.level.maxBlocks <= MAX_BLOCK_LIMIT);
  });

  test('a short way still leaves room to try things', () => {
    const made = levelFromDraft(draftOf(['.....', '.....', '.....', '.....', '>G...']), worlds);
    assert.deepEqual([made.level.par, made.level.maxBlocks], [1, 8]);
  });

  test('a made level has its world’s blocks, and Pick gem when it has gems', () => {
    const plain = levelFromDraft(createDraft({ world: 1 }), worlds).level;
    assert.deepEqual(plain.allowed, ['forward', 'left', 'right']);
    const gems = levelFromDraft(tap(createDraft({ world: 1 }), 0, 0, 'gem').draft, worlds).level;
    assert.deepEqual(gems.allowed, ['forward', 'left', 'right', 'pick']);
    const space = levelFromDraft(tap(createDraft({ world: 3 }), 0, 0, 'gem').draft, worlds).level;
    assert.deepEqual(space.allowed, worlds.find((w) => w.id === 3).allowed);
  });

  test('a board with no way through, a gem walled off or a way over 20 blocks says why', () => {
    assert.equal(problemOf(['...#G', '...##', '.....', '.....', '^....']), 'NO_WAY');
    assert.equal(problemOf(['*#..G', '##...', '.....', '.....', '^....'], 3), 'GEM_OUT_OF_REACH');
    assert.equal(problemOf(['G.....', '#####.', '......', '.#####', '......', '#####^']), 'TOO_LONG');
  });
});

describe('the level file', () => {
  const draft = tap(tap(createDraft({ world: 4, size: 6 }), 2, 2, 'wall').draft, 3, 3, 'gem').draft;

  test('what is written can be read back, and says what it is', () => {
    const text = writeFile(draft);
    assert.deepEqual(readFile(text, worlds), draft);
    assert.deepEqual(JSON.parse(text), { app: 'kids-learning-games', kind: 'robot-path-level', version: 1, ...draft });
    assert.deepEqual(readFile(JSON.stringify({ ...JSON.parse(text), extra: '<b>' }), worlds), draft, 'anything else in the file is left out');
  });

  test('anything that is not a level is refused, saying why', () => {
    const file = JSON.parse(writeFile(draft));
    const read = (changes) => () => readFile(JSON.stringify({ ...file, ...changes }), worlds);
    bad(() => readFile('not json', worlds), /not JSON/);
    bad(() => readFile('5', worlds), /not a level/);
    bad(() => readFile('x'.repeat(MAX_FILE_BYTES + 1), worlds), /far more than a level/);
    bad(read({ app: 'other' }), /not saved by Robot Path/);
    bad(read({ version: 2 }), /version 2/);
    bad(read({ world: 9 }), /no world 9/);
    bad(read({ size: 8 }), /board size/);
    bad(read({ map: file.map.slice(1) }), /must have 6 rows/);
    bad(read({ map: [...file.map.slice(0, 5), '^....?'] }), /unknown character/);
    bad(read({ map: file.map.map((row) => row.replace('G', '.')) }), /needs a goal/);
    bad(read({ map: ['.....G', '******', '......', '......', '......', '^.....'] }), /more than 5 gems/);
  });

  test('the copy kept in the save is checked too', () => {
    assert.deepEqual(readDraft(draft, worlds, { shape: 'draft' }), draft);
    bad(() => readDraft({ ...draft, map: 'nope' }, worlds, { shape: 'draft' }), /array of row strings/);
    bad(() => readDraft(null, worlds, { shape: 'draft' }), /not a level/);
  });
});
