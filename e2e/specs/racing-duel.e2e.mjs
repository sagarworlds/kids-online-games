// Times-Table Racing with two children on one screen, through the real screens: the menu offers it, each child answers their own questions on their own
// side (by touch, both fingers at once, or with keys 1–4 and 7–0), the first to twenty wins, and nothing of the child's own is changed.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { placesOnScreen, unreachableControls } from '../support/reach.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { button, eventually, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 180_000 };
const GAME = '/src/games/times-table-racing/index.html';
const SAVE = 'kidsgames:times-table-racing';
const RACE_LENGTH = 20;

const side = (page, player) => page.locator('.duel__side').nth(player);
/** "0/20" and the like, as the top bar shows each player's count. */
const counts = (page) => page.locator('.hud__stat .hud__value').allTextContents();

async function openMenu(page, site) {
  await page.goto(`${site.url}${GAME}`);
  await page.locator('.menu').waitFor();
}

async function startDuel(page, site, { level } = {}) {
  await openMenu(page, site);
  if (level) await page.locator(`input[value="${level}"]`).check({ force: true });
  await page.locator('#players-2').check({ force: true });
  await button(page, 'Start race').click();
  await page.locator('.duel__side .option:not([disabled])').first().waitFor({ timeout: 10_000 });
}

/** Which of a player's four buttons is right, or wrong, worked out from the question in front of them. */
async function choice(page, player, { right = true } = {}) {
  assert.equal(await side(page, player).locator('.question.is-reveal').count(), 0, `Player ${player + 1} has a question, not the fact shown after a miss`);
  const question = await textOf(side(page, player).locator('.question'));
  const [, a, b, c] = question.match(/^(\d+|\?) × (\d+|\?) = (\d+|\?)$/) ?? [];
  assert.ok(c, `a question to read: "${question}"`);
  const answer = c === '?' ? Number(a) * Number(b) : Number(c) / Number(a === '?' ? b : a);
  const values = await side(page, player).locator('.option__value').allTextContents();
  const index = values.findIndex((value) => (Number(value) === answer) === right);
  return { index, button: side(page, player).locator('.option').nth(index) };
}

const PLAYER_KEYS = [['1', '2', '3', '4'], ['7', '8', '9', '0']];

