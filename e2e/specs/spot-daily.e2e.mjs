// Spot the Difference's "Today's puzzle", through the real screens: the same day gives the same pictures on every device (a fresh browser each
// time), another day or level gives others, a whole round is played by finding every difference (their places are worked out here from the same
// seed), the menu then says it is done and with how many stars (only that day), and the menu fits small phones and passes the accessibility checks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { dailyRoundSeed } from '../../src/games/spot-the-difference/logic/daily.js';
import { boxCentre } from '../../src/games/spot-the-difference/logic/geometry.js';
import { SCENES_PER_ROUND, SCENE_WIDTH } from '../../src/games/spot-the-difference/logic/levels.js';
import { generatePuzzle } from '../../src/games/spot-the-difference/logic/puzzle.js';
import { puzzleSeed } from '../../src/games/spot-the-difference/logic/round.js';
import { validateTemplates, validateTheme } from '../../src/games/spot-the-difference/logic/templates.js';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { unreachableControls } from '../support/reach.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { activate, button, eventually, fitsWidth, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 240_000 };
const GAME = '/src/games/spot-the-difference/index.html';
const SAVE_KEY = 'kidsgames:spot-the-difference';
const GAME_DIR = new URL('../../src/games/spot-the-difference/', import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, GAME_DIR), 'utf8'));
const TEMPLATES = validateTemplates(readJson('data/objects.json'));
const THEMES = new Map(['park', 'kitchen', 'beach', 'classroom', 'space']
  .map((id) => [id, validateTheme(readJson(`data/themes/${id}.json`), TEMPLATES, `themes/${id}.json`)]));

const DAY = '2026-03-14';
const NOON = `${DAY}T12:00:00`;

/** Makes the page believe it is a given moment (only `new Date()` with no argument; the clock the game plays by is left alone). */
const onDay = (moment) => (context) => context.addInitScript((time) => {
  const RealDate = Date;
  const fixed = new RealDate(time).getTime();
  window.Date = class FakeDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) super(fixed);
      else super(...args);
    }
  };
}, moment);

/** A check that starts on a given day, with a save if one is given (as if it had been played on this device before). */
const startedOn = (moment, extra = null) => async (context) => {
  await onDay(moment)(context);
  if (!extra) return;
  await context.addInitScript(([key, text]) => { if (localStorage.getItem(key) === null) localStorage.setItem(key, text); },
    [SAVE_KEY, JSON.stringify({ version: 1, bestStars: {}, bestScore: 0, badges: [], extra })]);
};

async function openMenu(page, site) {
  await page.goto(`${site.url}${GAME}`);
  await page.locator('.menu').waitFor();
}

const card = (page) => page.locator('.daily__play');
const cardStars = (page) => textOf(card(page).locator('.sr-only'));
const chooseLevel = (page, level) => page.locator(`fieldset.segmented input[value="${level}"]`).check({ force: true });

/** From the menu to today's puzzle at a level. */
async function startToday(page, level) {
  await chooseLevel(page, level);
  await activate(card(page));
  await page.locator('.picture').first().waitFor();
}

/** What the first picture on screen is made of, so two screens can be told apart or found the same. */
const firstPicture = (page) => page.locator('.picture svg').first().evaluate((svg) => svg.outerHTML);

/** The five puzzles of a day's round, made here from the seed the page works out from the day. */
function puzzlesOf(day, levelId) {
  const seed = dailyRoundSeed(day, levelId);
  const themeIds = [...THEMES.keys()];
  const start = seed % themeIds.length;
  return Array.from({ length: SCENES_PER_ROUND }, (_, index) => generatePuzzle({
    themeId: themeIds[(start + index) % themeIds.length], levelId, seed: puzzleSeed(seed, index), themes: THEMES, templates: TEMPLATES,
  }));
}

/** Taps the middle of every difference of a puzzle in the first picture until all are found. */
async function findEvery(page, puzzle) {
  const picture = page.locator('.picture svg').first();
  await picture.scrollIntoViewIfNeeded();
  const box = await picture.boundingBox();
  const scale = box.width / SCENE_WIDTH;
  for (const [index, difference] of puzzle.differences.entries()) {
    const centre = boxCentre(difference.box);
    await page.mouse.click(box.x + centre.x * scale, box.y + centre.y * scale);
    await eventually(async () => (await textOf(page.locator('.spot__found'))) === `Found ${index + 1} of ${puzzle.differences.length}`,
      { message: `difference ${index + 1} to be found` });
  }
}

/** The whole round: every difference of every picture, then the results. */
async function playRound(page, day, level) {
  for (const [index, puzzle] of puzzlesOf(day, level).entries()) {
    await findEvery(page, puzzle);
    await activate(button(page, index === SCENES_PER_ROUND - 1 ? /See my stars/ : /Next picture/));
  }
  await page.locator('.result').waitFor();
}

