// Spot the Difference's "Make one for a friend", through the real screens: a picture is changed by keyboard and by touch,
// handed over without showing how, and solved by the friend by tapping the changes; nothing is saved; and the screens fit
// and pass the accessibility checks on small and sideways phones.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { placesOnScreen, unreachableControls } from '../support/reach.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { activate, button, eventually, fitsWidth, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 180_000 };
const GAME = '/src/games/spot-the-difference/index.html';
/** The pictures are drawn in a space this wide and high. */
const WIDE = 800;

async function openMaker(page, site) {
  await page.goto(`${site.url}${GAME}`);
  await page.locator('.menu').waitFor();
  await activate(button(page, /Make one for a friend/));
  await page.locator('.maker').waitFor();
}

const note = (page) => textOf(page.locator('.spot__note'));
const tool = (page, name) => page.getByRole('button', { name, exact: true });
const changes = (page) => page.locator('.maker__changes li > span').allTextContents();

/** Chooses a thing with the arrow keys (`presses` of them) and returns the name in the message. */
async function choose(page, presses) {
  const frame = page.locator('.maker__picture');
  await frame.focus();
  for (let i = 0; i < presses; i++) await page.keyboard.press('ArrowRight');
  return note(page);
}

/** Takes a thing away, moving on past any that is too close to a change already made. */
async function takeOneAway(page) {
  for (let tries = 0; tries < 12; tries++) {
    await choose(page, 2);
    await activate(tool(page, 'Take away'));
    if (/is missing\./.test(await note(page))) return;
    assert.equal(await note(page), 'That is too close to another change. Try a thing farther away.');
  }
  assert.fail('no thing could be taken away');
}

/** Three changes: a new colour, a thing taken away and a thing added. */
async function makeThreeChanges(page) {
  assert.match(await choose(page, 1), /^You chose the .+\. Pick a change\.$/);
  await activate(tool(page, 'New colour'));
  assert.match(await note(page), /changed colour\. 1 of 7 changes\.$/);
  await takeOneAway(page);
  assert.match(await note(page), /is missing\. 2 of 7 changes\.$/);
  await activate(tool(page, 'Add a thing'));
  assert.match(await note(page), /was added\. 3 of 7 changes\.$/);
  assert.equal((await changes(page)).length, 3);
  assert.equal(await page.locator('.maker__rings .mark--changed').count(), 3, 'each change is ringed');
}

/** Moves to a thing that already has a change, so the message is the long one and "Put it back" works. */
async function chooseChanged(page) {
  await page.locator('.maker__picture').focus();
  for (let i = 0; i < 20 && !(await note(page)).endsWith('or put it back.'); i++) await page.keyboard.press('ArrowRight');
  assert.match(await note(page), /or put it back\.$/);
}

/** Where the maker ringed the changes, in picture units. */
const ringed = (page) => page.locator('.maker__rings .mark--changed').evaluateAll((rings) =>
  rings.map((ring) => ({ x: Number(ring.getAttribute('cx')), y: Number(ring.getAttribute('cy')) })));

/** Taps a place (in picture units) of the friend's first picture. */
async function tapAt(page, { x, y }) {
  const box = await page.locator('.picture__svg').first().boundingBox();
  const scale = box.width / WIDE;
  await page.mouse.click(box.x + x * scale, box.y + y * scale);
}

async function handOver(page) {
  await activate(button(page, /Give it to a friend/));
  await page.locator('.handover').waitFor();
  assert.equal(await page.locator('.maker__rings, .maker__changes, .picture').count(), 0, 'the friend is not shown how it was made');
  await activate(button(page, /show the pictures/));
  await page.locator('.picture').nth(1).waitFor();
}

