// Simon Says' "Learn a song", through the real screens: "Twinkle, Twinkle" is played to the child a line at a time and played back, with the help the level
// gives (a ring on the next pad on Easy; from memory on Hard, where only a wrong note shows the pad), then the whole song; a hidden tab stops it; it fits
// small phones both ways up and passes the accessibility checks; and it works on the 3D pads.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { SONG_PADS, TWINKLE } from '../../src/games/simon-says/logic/song.js';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { expectPicture, openGame, switchView } from '../support/flow.mjs';
import { placesOnScreen, unreachableControls } from '../support/reach.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { button, fitsWidth, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 150_000 };

async function openSong(page, site, level, view = '2d') {
  await openGame(page, site, { slug: 'simon-says', menu: '.menu' });
  await switchView(page, view);
  await page.getByRole('radio', { name: new RegExp(`^${level}`) }).check();
  await page.getByRole('radio', { name: /^Learn a song/ }).check();
  await button(page, /Start/).click();
  await page.locator('.song__notes').waitFor();
}

const status = (page) => textOf(page.locator('.simon__status'));
const statusSays = (page, pattern) => page.waitForFunction((source) => new RegExp(source).test(document.querySelector('.simon__status')?.textContent ?? ''), pattern.source, { timeout: 30_000 });
const turn = (page) => statusSays(page, /^Your turn/);
const count = (page) => textOf(page.locator('.song__count'));
const pad = (page, id) => page.locator(`.pad[data-pad="${id}"]`);
const ringed = (page) => page.locator('.pad.is-next').evaluateAll((pads) => pads.map((p) => Number(p.dataset.pad)));
const played = (page) => page.locator('.song__note.is-played').count();
const letters = (page) => page.locator('.song__letter').allTextContents();
const next = (page) => button(page, /Next line/);
const someoneElsesPad = (id) => (id + 1) % SONG_PADS.length;

/** How many pads reach beyond the left, right or bottom edge of the board that holds them. */
const padsOutsideBoard = (page) => page.locator('.pads').first().evaluate((board) => {
  const edge = board.getBoundingClientRect();
  return [...board.querySelectorAll('.pad')].filter((node) => {
    const box = node.getBoundingClientRect();
    return box.left < edge.left - 1 || box.right > edge.right + 1 || box.bottom > edge.bottom + 1;
  }).length;
});

/** Everything named is wholly on screen without scrolling, at least a finger wide if it is a pad or a button, and nothing is wider than the screen. */
async function assertAllOnScreen(page, size, parts) {
  const at = `${size.width}x${size.height}`;
  for (const part of parts) {
    const places = await placesOnScreen(page, part);
    assert.ok(places.length > 0 && places.every((p) => p.onScreen), `${at}: every ${part} is on screen (${JSON.stringify(places)})`);
    if (part !== '.song__note') assert.ok(places.every((p) => p.width >= 48 && p.height >= 48), `${at}: every ${part} is big enough to tap`);
    // Six pads in three columns must fit their board: a pad wider than its column sticks out past the edge even where the screen has room.
    if (part === '.pad') assert.equal(await padsOutsideBoard(page), 0, `${at}: no pad sticks out of the board`);
  }
  assert.ok(await fitsWidth(page), `${at}: no sideways scrolling`);
  assert.deepEqual(await unreachableControls(page), []);
}

