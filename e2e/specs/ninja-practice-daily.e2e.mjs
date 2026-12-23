// Number Ninja's two other ways to play, through the real screens: today's challenge gives every visit the same sums on the same day and keeps the
// best score, and a sum whose star landed can be practised on its own, with no shields to lose, until it is answered.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { switchView } from '../support/flow.mjs';
import { answerNextStar, answerOf, playToTheBoss, stars, typeAnswer } from '../support/ninja.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { button, eventually, fitsWidth, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 180_000 };
// Stars fall at the game's own speed, which a slow software renderer stretches (see the note in ninja-boss.e2e.mjs).
const FALL_WAIT = 150_000;
const FALL_TIMEOUT = { timeout: 360_000 };
const GAME = '/src/games/number-ninja/index.html';

const DAY = new Date('2026-12-22T10:00:00');
const NEXT_DAY = new Date('2026-12-23T10:00:00');

const dailyNote = (page) => page.locator('.menu__today');

async function openMenu(page, site) {
  await page.goto(`${site.url}${GAME}`);
  await page.locator('.menu').waitFor();
  await switchView(page, '2d'); // the flat sky is the cheaper one to draw
}

async function startFromMenu(page, name) {
  await button(page, name).click();
  await page.locator('.play__panel').waitFor();
}

/** Answers the first `count` stars of a round and returns their sums. */
async function answerStars(page, count) {
  const sums = [];
  while (sums.length < count) sums.push(await answerNextStar(page));
  return sums;
}

/** Twenty missed sums, the most the list keeps. */
const seedFullList = (context) => context.addInitScript(() => {
  const mistakes = Array.from({ length: 20 }, (_, i) => ({ a: i + 1, b: 2, op: '+' }));
  localStorage.setItem('kidsgames:number-ninja', JSON.stringify({ version: 1, bestStars: {}, bestScore: 0, badges: [], extra: { mistakes } }));
});

describe("Number Ninja's daily challenge and practice", () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('gives every visit the same sums that day and others the next, and keeps the best score', TIMEOUT, () => scenario(env, 'ninja daily', {}, async ({ page, site }) => {
    await page.clock.setFixedTime(DAY);
    await openMenu(page, site);
    assert.equal(await textOf(dailyNote(page)), 'Every kind of sum, the same all day. Not played yet today.');
    await startFromMenu(page, "Today's challenge");
    const today = await answerStars(page, 3);

    await openMenu(page, site);
    await startFromMenu(page, "Today's challenge");
    assert.deepEqual(await answerStars(page, 3), today, 'a new visit the same day has the same sums');

    await page.clock.setFixedTime(NEXT_DAY);
    await openMenu(page, site);
    await startFromMenu(page, "Today's challenge");
    assert.notDeepEqual(await answerStars(page, 3), today, 'the next day has others');

    // The whole of the first day's challenge: every sum right, then the boss.
    await page.clock.setFixedTime(DAY);
    await openMenu(page, site);
    await startFromMenu(page, "Today's challenge");
    const boss = await playToTheBoss(page);
    await typeAnswer(page, answerOf(boss.sum));
    await page.locator('.result').waitFor();
    assert.equal(await textOf(page.locator('.result__daily')), "⭐ Today's challenge: 540 is your best today!");
    assert.deepEqual(await problemsOnScreen(page), []);

    await button(page, 'Change level').click();
    await page.locator('.menu').waitFor();
    // Three stars on Easy, so the menu now opens on Medium, whose challenge has not been played; the note follows the level.
    assert.equal(await textOf(dailyNote(page)), 'Every kind of sum, the same all day. Not played yet today.');
    await page.locator('fieldset.segmented input[value="easy"]').check({ force: true });
    assert.equal(await textOf(dailyNote(page)), 'Every kind of sum, the same all day. Best today: 540.');
    assert.equal(await page.getByRole('button', { name: /missed/ }).count(), 0, 'nothing was missed');
    assert.deepEqual(await problemsOnScreen(page), []);
  }));

  it('remembers the sums whose stars landed and practises them without shields until they are answered', FALL_TIMEOUT, () => scenario(env, 'ninja practice', {}, async ({ page, site }) => {
    await openMenu(page, site);
    assert.equal(await page.getByRole('button', { name: /missed/ }).count(), 0, 'nothing to practise at first');
    // Hard has the fastest stars, so the five shields are gone soonest.
    await page.locator('fieldset.segmented input[value="hard"]').check({ force: true });
    await startFromMenu(page, "Today's challenge");
    // Keep what the screen reader is told: it names each sum that lands.
    await page.evaluate(() => {
      const region = document.querySelector('[aria-live="polite"]');
      window.announced = [];
      new MutationObserver(() => window.announced.push(region.textContent)).observe(region, { childList: true });
    });
    const firstSum = await stars(page).first().textContent({ timeout: 20_000 });
    await page.locator('.result').waitFor({ timeout: FALL_WAIT });
    const landed = (await page.evaluate(() => window.announced))
      .map((text) => /^A star landed\. (.+) = \d+\. Shields left: \d\.$/.exec(text)?.[1])
      .filter(Boolean);
    assert.equal(landed.length, 5, 'five stars landed, and each was announced');
    assert.equal(await textOf(page.locator('.result__daily')), "Today's challenge: no points yet. Have another go!");

    await button(page, 'Play again').click();
    await eventually(async () => assert.equal(await textOf(stars(page)), firstSum), { message: 'the same challenge again' });

    // The list outlives the visit, and the menu offers it.
    await openMenu(page, site);
    await startFromMenu(page, 'Practise 5 missed sums');
    assert.equal(await page.locator('.hud__stat', { hasText: 'Shields' }).count(), 0, 'no shields to lose');
    assert.equal(await page.locator('.hud__stat', { hasText: 'Streak' }).count(), 0);
    assert.equal(await textOf(page.locator('.hud__stat', { hasText: 'Left' }).locator('.hud__value')), '5');
    assert.deepEqual(await problemsOnScreen(page), []);
    const practised = await answerStars(page, 5);
    assert.deepEqual(practised.toSorted(), landed.toSorted(), 'the sums that landed, each once');

    await page.locator('.result').waitFor();
    assert.match(await textOf(page.locator('.result h1')), /^All practised, /);
    assert.equal(await textOf(page.locator('.result__praise')), 'You got 5 of 5 sums.');
    assert.match(await textOf(page.locator('.result')), /Your practice list is empty\./);
    assert.equal(await page.getByRole('button', { name: 'Practise again' }).count(), 0);
    assert.deepEqual(await problemsOnScreen(page), []);
    await button(page, 'Menu').click();
    await page.locator('.menu').waitFor();
    assert.equal(await page.getByRole('button', { name: /missed/ }).count(), 0, 'and the menu stops offering it');
  }));

  it('fits a small phone with a full list to practise', TIMEOUT, () => scenario(env, 'ninja menu on a small phone', { screen: 'smallPhone', prepare: seedFullList }, async ({ page, site }) => {
    await page.goto(`${site.url}${GAME}`);
    await page.locator('.menu').waitFor();
    assert.equal(await button(page, 'Practise 20 missed sums').count(), 1);
    assert.ok(await fitsWidth(page), 'no sideways scrolling');
    // The new buttons sit under Start, so Start is no lower than before.
    const start = await page.getByRole('button', { name: /Start/ }).boundingBox();
    const daily = await button(page, "Today's challenge").boundingBox();
    assert.ok(daily.y >= start.y + start.height, 'Start comes first');
    assert.deepEqual(await problemsOnScreen(page), []);
  }));
});
