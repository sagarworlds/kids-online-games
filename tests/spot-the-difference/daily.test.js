import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { GameError } from '../../src/engine/utils/errors.js';
import { dayKey } from '../../src/engine/utils/daily.js';
import { LEVELS, LEVEL_IDS, SCENES_PER_ROUND, SCENE_HEIGHT, SCENE_WIDTH } from '../../src/games/spot-the-difference/logic/levels.js';
import { dailyRoundSeed, dailyStarsOn, readDaily, withDailyStars } from '../../src/games/spot-the-difference/logic/daily.js';
import { generatePuzzle } from '../../src/games/spot-the-difference/logic/puzzle.js';
import { createRound, puzzleSeed } from '../../src/games/spot-the-difference/logic/round.js';
import { validateTemplates, validateTheme } from '../../src/games/spot-the-difference/logic/templates.js';

const throwsCode = (fn, code) => assert.throws(fn, (e) => e instanceof GameError && e.code === code, `expected ${code}`);
const GAME = new URL('../../src/games/spot-the-difference/', import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, GAME), 'utf8'));
const THEME_IDS = ['park', 'kitchen', 'beach', 'classroom', 'space'];
const templates = validateTemplates(readJson('data/objects.json'));
const themes = new Map(THEME_IDS.map((id) => [id, validateTheme(readJson(`data/themes/${id}.json`), templates, `themes/${id}.json`)]));
const TODAY = '2026-11-26';

/** The round the play scene makes for today's puzzle: five pictures, a theme for each from the seed, a puzzle for each from the seed. */
function roundOf(day, levelId) {
  const seed = dailyRoundSeed(day, levelId);
  const round = createRound(levelId, seed);
  const themeIds = [...themes.keys()];
  const start = seed % themeIds.length;
  return Array.from({ length: SCENES_PER_ROUND }, (_, index) => generatePuzzle({
    themeId: themeIds[(start + index) % themeIds.length], levelId: round.levelId, seed: puzzleSeed(round.seed, index), themes, templates,
  }));
}

// ---- the seed ----------------------------------------------------------------------------

test('the seed of a day\'s round is the same for everyone, and each level has its own', () => {
  for (const levelId of LEVEL_IDS) assert.equal(dailyRoundSeed(TODAY, levelId), dailyRoundSeed(TODAY, levelId));
  assert.equal(new Set(LEVEL_IDS.map((levelId) => dailyRoundSeed(TODAY, levelId))).size, LEVEL_IDS.length);
  assert.notEqual(dailyRoundSeed('2026-11-27', 'easy'), dailyRoundSeed(TODAY, 'easy'));
});

test('a seed for a day that is not one, or a level the game does not have, is an error', () => {
  throwsCode(() => dailyRoundSeed('2026-02-30', 'easy'), 'BAD_DAY');
  throwsCode(() => dailyRoundSeed('today', 'easy'), 'BAD_DAY');
  throwsCode(() => dailyRoundSeed(TODAY, 'impossible'), 'UNKNOWN_LEVEL');
  throwsCode(() => dailyRoundSeed(TODAY, 'constructor'), 'UNKNOWN_LEVEL');
});

test('today\'s puzzle is the same five pictures every time it is made, and different on another day or at another level', () => {
  for (const levelId of LEVEL_IDS) {
    const first = roundOf(TODAY, levelId);
    assert.equal(first.length, SCENES_PER_ROUND);
    assert.deepEqual(roundOf(TODAY, levelId), first, `${levelId}: the same day makes the same pictures`);
    assert.notDeepEqual(roundOf('2026-11-27', levelId), first, `${levelId}: the next day makes others`);
  }
  assert.notDeepEqual(roundOf(TODAY, 'medium').map((puzzle) => puzzle.left), roundOf(TODAY, 'easy').map((puzzle) => puzzle.left));
});

test('every puzzle of a year of days (one in seven, 53 days) can be made at every level, with the level\'s number of differences (no day is unlucky)', () => {
  const days = [];
  for (let offset = 0; offset < 365; offset += 7) days.push(dayKey(new Date(2026, 0, 1 + offset)));
  assert.equal(days.length, 53);
  for (const day of days) {
    for (const levelId of LEVEL_IDS) {
      for (const puzzle of roundOf(day, levelId)) {
        assert.equal(puzzle.differences.length, LEVELS[levelId].differences, `${day} ${levelId}`);
        assert.equal(puzzle.bounds.w, SCENE_WIDTH);
        assert.equal(puzzle.bounds.h, SCENE_HEIGHT);
      }
    }
  }
});

test('the mix of places a day has begins at a different place from day to day', () => {
  const firstPlaces = new Set();
  for (let i = 0; i < 40; i++) {
    const day = dayKey(new Date(2026, 5, 1 + i));
    firstPlaces.add(roundOf(day, 'easy')[0].themeId);
  }
  assert.ok(firstPlaces.size >= 4, `the first place over 40 days: ${[...firstPlaces]}`);
});