describe('Times-Table Racing for two', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('is offered on the menu, which then drops what only a lone racer uses', TIMEOUT, () => scenario(env, 'duel menu', {}, async ({ page, site }) => {
    await openMenu(page, site);
    const shown = () => page.evaluate(() => ({
      note: !document.querySelector('.menu__players-note').hidden,
      ghost: !document.querySelector('.menu__best-time').hidden,
      view: document.querySelector('.menu__view') ? !document.querySelector('.menu__view').hidden : null,
    }));
    const alone = await shown();
    assert.deepEqual([alone.note, alone.ghost], [false, true]);
    await page.locator('#players-2').check({ force: true });
    const together = await shown();
    assert.deepEqual([together.note, together.ghost], [true, false]);
    if (alone.view !== null) assert.deepEqual([alone.view, together.view], [true, false]);
    assert.deepEqual(await problemsOnScreen(page), []);
    await page.locator('#players-1').check({ force: true });
    assert.deepEqual(await shown(), alone);
  }));

  it('gives each child their own questions and buttons, keys 1 to 4 and 7 to 0', TIMEOUT, () => scenario(env, 'duel keys', {}, async ({ page, site }) => {
    await openMenu(page, site);
    await page.locator('#players-2').check({ force: true });
    await button(page, 'Start race').click();
    await page.locator('.duel__side').nth(1).waitFor();
    assert.equal(await page.locator('.duel__side .option:disabled').count(), 8, 'nothing can be answered during "Ready, set, go"');
    await page.locator('.duel__side .option:not([disabled])').first().waitFor();
    assert.deepEqual(await counts(page), ['0/20', '0/20']);

    await page.keyboard.press(PLAYER_KEYS[1][(await choice(page, 1)).index]);
    assert.deepEqual(await counts(page), ['0/20', '1/20'], 'key for the right side moves only Player 2');
    await page.keyboard.press(PLAYER_KEYS[0][(await choice(page, 0)).index]);
    assert.deepEqual(await counts(page), ['1/20', '1/20']);

    // A wrong answer shows the fact and locks that child's buttons alone.
    await page.keyboard.press(PLAYER_KEYS[1][(await choice(page, 1, { right: false })).index]);
    await side(page, 1).locator('.question.is-reveal').waitFor();
    assert.match(await textOf(side(page, 1).locator('.question')), /^\d+ × \d+ = \d+$/);
    assert.equal(await side(page, 1).locator('.option:disabled').count(), 4);
    assert.equal(await side(page, 0).locator('.option:disabled').count(), 0);
    await eventually(async () => (await side(page, 1).locator('.option:not([disabled])').count()) === 4, { message: 'Player 2 to get the next question' });

    // Enter on a focused button answers too.
    await (await choice(page, 0)).button.press('Enter');
    assert.deepEqual(await counts(page), ['2/20', '1/20']);

    await page.keyboard.press('Escape');
    assert.equal(await page.locator('.duel__side .option:disabled').count(), 8, 'paused');
    await button(page, 'Resume').click();
    assert.equal(await page.locator('.duel__side .option:disabled').count(), 0);
  }));

  it('counts two fingers touching at once, one for each child', TIMEOUT, () => scenario(env, 'duel fingers', { screen: 'smallPhone' }, async ({ page, context, site }) => {
    await startDuel(page, site);
    const centre = async (player) => {
      const box = await (await choice(page, player)).button.boundingBox();
      return { x: box.x + box.width / 2, y: box.y + box.height / 2, id: player + 1 };
    };
    const fingers = [await centre(0), await centre(1)];
    const touch = await context.newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: fingers });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await eventually(async () => (await counts(page)).join() === '1/20,1/20', { message: 'both answers to count, once each' });

    // One tap is one answer. The buttons are the next question's by the time the browser sends its click, which must not answer them.
    await (await choice(page, 0)).button.tap();
    await page.waitForTimeout(300);
    assert.deepEqual(await counts(page), ['2/20', '1/20']);
    assert.equal(await side(page, 0).locator('.question.is-reveal').count(), 0, 'no second, unasked answer');
    assert.equal(await side(page, 0).locator('.option:not([disabled])').count(), 4);

    // A finger that slides off a button before lifting takes its press back.
    const held = await centre(0);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [held] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ ...held, y: held.y - 200 }] });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(300);
    assert.deepEqual(await counts(page), ['2/20', '1/20']);
    assert.equal(await side(page, 0).locator('.question.is-reveal').count(), 0);
  }));

  it('is won by the first to twenty, and changes nothing that is saved', TIMEOUT, () => scenario(env, 'duel finish', {}, async ({ page, site }) => {
    await openMenu(page, site);
    const saved = () => page.evaluate((key) => localStorage.getItem(key), SAVE);
    const before = await saved();
    await startDuel(page, site, { level: 'hard' });
    assert.equal(await page.locator('.duel__side .typed').count(), 0, 'Hard has buttons for two: a typing box cannot be shared');
    assert.equal(await page.locator('.duel__side .option').count(), 8);

    for (let done = 1; done <= RACE_LENGTH; done += 1) {
      await (await choice(page, 1)).button.click();
      assert.equal((await counts(page))[1], `${done}/20`);
    }
    assert.equal(await page.locator('.duel__side .option:not([disabled])').count(), 0, 'the race is over for both');
    await page.locator('.result').waitFor();
    assert.equal(await textOf(page.locator('.result h1')), 'Player 2 wins!');
    assert.deepEqual(await page.locator('.result__stat dt').allTextContents(), ['Player 1', 'Player 2']);
    assert.deepEqual(await page.locator('.result__stat dd:not(.result__detail)').allTextContents(), ['0 of 20', '20 of 20']);
    assert.equal(await saved(), before, 'no stars, ghost or practice list for a friendly race');
    assert.deepEqual(await problemsOnScreen(page), []);

    await button(page, 'Change tables').click();
    await page.locator('.menu').waitFor();
    assert.ok(await page.locator('#players-2').isChecked(), 'the menu remembers there are two of you');
  }));

  for (const viewport of [{ width: 360, height: 640 }, { width: 320, height: 568 }, { width: 667, height: 375 }, { width: 568, height: 320 }, { width: 1024, height: 768 }]) {
    const size = `${viewport.width}x${viewport.height}`;
    it(`has each child's buttons on screen, on their own side (${size})`, TIMEOUT, () => scenario(env, `duel ${size}`, { screen: 'smallPhone', contextOptions: { viewport } }, async ({ page, site }) => {
      await startDuel(page, site);
      // A wrong answer on one side: the longest thing a side ever shows is the fact, and it must not push the buttons away.
      await (await choice(page, 1, { right: false })).button.tap();
      await side(page, 1).locator('.question.is-reveal').waitFor();

      const places = await placesOnScreen(page, '.duel__side .option');
      assert.equal(places.length, 8);
      for (const [index, place] of places.entries()) {
        assert.ok(place.onScreen, `button ${index + 1} is on screen`);
        assert.ok(place.width >= 48 && place.height >= 48, `button ${index + 1} is ${place.width}x${place.height}, at least 48x48`);
      }
      assert.deepEqual(await unreachableControls(page), []);
      const boxes = await page.evaluate(() => {
        const rect = (node) => node.getBoundingClientRect().toJSON();
        const [first, second] = document.querySelectorAll('.duel__side');
        return { first: rect(first), second: rect(second), track: rect(document.querySelector('.race__track')), lines: [...document.querySelectorAll('.duel__side .question')].map((node) => node.scrollWidth <= node.clientWidth + 1) };
      });
      assert.ok(boxes.first.right <= boxes.second.left + 1, 'Player 1 is on the left, Player 2 on the right');
      const beside = viewport.width > viewport.height && viewport.height <= 500;
      if (beside) assert.ok(boxes.first.right <= boxes.track.left + 1 && boxes.track.right <= boxes.second.left + 1, 'a phone on its side has the track between the two');
      else assert.ok(boxes.track.bottom <= boxes.first.top + 1, 'the track is above the two');
      assert.ok(boxes.track.height >= 120 && boxes.track.width >= 150, `the track is big enough to watch (${boxes.track.width}x${boxes.track.height})`);
      assert.deepEqual(boxes.lines, [true, true], 'the question and the fact fit on one line');
      // Neither child's buttons sit lower than the other's, as they would if a name or a fact wrapped on one side.
      const tops = await page.evaluate(() => [...document.querySelectorAll('.duel__side .options')].map((node) => Math.round(node.getBoundingClientRect().top)));
      assert.ok(Math.abs(tops[0] - tops[1]) <= 1, `both children's buttons start at the same height (${tops})`);
      assert.deepEqual(await problemsOnScreen(page, { keyboard: false }), []);
    }));
  }
});
