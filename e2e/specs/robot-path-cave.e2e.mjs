// Robot Path's Cave world in the browser: the "If wall ahead" block is built with the keyboard, the robot's look ahead shows on the board and
// in words while stepping, and a cave level is won in both views. The levels themselves are proven solvable by the unit tests.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { expectPicture, openGame, switchView } from '../support/flow.mjs';
import { GAMES } from '../support/games.mjs';
import { unreachableControls } from '../support/reach.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { activate, button, eventually, fitsWidth, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 300_000 };
const ROBOT = GAMES.find((game) => game.slug === 'robot-path');
/** A child who has finished World 3, so level 31 is open. */
const atTheCave = (settings = null) => (context) => context.addInitScript(([save, locked]) => {
  if (localStorage.getItem('kidsgames:robot-path') === null) localStorage.setItem('kidsgames:robot-path', save);
  if (locked) localStorage.setItem('kidsgames:settings', locked);
}, [JSON.stringify({ version: 1, bestStars: { 'level-30': 1 }, bestScore: 0, badges: [], extra: {} }), settings]);

/** Presses a palette block, or a button on a block, with the keyboard. */
const press = (page, name) => activate(page.getByRole('button', { name }));
const palette = (page, type) => activate(page.locator(`.palette__block[data-type="${type}"]`));

/** Level 31's answer, as a child would build it: Repeat ×9 holding Forward and "If wall ahead" holding Turn right. */
async function buildFeelTheWall(page) {
  await palette(page, 'repeat');
  const more = page.getByRole('button', { name: /^More times, repeat block 1$/ });
  for (let times = 2; times < 9; times++) await activate(more);
  await palette(page, 'forward');
  await palette(page, 'ifWall');
  await palette(page, 'right');
  assert.equal(await textOf(page.locator('.editor__count')), 'Blocks: 4 of 6');
  assert.equal(await page.locator('ol[aria-label="Inside If wall ahead block 2"] > .block--right').count(), 1, 'Turn right went inside the If');
}

/** What the robot's look ahead shows on the flat board: 'blocked', 'clear' or nothing. */
const feeler = (page) => page.locator('.feeler').evaluate((line) => (line.getAttribute('visibility') === 'hidden' ? null : line.classList.contains('feeler--blocked') ? 'blocked' : 'clear'));

/** The words under the board, without the tone's icon beside them. */
const said = (page) => textOf(page.locator('.board__status > span:last-child'));

/** Blocks (at any depth of nesting) that stick out of the box they are in, one line each. */
const blocksOutOfTheirBox = (page) => page.locator('.editor .block').evaluateAll((blocks) => blocks.flatMap((block) => {
  const box = block.getBoundingClientRect();
  const holder = block.parentElement.getBoundingClientRect();
  return box.left >= holder.left - 1 && box.right <= holder.right + 1 ? [] : [`${block.className}: ${Math.round(box.width)}px in ${Math.round(holder.width)}px`];
}));

/** Parts of the block editor that reach past the side of the screen, one line each. */
const partsOffScreen = (page) => page.locator('.editor .block, .editor .block button').evaluateAll((parts) => parts.flatMap((part) => {
  const box = part.getBoundingClientRect();
  return box.width === 0 || (box.left >= -1 && box.right <= innerWidth + 1) ? [] : [`${part.className} "${part.getAttribute('aria-label') ?? ''}" ends at ${Math.round(box.right)}px`];
}));

const winsWithThreeStars = async (page) => {
  await page.locator('.result').waitFor({ timeout: 60_000 });
  assert.equal(await page.locator('.result__stars').getAttribute('aria-label'), '3 out of 3 stars');
};