describe('Spot the Difference: Today\'s puzzle', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('the same day gives the same pictures on every device; another day or level gives others', TIMEOUT, async () => {
    const pictureOn = async (name, moment, level) => {
      let markup;
      await scenario(env, `spot daily ${name}`, { prepare: startedOn(moment) }, async ({ page, site }) => {
        await openMenu(page, site);
        await startToday(page, level);
        assert.match(await textOf(page.locator('.spot__place')), /1\/5/);
        markup = await firstPicture(page);
      });
      return markup;
    };
    const first = await pictureOn('same day a', NOON, 'medium');
    assert.equal(await pictureOn('same day b', `${DAY}T23:30:00`, 'medium'), first, 'another device later the same day: the same first picture');
    assert.notEqual(await pictureOn('next day', '2026-03-15T12:00:00', 'medium'), first, 'the next day: another picture');
    assert.notEqual(await pictureOn('other level', NOON, 'easy'), first, 'another level: another picture');
  });

  it('a whole round is played; the menu then says it is done, with the stars, for that day only', TIMEOUT, () => scenario(env, 'spot daily round', {
    prepare: startedOn(NOON),
  }, async ({ page, site }) => {
    await openMenu(page, site);
    assert.match(await textOf(card(page)), /Today's puzzle Everyone gets the same pictures today\./);
    assert.match(await cardStars(page), /^0 of 3 stars today at Easy\.$/);
    await startToday(page, 'easy');
    const opening = await firstPicture(page);
    await playRound(page, DAY, 'easy');

    assert.equal(await textOf(page.locator('.result__mode')), "Today's puzzle · Easy");
    assert.match(await textOf(page.locator('.result')), /Come back tomorrow for a new puzzle/);
    const stored = JSON.parse(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY));
    const earned = stored.extra.daily.stars.easy;
    assert.ok([1, 2, 3].includes(earned), `stars earned: ${earned}`);
    assert.deepEqual(stored.extra.daily, { day: DAY, stars: { easy: earned } }, 'the save remembers the day and its stars');
    assert.equal(stored.bestStars['mix-easy'], earned, 'and it counts as a round of the mix, which it is');
    const problems = await problemsOnScreen(page);
    assert.deepEqual(problems, [], `the results of today's puzzle: accessibility problems:\n${problems.join('\n')}`);

    await activate(button(page, /Try today's puzzle again/));
    await page.locator('.picture').first().waitFor();
    assert.equal(await firstPicture(page), opening, 'the same first picture');

    // With stars on Easy the menu opens on the next level, so choose Easy again to read its card.
    await openMenu(page, site);
    await chooseLevel(page, 'easy');
    assert.match(await textOf(card(page)), /Done today! Play it again, or come back tomorrow for a new one\./);
    assert.match(await cardStars(page), new RegExp(`^${earned} of 3 stars today at Easy\\.$`));
    await chooseLevel(page, 'medium');
    assert.match(await cardStars(page), /^0 of 3 stars today at Medium\.$/, 'Medium has not been played today');
  }));

  it('yesterday\'s stars are not today\'s, and nonsense in the save is read as none', TIMEOUT, async () => {
    await scenario(env, 'spot daily tomorrow', {
      prepare: startedOn('2026-03-15T08:00:00', { daily: { day: DAY, stars: { easy: 3, medium: 2 } } }),
    }, async ({ page, site }) => {
      await openMenu(page, site);
      assert.match(await cardStars(page), /^0 of 3 stars today at /);
      assert.match(await textOf(card(page)), /Everyone gets the same pictures today\./);
    });
    await scenario(env, 'spot daily garbage', { prepare: startedOn(NOON, { daily: { day: 'whenever', stars: 'many' } }) }, async ({ page, site }) => {
      await openMenu(page, site);
      assert.match(await cardStars(page), /^0 of 3 stars today at Easy\.$/);
      await startToday(page, 'easy');
      assert.match(await textOf(page.locator('.spot__place')), /1\/5/);
    });
  });

  for (const screen of ['phone', 'smallPhone', 'tinyPhone', 'landscapePhone']) {
    it(`the menu with today's puzzle fits and passes the accessibility checks (${screen})`, TIMEOUT, () => scenario(env, `spot daily menu ${screen}`, {
      screen, prepare: startedOn(NOON, { daily: { day: DAY, stars: { easy: 2 } } }),
    }, async ({ page, site }) => {
      await openMenu(page, site);
      assert.ok(await fitsWidth(page), 'no sideways scrolling');
      assert.deepEqual(await unreachableControls(page), [], 'every control can be reached');
      const problems = await problemsOnScreen(page);
      assert.deepEqual(problems, [], `accessibility problems:\n${problems.join('\n')}`);
      const box = await card(page).boundingBox();
      assert.ok(box.height >= 48 && box.width >= 48, `the card is ${box.width} by ${box.height}`);
      // The words stay inside the card and its title is not broken into two lines.
      const spills = await card(page).evaluate((node) => {
        const frame = node.getBoundingClientRect();
        return [...node.querySelectorAll('.daily__icon, .daily__title, small, .menu__stars')]
          .filter((part) => { const box = part.getBoundingClientRect(); return box.left < frame.left - 1 || box.right > frame.right + 1; })
          .map((part) => part.textContent || part.className);
      });
      assert.deepEqual(spills, [], 'everything is inside the card');
      const lines = await card(page).locator('.daily__title').evaluate((title) => title.getClientRects().length
        && Math.round(title.getBoundingClientRect().height / parseFloat(getComputedStyle(title).lineHeight)));
      assert.equal(lines, 1, `the title takes ${lines} lines`);
    }));
  }
});