describe('Spot the Difference: make a puzzle for a friend', () => {
  const env = {};
  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('a puzzle made with the keyboard is solved by the friend, and nothing is saved', TIMEOUT, () => scenario(env, 'spot maker play', {}, async ({ page, site }) => {
    await openMaker(page, site);
    assert.equal(await button(page, /Give it to a friend/).isDisabled(), true, 'a puzzle needs a change');
    assert.equal(await tool(page, 'Take away').isDisabled(), true, 'nothing is chosen yet');
    await makeThreeChanges(page);
    const places = await ringed(page);
    await handOver(page);
    assert.match(await textOf(page.locator('.spot__place')), /Friend’s puzzle$/);
    assert.match(await textOf(page.locator('.spot__found')), /^Found 0 of 3$/);

    for (const [index, place] of places.entries()) {
      await tapAt(page, place);
      await eventually(async () => (await textOf(page.locator('.spot__found'))) === `Found ${index + 1} of 3`, { message: `difference ${index + 1} to be found` });
    }
    assert.equal(await textOf(page.locator('.spot__misses')), 'Misses: 0');
    await activate(button(page, /See my stars/));
    await page.locator('.result').waitFor();
    assert.equal(await textOf(page.locator('.result h1')), 'You found them all!');
    assert.equal(await page.locator('.kind').count(), 3, 'the three kinds of change are listed');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kidsgames:spot-the-difference') ?? '{}'));
    assert.deepEqual(saved.bestStars ?? {}, {}, 'a friend\'s puzzle counts for no stars');

    await activate(button(page, /Make one back/));
    await page.locator('.maker').waitFor();
    assert.deepEqual(await changes(page), [], 'the friend starts their own');
  }));

  it('changes can be taken back, and the keyboard is never dropped', TIMEOUT, () => scenario(env, 'spot maker undo', {}, async ({ page, site }) => {
    await openMaker(page, site);
    await makeThreeChanges(page);

    await activate(page.getByRole('button', { name: /^Take back: .*was added$/ }));
    assert.equal(await note(page), 'Change taken back.');
    assert.equal(await page.locator('.maker__rings .mark--changed').count(), 2);
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('maker__picture')), true, 'the keyboard goes to the picture');

    const first = (await changes(page))[0];
    // Choose the changed thing again and put it back with the button, which then turns off.
    for (let i = 0; i < 20 && !(await tool(page, 'Put it back').isEnabled()); i++) await page.keyboard.press('ArrowRight');
    await activate(tool(page, 'Put it back'));
    assert.equal((await changes(page)).length, 1);
    assert.equal(await tool(page, 'Put it back').isDisabled(), true);
    assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('maker__picture')), true, `after putting "${first}" back`);

    await activate(page.getByRole('button', { name: /^Take back: / }));
    assert.equal(await button(page, /Give it to a friend/).isDisabled(), true);
  }));

  it('each place keeps its own puzzle, and "Change my puzzle" comes back to it', TIMEOUT, () => scenario(env, 'spot maker places', {}, async ({ page, site }) => {
    await openMaker(page, site);
    await choose(page, 1);
    await activate(tool(page, 'Take away'));
    const park = await changes(page);

    await activate(button(page, 'Space'));
    assert.deepEqual(await changes(page), []);
    await activate(button(page, 'Park'));
    assert.deepEqual(await changes(page), park);

    await activate(button(page, /Give it to a friend/));
    await page.locator('.handover').waitFor();
    await activate(button(page, 'Change my puzzle'));
    await page.locator('.maker').waitFor();
    assert.deepEqual(await changes(page), park);
    assert.equal(await button(page, 'Park').getAttribute('aria-pressed'), 'true');

    await activate(button(page, /New picture/));
    assert.deepEqual(await changes(page), []);
  }));

  it('a tap chooses the thing under the finger', TIMEOUT, () => scenario(env, 'spot maker touch', { screen: 'phone' }, async ({ page, site }) => {
    await openMaker(page, site);
    const thing = page.locator('.maker__picture g.obj').first();
    const box = await thing.boundingBox();
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
    await eventually(async () => /^You chose the /.test(await note(page)), { message: 'the thing to be chosen' });
    await page.locator('.maker__rings .mark--chosen').waitFor();
    await tool(page, 'Take away').tap();
    assert.match(await note(page), /is missing\./);
  }));

  for (const screen of ['smallPhone', 'tinyPhone', 'landscapePhone', 'sidewaysSmall']) {
    const options = screen === 'sidewaysSmall' ? { screen: 'landscapePhone', contextOptions: { viewport: { width: 568, height: 320 } } } : { screen };
    it(`${screen}: the maker, the handover and the friend's pictures fit and pass the accessibility checks`, TIMEOUT, () => scenario(env, `spot maker ${screen}`, options, async ({ page, site }) => {
      await openMaker(page, site);
      await makeThreeChanges(page);
      const fits = async (what) => {
        assert.ok(await fitsWidth(page), `${what}: no sideways scrolling`);
        assert.deepEqual(await unreachableControls(page), [], `${what}: every control can be reached`);
        assert.deepEqual(await problemsOnScreen(page), [], what);
      };
      await fits('maker');
      if (screen === 'landscapePhone' || screen === 'sidewaysSmall') {
        // Sideways, the picture and every change button are on the screen together, without scrolling, even under the
        // longest message (a thing that already has a change).
        await chooseChanged(page);
        await page.locator('.maker').evaluate((node) => { for (let n = node; n; n = n.parentElement) n.scrollTop = 0; });
        for (const selector of ['.maker__picture', '.maker__places .chip', '.maker__tools .btn']) {
          const off = (await placesOnScreen(page, selector)).filter((place) => !place.onScreen);
          assert.deepEqual(off, [], `${selector} on screen`);
        }
      }
      await activate(button(page, /Give it to a friend/));
      await page.locator('.handover').waitFor();
      await fits('handover');
      await activate(button(page, /show the pictures/));
      await page.locator('.picture').nth(1).waitFor();
      await fits('friend');
    }));
  }
});