describe('Robot Path: the Cave world', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('a child builds the If program by keyboard, steps through the looks, and wins', TIMEOUT, () => scenario(env, 'cave keyboard', { screen: 'desktop', prepare: atTheCave() }, async ({ page, site }) => {
    await openGame(page, site, ROBOT);
    await switchView(page, '2d');
    assert.equal(await textOf(page.locator('#world-4')), 'World 4: Cave');
    await activate(page.locator('.levelbtn[data-level="31"]'));
    await page.locator('.palette__block[data-type="ifWall"]').waitFor();
    await buildFeelTheWall(page);

    // Forward, look (clear) three times; the fourth look finds the rock at the end of the corridor.
    const seen = [];
    for (let step = 0; step < 8; step++) {
      await press(page, /Step$/);
      if (step % 2 === 1) seen.push([await said(page), await feeler(page)]);
      else assert.equal(await feeler(page), null, 'the look is cleared away once the robot moves');
    }
    assert.deepEqual(seen, [['Wall ahead: no', 'clear'], ['Wall ahead: no', 'clear'], ['Wall ahead: no', 'clear'], ['Wall ahead: yes', 'blocked']]);
    await eventually(async () => (await page.locator('.block--ifWall.is-active').count()) === 1, { message: 'the If block to be lit while it looks' });

    await press(page, /Run$/);
    // The next look with a clear way ahead comes while it runs: the board shows it, the words under the board do not.
    await page.waitForFunction(() => document.querySelector('.feeler--clear[visibility="visible"]') !== null);
    assert.equal(await textOf(page.locator('.board__status')), '', 'the look is not read out again and again while the program runs');
    await winsWithThreeStars(page);
  }));

  it('tinyPhone: blocks nested four deep, as level 40 needs, still fit', TIMEOUT, () => scenario(env, 'cave deep nesting', { screen: 'tinyPhone', prepare: atTheCave() }, async ({ page, site }) => {
    await openGame(page, site, ROBOT);
    await switchView(page, '2d');
    await page.locator('.levelbtn[data-level="31"]').click();
    for (const type of ['repeat', 'repeat', 'repeat', 'ifWall', 'right']) await page.locator(`.palette__block[data-type="${type}"]`).click();
    assert.deepEqual(await blocksOutOfTheirBox(page), []);
    assert.deepEqual(await partsOffScreen(page), []);
    assert.ok(await fitsWidth(page), 'no sideways scrolling');
  }));

  it('a grown-up\'s "hard" lock plays Space and Cave', TIMEOUT, () => scenario(env, 'cave hard lock', { screen: 'desktop', prepare: atTheCave(JSON.stringify({ version: 1, sound: true, readAloud: false, difficultyLock: 'hard' })) }, async ({ page, site }) => {
    await openGame(page, site, ROBOT);
    assert.deepEqual(await page.locator('.world h2').allTextContents(), ['World 3: Space', 'World 4: Cave']);
    assert.match(await textOf(page.locator('.lock-note')), /Worlds 3 and 4\.$/);
  }));

  for (const screen of ['phone', 'tinyPhone', 'landscapePhone']) {
    it(`${screen}: the cave board and the nested blocks fit, and pass the accessibility checks`, TIMEOUT, () => scenario(env, `cave ${screen}`, { screen, prepare: atTheCave() }, async ({ page, site }) => {
      await openGame(page, site, ROBOT);
      await switchView(page, '2d');
      await page.locator('.levelbtn[data-level="31"]').click();
      await page.locator('.palette__block[data-type="ifWall"]').waitFor();
      await buildFeelTheWall(page);
      assert.ok(await fitsWidth(page), 'no sideways scrolling');
      assert.deepEqual(await blocksOutOfTheirBox(page), [], 'every block stays inside the Repeat or If that holds it');
      assert.deepEqual(await unreachableControls(page), []);
      assert.deepEqual(await problemsOnScreen(page, { keyboard: false }), []);
    }));
  }

  it('3D: the cave level plays with an If, and the look is shown', TIMEOUT, () => scenario(env, 'cave 3d', { screen: 'desktop', prepare: atTheCave() }, async ({ page, site }) => {
    await openGame(page, site, ROBOT);
    await switchView(page, '3d');
    await page.locator('.levelbtn[data-level="31"]').click();
    await expectPicture(page);
    await buildFeelTheWall(page);
    await button(page, /Step$/).click();
    await button(page, /Step$/).click();
    assert.equal(await said(page), 'Wall ahead: no');
    await button(page, /Run$/).click();
    await winsWithThreeStars(page);
  }));
});
