// Robot Path's "Make a level", through the real screens: building a board by keyboard and by touch, being told whether it can be solved,
// trying it, giving it to a friend, and keeping it (in the browser, and in a JSON file that is saved and opened again).
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { MIN_TARGET, problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { expectPicture, openGame, switchView } from '../support/flow.mjs';
import { GAMES } from '../support/games.mjs';
import { placesOnScreen, unreachableControls } from '../support/reach.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { activate, button, eventually, fitsWidth, tap, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 300_000 };
const ROBOT = GAMES.find((game) => game.slug === 'robot-path');

/** The answer to a fresh 5×5 board (robot bottom left facing up, battery top right): up four, turn right, along four. */
const ACROSS = ['forward', 'forward', 'forward', 'forward', 'right', 'forward', 'forward', 'forward', 'forward'];
/** The same way, picking up a gem put two squares up from the robot. */
const ACROSS_WITH_GEM = ['forward', 'forward', 'pick', 'forward', 'forward', 'right', 'forward', 'forward', 'forward', 'forward'];

const square = (page, x, y) => page.locator(`.maker__square[data-x="${x}"][data-y="${y}"]`);
const thing = (page, name) => page.locator('.maker__tools').getByRole('button', { name, exact: true });
const said = (page) => textOf(page.locator('.maker .board__status > span:last-child'));
const label = (page, x, y) => square(page, x, y).getAttribute('aria-label');
const save = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('kidsgames:robot-path') ?? '{}'));
const title = (page) => textOf(page.locator('.hud__title'));

/** Opens the editor from the level map, in the flat view unless asked for 3D. */
async function openMaker(page, site, view = '2d') {
  await openGame(page, site, ROBOT);
  await switchView(page, view);
  await activate(button(page, 'Make a level'));
  await page.locator('.maker__square').first().waitFor();
}

async function build(page, blocks) {
  for (const type of blocks) await page.locator(`.palette__block[data-type="${type}"]`).click();
}

/** Presses Run and waits for the robot to reach the battery and the next screen to open. */
async function run(page, next) {
  await activate(button(page, /^.*Run$/));
  await page.locator(next).first().waitFor({ timeout: 60_000 });
}