// ---- what the save remembers --------------------------------------------------------------

test('what the save remembers of the day is read safely: anything that is not well formed is nothing', () => {
  const none = { day: null, stars: {} };
  for (const extra of [undefined, null, 5, 'x', [], {}, { daily: null }, { daily: 'x' }, { daily: [] }, { daily: {} }, { daily: { day: TODAY } },
    { daily: { stars: { easy: 3 } } }, { daily: { day: '2026-02-30', stars: { easy: 3 } } }, { daily: { day: 20261126, stars: { easy: 3 } } },
    { daily: { day: TODAY, stars: null } }, { daily: { day: TODAY, stars: [3] } }]) {
    assert.deepEqual(readDaily(extra), none, JSON.stringify(extra));
  }
});

test('only whole stars from 1 to 3 at the game\'s levels are kept; the rest of a record is dropped', () => {
  assert.deepEqual(readDaily({ daily: { day: TODAY, stars: { easy: 3, medium: 2, hard: 1 } } }), { day: TODAY, stars: { easy: 3, medium: 2, hard: 1 } });
  assert.deepEqual(readDaily({ daily: { day: TODAY, stars: { easy: 4, medium: 0, hard: '3', extreme: 3, constructor: 3, __proto__: { easy: 3 } } } }), { day: TODAY, stars: {} });
  assert.deepEqual(readDaily({ daily: { day: TODAY, stars: { easy: 2.5, medium: null, hard: NaN } } }), { day: TODAY, stars: {} });
  assert.deepEqual(readDaily({ daily: { day: TODAY, stars: { easy: 2 } }, other: 1 }), { day: TODAY, stars: { easy: 2 } });
});

test('the stars of a day count only on that day', () => {
  const extra = { daily: { day: TODAY, stars: { easy: 3, hard: 1 } } };
  assert.equal(dailyStarsOn(extra, TODAY, 'easy'), 3);
  assert.equal(dailyStarsOn(extra, TODAY, 'hard'), 1);
  assert.equal(dailyStarsOn(extra, TODAY, 'medium'), 0, 'not played at that level');
  assert.equal(dailyStarsOn(extra, '2026-11-27', 'easy'), 0, 'yesterday\'s stars are not today\'s');
  assert.equal(dailyStarsOn(undefined, TODAY, 'easy'), 0);
  assert.equal(dailyStarsOn({ daily: 'garbage' }, TODAY, 'easy'), 0);
});

test('a finished round is added to the day\'s record: the best stars at each level are kept, and a new day starts again', () => {
  let extra = withDailyStars(undefined, TODAY, 'easy', 2);
  assert.deepEqual(extra, { daily: { day: TODAY, stars: { easy: 2 } } });
  extra = withDailyStars(extra, TODAY, 'easy', 1);
  assert.equal(dailyStarsOn(extra, TODAY, 'easy'), 2, 'a worse try does not lower the day\'s stars');
  extra = withDailyStars(extra, TODAY, 'easy', 3);
  assert.equal(dailyStarsOn(extra, TODAY, 'easy'), 3, 'a better one raises them');
  extra = withDailyStars(extra, TODAY, 'hard', 1);
  assert.deepEqual(extra.daily.stars, { easy: 3, hard: 1 }, 'each level has its own');
  extra = withDailyStars(extra, '2026-11-27', 'medium', 2);
  assert.deepEqual(extra, { daily: { day: '2026-11-27', stars: { medium: 2 } } }, 'a new day forgets the last one\'s stars');
});

test('adding to the record keeps everything else in the save, and changes nothing it was given', () => {
  const before = { language: 'mr', learned: ['a'], daily: { day: TODAY, stars: { easy: 1 } } };
  const copy = structuredClone(before);
  const after = withDailyStars(before, TODAY, 'easy', 3);
  assert.deepEqual(before, copy, 'the old extra is not changed');
  assert.deepEqual(after, { language: 'mr', learned: ['a'], daily: { day: TODAY, stars: { easy: 3 } } });
  for (const junk of [undefined, null, 5, 'x', []]) assert.deepEqual(withDailyStars(junk, TODAY, 'medium', 2), { daily: { day: TODAY, stars: { medium: 2 } } });
});

test('a record is only made for a day, a level and a star count that exist', () => {
  throwsCode(() => withDailyStars({}, '2026-02-30', 'easy', 3), 'BAD_DAY');
  throwsCode(() => withDailyStars({}, TODAY, 'impossible', 3), 'UNKNOWN_LEVEL');
  for (const stars of [0, 4, 2.5, '3', null, NaN]) throwsCode(() => withDailyStars({}, TODAY, 'easy', stars), 'BAD_STARS');
});