describe('Simon Says: learn a song', () => {
  const env = {};
  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('teaches the song a line at a time, with a ring on the next pad on Easy, then plays the whole of it', TIMEOUT, () => scenario(env, 'song-easy', {}, async ({ page, site }) => {
    await openSong(page, site, 'Easy');
    assert.equal(await count(page), 'Line 1 of 6');
    // While the line plays the pads are off: a tap is ignored, not saved up.
    assert.equal(await pad(page, 0).getAttribute('aria-disabled'), 'true');
    await pad(page, 0).click({ force: true });
    await turn(page);
    assert.equal(await played(page), 0, 'the early tap was not counted');
    assert.equal(await next(page).getAttribute('aria-disabled'), 'true', 'not until the line is played');

    for (const [n, line] of TWINKLE.entries()) {
      if (n > 0) {
        await next(page).click();
        assert.equal(await count(page), `Line ${n + 1} of 6`);
        await turn(page);
      }
      assert.equal(await textOf(page.locator('.song__words')), line.words);
      if (n === 1) {
        // A wrong note costs nothing: the same note is still next, and it is said which.
        const wanted = SONG_PADS[line.pads[0]];
        const other = SONG_PADS[someoneElsesPad(wanted.id)];
        await pad(page, other.id).click();
        assert.equal(await status(page), `That was ${other.note}. Try ${wanted.note}: the pad with the ring.`);
        assert.equal(await played(page), 0);
      }
      for (const [i, id] of line.pads.entries()) {
        assert.deepEqual(await ringed(page), [id], `line ${n + 1}, note ${i + 1}: the ring is on the next pad`);
        await pad(page, id).click();
        assert.equal(await played(page), i + 1);
      }
      assert.deepEqual(await ringed(page), [], 'no ring once the line is done');
    }

    assert.match(await status(page), /learned the whole song/);
    await button(page, /Play the song/).click();
    await statusSays(page, /Here is your song/);
    await page.waitForFunction(() => document.querySelector('.song__count')?.textContent === 'Line 2 of 6', null, { timeout: 20_000 });
    assert.equal(await played(page), 7, 'the whole line is shown while it plays');
    // Start again stops the song and begins the lesson over.
    await button(page, /Start again/).click();
    assert.equal(await count(page), 'Line 1 of 6');
    await turn(page);
    assert.equal(await played(page), 0);
    assert.equal(await count(page), 'Line 1 of 6', 'the song that was stopped does not carry on');
  }));

  it('on Hard is played from memory: the cards are hidden, and only a wrong note shows the right pad', TIMEOUT, () => scenario(env, 'song-hard', { screen: 'phone' }, async ({ page, site }) => {
    await openSong(page, site, 'Hard');
    await turn(page);
    assert.deepEqual(await letters(page), Array(7).fill('?'));
    assert.deepEqual(await ringed(page), [], 'no ring before a mistake');
    const [first, ...rest] = TWINKLE[0].pads;

    await pad(page, someoneElsesPad(first)).click();
    assert.deepEqual(await ringed(page), [first]);
    await pad(page, first).click();
    assert.deepEqual(await ringed(page), [], 'the ring goes once they are back on track');
    assert.deepEqual((await letters(page)).slice(0, 2), [SONG_PADS[first].note, '?']);

    for (const id of rest) await page.keyboard.press(SONG_PADS[id].key); // keys 1-6 play the pads
    assert.match(await status(page), /You played line 1/);

    // Listening again hides the line, and Next line waits for the playing to end but stays open.
    await button(page, /Listen/).click();
    assert.deepEqual(await letters(page), Array(7).fill('?'));
    assert.equal(await next(page).getAttribute('aria-disabled'), 'true', 'not while it plays');
    await turn(page);
    assert.equal(await next(page).getAttribute('aria-disabled'), 'false');
  }));

  it('stops playing when the tab is hidden, and leaving in the middle of a line is quiet', TIMEOUT, () => scenario(env, 'song-hidden', {}, async ({ page, site }) => {
    await openSong(page, site, 'Easy');
    await page.locator('.pad.is-lit').first().waitFor();
    await page.evaluate(() => {
      Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
      document.dispatchEvent(new Event('visibilitychange'));
    });
    assert.match(await status(page), /^Stopped/);
    assert.equal(await pad(page, 0).getAttribute('aria-disabled'), 'false', 'the pads are theirs again');
    await assert.rejects(page.waitForFunction(() => document.querySelector('.pad.is-lit'), null, { timeout: 2000, polling: 30 }), /Timeout/, 'nothing carries on playing');

    await button(page, /Listen/).click();
    await page.locator('.pad.is-lit').first().waitFor();
    await button(page, /Menu/).click();
    await page.locator('.menu').waitFor();
  }));

  it('fits small phones, both ways up, and passes the accessibility checks', TIMEOUT, () => scenario(env, 'song-small', { screen: 'tinyPhone' }, async ({ page, site }) => {
    await openSong(page, site, 'Medium');
    await turn(page);
    assert.deepEqual(await problemsOnScreen(page, { keyboard: true }), []);

    for (const size of [{ width: 320, height: 568 }, { width: 667, height: 375 }, { width: 568, height: 320 }]) {
      await page.setViewportSize(size);
      await assertAllOnScreen(page, size, ['.pad', '.song__note', '.song__controls button']);
    }
  }));

  it('has six pads that fit the smallest phone in the classic game on Hard too', TIMEOUT, () => scenario(env, 'song-hard-pads', { screen: 'tinyPhone' }, async ({ page, site }) => {
    await openGame(page, site, { slug: 'simon-says', menu: '.menu' });
    await switchView(page, '2d');
    await page.getByRole('radio', { name: /^Hard/ }).check();
    await button(page, /Start/).click();
    await page.locator('.pad').first().waitFor();
    await assertAllOnScreen(page, { width: 320, height: 568 }, ['.pad']);
  }));

  it('works on the 3D pads, with the ring over the pad in the picture', TIMEOUT, () => scenario(env, 'song-3d', {}, async ({ page, site }) => {
    await openSong(page, site, 'Easy', '3d');
    await expectPicture(page);
    await turn(page);
    assert.equal(await page.locator('.pads--overlay .pad.is-next').count(), 1);
    assert.deepEqual(await ringed(page), [TWINKLE[0].pads[0]]);
    for (const id of TWINKLE[0].pads) await page.keyboard.press(SONG_PADS[id].key);
    assert.match(await status(page), /You played line 1/);
    assert.deepEqual(await problemsOnScreen(page, { keyboard: true }), []);
  }));
});