describe('Robot Path: make a level', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('a board is built by keyboard, and says whether it can be solved', TIMEOUT, () => scenario(env, 'maker keyboard', { screen: 'desktop' }, async ({ page, site }) => {
    await openMaker(page, site);
    assert.equal(await page.locator('.maker__square[tabindex="0"]').count(), 1, 'the board is one Tab stop');
    assert.equal(await label(page, 0, 4), 'Column 1, row 5: robot facing up');
    assert.equal(await label(page, 4, 0), 'Column 5, row 1: battery');

    await square(page, 0, 0).focus();
    for (const key of ['ArrowRight', 'ArrowRight', 'ArrowDown', 'Enter']) await page.keyboard.press(key);
    assert.equal(await label(page, 2, 1), 'Column 3, row 2: rock');
    assert.equal(await said(page), 'Rock put down. The shortest way is 9 blocks.');
    for (const key of ['ArrowUp', 'ArrowRight', 'Enter', 'ArrowDown', 'ArrowRight', 'Enter']) await page.keyboard.press(key);
    assert.equal(await said(page), 'Rock put down. The robot cannot get to the battery. Take a rock away.');
    assert.equal(await button(page, 'Try it').isDisabled(), true);
    assert.equal(await button(page, 'Give it to a friend').isDisabled(), true);

    await activate(thing(page, 'Eraser'));
    await activate(square(page, 4, 1));
    // The other rock stays on the top row, so the way up and along is shut and the next shortest takes one more block.
    assert.equal(await said(page), 'Square emptied. The shortest way is 10 blocks.');
    assert.equal(await button(page, 'Try it').isDisabled(), false);
    await activate(square(page, 0, 4));
    assert.equal(await said(page), 'The robot and the battery have to stay. Choose them to move them.');

    await activate(thing(page, 'Robot'));
    await activate(square(page, 0, 4));
    assert.match(await said(page), /^Robot turned to face right\./);
    assert.equal(await label(page, 0, 4), 'Column 1, row 5: robot facing right');
    await activate(thing(page, 'Rock'));
    await activate(square(page, 4, 0));
    assert.equal(await said(page), 'The robot or the battery is on that square. Move it first.');
    assert.equal(await label(page, 4, 0), 'Column 5, row 1: battery');
  }));

  it('a child tries their own level and comes back to it, with nothing saved as a star', TIMEOUT, () => scenario(env, 'maker try', { screen: 'desktop' }, async ({ page, site }) => {
    await openMaker(page, site);
    await activate(button(page, 'Try it'));
    await page.locator('.palette__block').first().waitFor();
    assert.equal(await title(page), 'Your level');
    assert.equal(await textOf(page.locator('.hud__stat .hud__value').first()), '0/13');
    await activate(button(page, 'Back to my level'));
    await page.locator('.maker__square').first().waitFor();

    await activate(button(page, 'Try it'));
    await build(page, ACROSS);
    await run(page, '.maker');
    assert.equal(await said(page), 'You solved it with 9 blocks! The shortest way is 9 blocks.');
    await eventually(async () => (await page.evaluate(() => document.activeElement?.textContent ?? '')).includes('Give it to a friend'), { message: 'the focus on Give it to a friend' });
    assert.deepEqual((await save(page)).bestStars ?? {}, {});
  }));

  it('a friend solves it for stars that are not saved, can play it again, and makes one back', TIMEOUT, () => scenario(env, 'maker friend', { screen: 'phone' }, async ({ page, site, touch }) => {
    await openMaker(page, site);
    await tap(page, thing(page, 'Gem'), { touch });
    await tap(page, square(page, 0, 2), { touch });
    assert.equal(await said(page), 'Gem put down. The shortest way is 10 blocks.');
    await tap(page, button(page, 'Give it to a friend'), { touch });
    assert.equal(await textOf(page.locator('h1')), 'Pass it to your friend!');
    assert.match(await textOf(page.locator('.result__level')), /and collect the gem\.$/);

    for (const next of ['start', 'again']) {
      await tap(page, button(page, next === 'start' ? 'I am the friend: start' : 'Play it again'), { touch });
      await page.locator('.palette__block').first().waitFor();
      assert.equal(await title(page), 'A friend’s level');
      await build(page, ACROSS_WITH_GEM);
      await run(page, '.result');
      assert.equal(await textOf(page.locator('h1')), 'You did it!');
      assert.equal(await page.locator('.result__stars').getAttribute('aria-label'), '3 out of 3 stars');
    }
    const kept = await save(page);
    assert.deepEqual([kept.bestStars, kept.extra.bestBlocks], [{}, undefined], 'nothing about the friend’s round is saved');

    await tap(page, button(page, 'Make one back'), { touch });
    await page.locator('.maker__square').first().waitFor();
    assert.equal(await label(page, 0, 2), 'Column 1, row 3: empty', 'the friend starts from a fresh board');
  }));

  it('the level is remembered, saved to a file and opened again; a wrong file changes nothing', TIMEOUT, () => scenario(env, 'maker file', { screen: 'desktop', expected: [/BAD_LEVEL_FILE/] }, async ({ page, site }) => {
    await openMaker(page, site);
    await square(page, 1, 1).click();
    await page.reload();
    await openMaker(page, site);
    assert.equal(await label(page, 1, 1), 'Column 2, row 2: rock', 'the board is remembered');

    const [download] = await Promise.all([page.waitForEvent('download'), button(page, 'Save to a file').click()]);
    assert.equal(download.suggestedFilename(), 'robot-path-level.json');
    const text = readFileSync(await download.path(), 'utf8');
    assert.deepEqual(JSON.parse(text), { app: 'kids-learning-games', kind: 'robot-path-level', version: 1, world: 1, size: 5, map: ['....G', '.#...', '.....', '.....', '^....'] });

    await button(page, 'Start again').click();
    await button(page, 'Yes, start again').click();
    await eventually(async () => (await label(page, 1, 1)).endsWith('empty'), { message: 'a new board' });
    assert.match(await said(page), /^A new board\./);

    const open = (body) => page.locator('input[type="file"]').setInputFiles({ name: 'level.json', mimeType: 'application/json', buffer: Buffer.from(body) });
    await open(text);
    await eventually(async () => (await label(page, 1, 1)).endsWith('rock'), { message: 'the saved level' });
    assert.match(await said(page), /^Level opened\./);
    for (const wrong of ['{"app":"something else"}', 'not a level at all']) {
      await open(wrong);
      await eventually(async () => (await said(page)) === 'That file is not a Robot Path level. Nothing was changed.', { message: 'the refusal' });
      assert.equal(await label(page, 1, 1), 'Column 2, row 2: rock');
    }

    await activate(button(page, 'Cave'));
    await activate(button(page, '6 × 6'));
    assert.equal(await page.locator('.maker__square').count(), 36);
    assert.equal(await page.locator('.maker__art .board.world-4').count(), 1, 'the board looks like the Cave');
  }));

  it('a made level plays in 3D, keeps the blocks when the view changes, and goes back to the maker', TIMEOUT, () => scenario(env, 'maker 3d', { screen: 'desktop' }, async ({ page, site }) => {
    await openMaker(page, site, '3d');
    await activate(button(page, 'Try it'));
    await expectPicture(page);
    assert.equal(await title(page), 'Your level');
    await build(page, ['forward', 'right']);
    await activate(button(page, '2D view'));
    await page.locator('.board-wrap').waitFor();
    assert.equal(await title(page), 'Your level');
    assert.equal(await page.locator('.strip > .block--forward').count(), 1, 'the blocks came along');
    assert.equal(await page.locator('.strip > .block--right').count(), 1);
    await activate(button(page, 'Back to my level'));
    await page.locator('.maker__square').first().waitFor();
  }));

  for (const screen of ['smallPhone', 'tinyPhone']) {
    it(`the maker and the friend’s screens fit on a ${screen}`, TIMEOUT, () => scenario(env, `maker ${screen}`, { screen }, async ({ page, site }) => {
      const fits = async (what) => {
        assert.equal(await fitsWidth(page), true, `${what}: no sideways scrolling`);
        assert.deepEqual(await unreachableControls(page), [], `${what}: every control can be reached`);
        assert.deepEqual(await problemsOnScreen(page), [], what);
      };
      await openMaker(page, site);
      await square(page, 2, 2).click();
      await fits('the 5×5 maker');
      await activate(button(page, '6 × 6'));
      await activate(button(page, '5 × 5'));
      await activate(button(page, '6 × 6'));
      await fits('the 6×6 maker');
      await activate(button(page, '5 × 5'));
      await activate(button(page, 'Try it'));
      await page.locator('.palette__block').first().waitFor();
      await fits('the tried level');
      await activate(button(page, 'Back to my level'));
      await page.locator('.maker__square').first().waitFor();
      await activate(button(page, 'Give it to a friend'));
      await fits('the handover');
      await activate(button(page, 'I am the friend: start'));
      await page.locator('.palette__block').first().waitFor();
      await build(page, ACROSS);
      await run(page, '.result');
      await fits('the friend’s result');
    }));
  }

  for (const [width, height] of [[667, 375], [568, 320]]) {
    it(`sideways at ${width}×${height}, the things and the board are on screen together`, TIMEOUT, () => scenario(env, `maker ${width}x${height}`, { screen: 'landscapePhone', contextOptions: { viewport: { width, height } } }, async ({ page, site }) => {
      await openMaker(page, site);
      await page.locator('.maker-scene').evaluate((scene) => scene.scrollTo(0, 0));
      for (const part of ['.maker__tools .chip', '.maker__board']) {
        assert.ok((await placesOnScreen(page, part)).every((p) => p.onScreen), `${part} is on screen`);
      }
      // Measured here, in the sideways window: the accessibility check below makes the window tall, which ends the sideways layout.
      for (const size of ['5 × 5', '6 × 6']) {
        await activate(button(page, size));
        const small = (await placesOnScreen(page, '.maker__square')).filter((p) => p.width < MIN_TARGET || p.height < MIN_TARGET);
        assert.deepEqual(small, [], `${size}: every square is at least ${MIN_TARGET}px`);
      }
      await activate(button(page, '5 × 5'));
      assert.equal(await fitsWidth(page), true, 'no sideways scrolling');
      assert.deepEqual(await unreachableControls(page), []);
      assert.deepEqual(await problemsOnScreen(page), []);
    }));
  }
});
