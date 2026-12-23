// Lights Out's other ways to play, through the real screens: "Lights On" is solved with every jar glowing and keeps its own stars,
// "Criss-cross" flips the corners of the jar that is tapped, both work in the 3D puzzle, and the menu with all three fits a small phone.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { openGame, startRound, switchView } from '../support/flow.mjs';
import { GAMES } from '../support/games.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { eventually, fitsWidth, textOf } from '../support/ui.mjs';

const game = GAMES.find((g) => g.slug === 'lights-out');
const TIMEOUT = { timeout: 180_000 };
const SAVE_KEY = 'kidsgames:lights-out';

/** From the menu: picks a way of playing (its radio button) and starts a round. */
async function startVariant(page, site, id, { mode, touch }) {
  await openGame(page, site, game);
  await switchView(page, mode);
  await page.locator(`#game-${id}`).check({ force: true });
  await startRound(page, game, { mode, touch });
}

const jarStates = (page) => page.locator('.jar').evaluateAll((jars) => jars.map((jar) => jar.getAttribute('aria-pressed') === 'true'));
const jar = (page, r, c) => page.locator(`.jar[data-r="${r}"][data-c="${c}"]`);
const solved = (page) => page.locator('.lo-solved:visible');

/** Solves the puzzle on screen by doing what the Hint button says, with the keyboard (which works the same in 2D and 3D). */
async function solveWithHints(page) {
  for (let guard = 0; guard < 60; guard++) {
    if (await solved(page).count()) return;
    await page.getByRole('button', { name: /Hint/ }).click();
    const hint = /row (\d+), column (\d+)/.exec(await textOf(page.locator('.lo-status')));
    assert.ok(hint, 'the hint names a row and a column');
    await jar(page, Number(hint[1]) - 1, Number(hint[2]) - 1).focus();
    await page.keyboard.press('Space');
    await page.waitForTimeout(30);
  }
  assert.fail('the puzzle was not solved by following the hints');
}

const save = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key)), SAVE_KEY);

describe('Lights Out: the other ways to play', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('Lights On: a round is solved by lighting every jar, and its stars are kept apart', TIMEOUT, () => scenario(env, 'lights-on round', {}, async ({ page, site, touch }) => {
    await openGame(page, site, game);
    await switchView(page, '2d');
    await page.locator('#game-on').check({ force: true });
    assert.match(await textOf(page.locator('.menu__intro')), /glowing in every single jar/);
    assert.equal(await textOf(page.locator('.menu__best h2')), 'Your best at Lights On');
    await startRound(page, game, { mode: '2d', touch });
    assert.equal(await textOf(page.locator('.lo-status')), 'Light every jar.');

    for (let puzzle = 1; puzzle <= 5; puzzle++) {
      await solveWithHints(page);
      assert.match(await textOf(solved(page).locator('h2')), /Every jar is glowing!/);
      assert.ok((await jarStates(page)).every(Boolean), `puzzle ${puzzle}: every jar holds a firefly`);
      assert.equal(await page.locator('.jars--glowing').count(), 1, 'the lit jars pulse together');
      assert.equal(await page.locator('.firefly-flight').count(), 0, 'no firefly leaves a jar');
      await solved(page).getByRole('button').click();
      if (puzzle < 5) await page.locator('.jar').first().waitFor();
    }

    await page.locator('.result').waitFor();
    const { bestStars } = await save(page);
    assert.equal(bestStars['on-easy'], 3, 'following the hints is par, so three stars');
    assert.equal(bestStars.easy, undefined, 'and none for the original game');

    // Back to the menu: it opens on Lights On, with its stars.
    await page.getByRole('button', { name: /Change size/ }).click();
    await page.locator('.menu').waitFor();
    assert.ok(await page.locator('#game-on').isChecked(), 'the way just played is still chosen');
    assert.equal(await page.locator('.menu__best li').first().getAttribute('aria-label'), 'Easy: 3 of 3 stars');
    await page.locator('#game-out').check({ force: true });
    assert.equal(await page.locator('.menu__best li').first().getAttribute('aria-label'), 'Easy: 0 of 3 stars');
  }));

  it('Criss-cross: a corner tap flips the corner and the jar touching it diagonally, and hints solve it', TIMEOUT, () => scenario(env, 'criss-cross', {}, async ({ page, site, touch }) => {
    await startVariant(page, site, 'cross', { mode: '2d', touch });
    assert.equal(await textOf(page.locator('.lo-status')), 'A tap flips the corners too.');
    const before = await jarStates(page);
    await jar(page, 0, 0).click();
    const changed = (await jarStates(page)).flatMap((on, i) => (on === before[i] ? [] : [i]));
    assert.deepEqual(changed, [0, 4], 'the top left jar and the middle one, not the jars beside it');
    await page.getByRole('button', { name: /Undo/ }).click();
    assert.deepEqual(await jarStates(page), before);
    // A hint takes the line over; the next tap gives it back to the rule.
    await page.getByRole('button', { name: /Hint/ }).click();
    assert.match(await textOf(page.locator('.lo-status')), /^Try the jar in row/);
    await jar(page, 2, 2).click();
    assert.equal(await textOf(page.locator('.lo-status')), 'A tap flips the corners too.');
    await solveWithHints(page);
    assert.ok((await jarStates(page)).every((on) => !on), 'solved with every jar dark');
  }));

  it('Lights On in 3D: the picture says what to do, and the glowing board is the solved one', TIMEOUT, () => scenario(env, 'lights-on 3d', {}, async ({ page, site, touch }) => {
    await startVariant(page, site, 'on', { mode: '3d', touch });
    assert.match(await page.locator('.board3d canvas').getAttribute('aria-label'), /flip it and the jars next to it/);
    assert.equal(await textOf(page.locator('.lo-status')), 'Light every jar.');
    await solveWithHints(page);
    assert.match(await textOf(solved(page).locator('h2')), /Every jar is glowing!/);
    assert.ok((await jarStates(page)).every(Boolean));
  }));

  it('Criss-cross in 3D: the picture is told about the corners', TIMEOUT, () => scenario(env, 'criss-cross 3d', {}, async ({ page, site, touch }) => {
    await startVariant(page, site, 'cross', { mode: '3d', touch });
    assert.match(await page.locator('.board3d canvas').getAttribute('aria-label'), /touching its corners/);
    await solveWithHints(page);
    assert.ok((await jarStates(page)).every((on) => !on));
  }));

  it('the three ways to play fit a small phone, on the menu and in the puzzle', TIMEOUT, () => scenario(env, 'lights variants phone', { screen: 'smallPhone' }, async ({ page, site, touch }) => {
    await openGame(page, site, game);
    await switchView(page, '2d');
    assert.ok(await fitsWidth(page));
    assert.deepEqual(await problemsOnScreen(page), []);
    for (const id of ['on', 'cross']) {
      // The radio button lies invisibly over its label (a segmented choice), so it is what a finger touches.
      await page.locator(`#game-${id}`).tap();
      assert.ok(await page.locator(`#game-${id}`).isChecked(), `a tap picks ${id}`);
    }
    await startRound(page, game, { mode: '2d', touch });
    assert.ok(await fitsWidth(page));
    // Saying what is different must not push the buttons off the first screen: a child would not think to scroll for Hint.
    const hint = await page.getByRole('button', { name: /Hint/ }).boundingBox();
    assert.ok(hint.y + hint.height <= page.viewportSize().height, `Hint ends at ${Math.round(hint.y + hint.height)}px of ${page.viewportSize().height}px`);
    assert.deepEqual(await problemsOnScreen(page), []);
  }));
});
