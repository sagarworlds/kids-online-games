// Flag & Capital Quest's four answer buttons: no name is split in the middle of a word ("Botswan", "a"), on small phones, on a phone held
// sideways and in the 3D trip's narrow column, for the longest names in the data. A name too long for half the width gets a row of its own.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { MIN_TARGET } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { openGame, switchView } from '../support/flow.mjs';
import { GAMES } from '../support/games.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { eventually, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 180_000 };
const FLAG = GAMES.find((game) => game.slug === 'flag-capital-quest');
/** The smallest the answers are drawn: the engine's smallest share (0.7) of the 20px the stylesheet gives them. */
const SMALLEST_TEXT = 14;

/** The widest names there are, after which every other fits. The first four are the kind that split; the last two are too long to share a row. */
const LONG = ['Yamoussoukro', 'Antananarivo', 'Botswana', 'Ouagadougou'];
const LONGEST = ['Thiruvananthapuram', 'Sri Jayawardenepura Kotte', 'Liechtenstein', 'Bloemfontein'];

/** One line for each answer whose words are split over two lines, or which is too small to read or to tap. */
const badAnswers = (page) => page.locator('.option').evaluateAll((buttons, [smallestText, smallestTarget]) => buttons.flatMap((button) => {
  const label = button.querySelector('.option__label');
  const text = label.textContent;
  let at = 0;
  // A word starts after a space or a hyphen: those are the only places a name may wrap.
  const split = text.split(/(?<=-)|\s+/).filter(Boolean).filter((word) => {
    const start = text.indexOf(word, at);
    at = start + word.length;
    const range = document.createRange();
    range.setStart(label.firstChild, start);
    range.setEnd(label.firstChild, at);
    return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size > 1;
  });
  const size = parseFloat(getComputedStyle(label).fontSize);
  const box = button.getBoundingClientRect();
  return [
    ...split.map((word) => `"${word}" is split in two`),
    ...(size < smallestText ? [`"${text}" is drawn at ${size}px`] : []),
    ...(box.width < smallestTarget || box.height < smallestTarget ? [`"${text}" is ${Math.round(box.width)}×${Math.round(box.height)}px`] : []),
  ];
}), [SMALLEST_TEXT, MIN_TARGET]);

/** How many answers are side by side. */
const columns = (page) => page.locator('.trip__options').evaluate((options) => getComputedStyle(options).gridTemplateColumns.split(' ').length);

/** Writes names into the four buttons, in place of the question's own. */
const rename = (page, names) => page.locator('.option__label').evaluateAll((labels, list) => labels.forEach((label, i) => { label.textContent = list[i]; }), names);

/** Changes the screen's size, which is what makes a screen fit its answers again (as when a phone is turned), and checks them. */
async function resizeAndCheck(page, viewport) {
  await page.setViewportSize(viewport);
  // A size change is reported before the next frame is drawn; without this a second change could undo this one before it was seen.
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await eventually(async () => assert.deepEqual(await badAnswers(page), []), { message: `answers that fit at ${viewport.width}×${viewport.height}` });
}

/** Checks both lists of long names at the screen's size. */
async function checkLongNames(page) {
  const { width, height } = page.viewportSize();
  await rename(page, LONG);
  // A pixel wider and back again: the same screen, but a change of size.
  await resizeAndCheck(page, { width: width + 1, height });
  await rename(page, LONGEST);
  await resizeAndCheck(page, { width, height });
}

async function startTrip(page, site, view, level = 'easy') {
  await openGame(page, site, FLAG);
  await switchView(page, view);
  await page.locator(`fieldset.segmented input[value="${level}"]`).check({ force: true });
  await FLAG.start(page);
  await page.locator('.option').first().waitFor({ state: 'attached' });
}

/** Plays a Hard trip until it asks to tap the map (one question in four does), starting another trip if a whole one never does. */
async function reachMapQuestion(page, site) {
  for (let trip = 1; trip <= 5; trip++) {
    await startTrip(page, site, '2d', 'hard');
    for (let number = 1; number <= 10; number++) {
      await eventually(async () => assert.match(await textOf(page.locator('.hud__stat', { hasText: 'Question' })), new RegExp(`${number}/10`)));
      if (/on the map/.test(await textOf(page.locator('.trip__prompt')))) return;
      await page.locator('.option').first().click();
      if (number === 10) break;
      const next = page.getByRole('button', { name: 'Next question' });
      await next.waitFor();
      // A new Next button ignores taps for 450ms, so that a double tap on an answer cannot skip the question.
      await page.waitForTimeout(500);
      await next.click();
    }
  }
  assert.fail('five Hard trips asked no map question');
}

describe('Flag & Capital Quest: long names on the answer buttons', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  const sideways = { screen: 'landscapePhone', contextOptions: { viewport: { width: 568, height: 320 } } };
  for (const [where, options] of [
    ['a 320px phone', { screen: 'tinyPhone' }], ['a 360px phone', { screen: 'smallPhone' }], ['a 390px phone', { screen: 'phone' }], ['a phone held sideways', sideways],
  ]) {
    for (const view of ['2d', '3d']) {
      it(`${where}, ${view}: no name is split`, TIMEOUT, () => scenario(env, `flag answers ${where} ${view}`, options, async ({ page, site }) => {
        await startTrip(page, site, view);
        assert.deepEqual(await badAnswers(page), []);
        await checkLongNames(page);
      }));
    }
  }

  it('gives a name too long for half the width a row of its own, and puts the answers side by side again when it fits', TIMEOUT, () => scenario(env, 'flag answers rows', { screen: 'smallPhone' }, async ({ page, site }) => {
    await startTrip(page, site, '2d');
    await rename(page, LONGEST);
    await resizeAndCheck(page, { width: 361, height: 640 });
    assert.equal(await columns(page), 1);
    await resizeAndCheck(page, { width: 667, height: 375 });
    assert.equal(await columns(page), 2);
  }));

  it('the India quiz fits its answers too', TIMEOUT, () => scenario(env, 'flag answers india', { screen: 'tinyPhone' }, async ({ page, site }) => {
    await openGame(page, site, FLAG);
    await page.getByRole('button', { name: /India: states and capitals/ }).click();
    await page.getByRole('button', { name: /Start/ }).click();
    await page.locator('.option').first().waitFor();
    assert.deepEqual(await badAnswers(page), []);
    await checkLongNames(page);
  }));

  it('fits the list of names a map question offers when it is opened', TIMEOUT, () => scenario(env, 'flag answers map list', { screen: 'tinyPhone' }, async ({ page, site }) => {
    await reachMapQuestion(page, site);
    // The list is hidden, so it has no width to fit against until it is opened; nothing else changes size here.
    await rename(page, LONG);
    await page.getByRole('button', { name: 'Choose from a list instead' }).click();
    assert.deepEqual(await badAnswers(page), []);
  }));
});
