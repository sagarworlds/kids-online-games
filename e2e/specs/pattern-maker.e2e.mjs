// Pattern Detective's "Make a pattern for a friend", through the real screens: a shape pattern and a number pattern made by
// keyboard, handed over without showing them, and solved from the friend's side, in the flat and the 3D case; nothing is saved; and
// the screens fit and pass the accessibility checks on small phones.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { expectPicture, switchView } from '../support/flow.mjs';
import { unreachableControls } from '../support/reach.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { activate, button, eventually, fitsWidth, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 180_000 };
const GAME = '/src/games/pattern-detective/index.html';

async function openMaker(page, site, { view = null } = {}) {
  await page.goto(`${site.url}${GAME}`);
  await page.locator('.menu').waitFor();
  if (view) await switchView(page, view);
  await activate(button(page, /Make a pattern for a friend/));
  await page.locator('.maker').waitFor();
}

/** Picks a colour and adds shapes to the part, with the keyboard. */
async function addShapes(page, shapes) {
  for (const [color, shape] of shapes) {
    await activate(page.getByRole('button', { name: color, exact: true }));
    await activate(page.getByRole('button', { name: new RegExp(`^Add an? ${color} ${shape}$`) }));
  }
}

/** What each place of the pattern being made says, and whether it can be pressed. */
const places = (page) => page.locator('.maker__row:not([hidden]) .place').evaluateAll((nodes) =>
  nodes.map((node) => ({ name: node.getAttribute('aria-label'), off: node.disabled })));

/** Hands the pattern over and opens the friend's case. */
async function handOver(page) {
  await activate(button(page, /Give it to a friend/));
  await page.locator('.handover').waitFor();
  assert.equal(await page.locator('.place, .item, .maker__row').count(), 0, 'the friend is not shown how it was made');
  await activate(button(page, /show the case/));
  await page.locator('.option').first().waitFor();
}

/** The names of the cells of the case on screen; the gap says "Missing item". */
const cells = (page) => page.locator('.strip .cell').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')));

/** The key (1 to 4) of the answer card that shows `what`. */
async function keyFor(page, what) {
  const names = await page.locator('.option').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('aria-label')));
  const found = names.map((name) => /^(.+)\. Key ([1-4])$/.exec(name)).find((match) => match?.[1] === what);
  assert.ok(found, `one of ${names.join(', ')} shows "${what}"`);
  return found[2];
}

/** Checks what every way of solving ends in: the stamp, the rule, and the way on, with nothing counted or saved. */
async function expectSolved(page, rule) {
  await page.locator('.stamp').first().waitFor({ state: 'visible' });
  assert.equal(await textOf(page.locator('.case__rule')), rule);
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), '✏️Make one back', 'the way on has the keyboard');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kidsgames:pattern-detective') ?? '{}'));
  assert.deepEqual(saved.bestStars ?? {}, {}, 'a friend\'s case counts for no stars');
  assert.equal(await page.locator('.hud__stat').count(), 0, 'and shows no counters');
}

describe('Pattern Detective: make a pattern for a friend', () => {
  const env = {};
  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('a shape pattern made with the keyboard is solved by the friend', TIMEOUT, () => scenario(env, 'maker shapes', {}, async ({ page, site }) => {
    await openMaker(page, site);
    const give = button(page, /Give it to a friend/);
    assert.equal(await give.isDisabled(), true);
    assert.match(await textOf(page.locator('.maker__status')), /at least two shapes/);

    await addShapes(page, [['blue', 'star']]);
    assert.equal(await give.isDisabled(), true, 'one shape is not a part yet');
    await addShapes(page, [['orange', 'circle']]);
    assert.equal(await give.isDisabled(), false);
    assert.deepEqual((await places(page)).map((place) => place.name), [
      'Place 1: blue star', 'Place 2: orange circle', 'Place 3: blue star', 'Place 4: orange circle', 'Place 5: blue star',
      'Place 6: orange circle, hidden from your friend',
    ]);
    assert.deepEqual((await places(page)).map((place) => place.off), [true, true, false, false, false, false], 'one whole part stays in front of the gap');

    await activate(page.getByRole('button', { name: /^Place 4: / }));
    assert.equal((await places(page))[3].name, 'Place 4: orange circle, hidden from your friend');
    await handOver(page);

    assert.equal(await textOf(page.locator('.file__title')), 'A case from your friend');
    assert.deepEqual(await cells(page), ['blue star', 'orange circle', 'blue star', 'Missing item', 'blue star', 'orange circle']);

    const answer = await keyFor(page, 'orange circle');
    await page.keyboard.press(['1', '2', '3', '4'].find((key) => key !== answer));
    assert.match(await textOf(page.locator('.case__hint')), /part that repeats/);
    assert.equal(await page.locator('.cell.is-circled').count(), 2);
    await page.keyboard.press(answer);
    await expectSolved(page, 'The pattern repeats: blue star, then orange circle.');

    // The way back starts a new pattern.
    await activate(button(page, /Make one back/));
    await page.locator('.maker').waitFor();
    assert.match(await textOf(page.locator('.maker__status')), /at least two shapes/);
  }));

  it('a number pattern stays within 0 to 200 while it is made, and the friend solves it', TIMEOUT, () => scenario(env, 'maker numbers', {}, async ({ page, site }) => {
    await openMaker(page, site);
    await activate(button(page, 'Numbers'));
    const shown = async () => (await places(page)).map((place) => Number(/: (\d+)/.exec(place.name)[1]));
    const first = (name) => page.getByRole('button', { name: `${name}, First number`, exact: true });
    const jump = (name) => page.getByRole('button', { name: `${name}, Size of the jump`, exact: true });

    // Taking 3 away four times needs at least 12 to start from.
    await activate(button(page, 'Take away'));
    assert.deepEqual(await shown(), [12, 9, 6, 3, 0]);
    assert.equal(await first('−1').isDisabled(), true);
    await first('+1').focus();
    for (let i = 0; i < 20; i++) await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement?.getAttribute('aria-label')), '+1, First number', 'the keyboard stays on the button');

    // Doubling stops at 12 (12, 24, 48, 96, 192): the button that would pass it goes off and hands the keyboard on.
    await activate(button(page, 'Double'));
    assert.equal(await jump('+1').isVisible(), false, 'doubling asks for no jump');
    assert.deepEqual(await shown(), [12, 24, 48, 96, 192]);
    assert.equal(await first('+1').isDisabled(), true);
    await first('−10').focus();
    await page.keyboard.press('Enter');
    assert.deepEqual(await shown(), [2, 4, 8, 16, 32]);
    await page.keyboard.press('Enter');
    assert.deepEqual(await shown(), [1, 2, 4, 8, 16]);
    assert.equal(await first('−10').isDisabled(), true);
    assert.equal(await page.evaluate(() => document.activeElement?.matches('button:enabled')), true, 'a button that goes off does not drop the keyboard');

    await activate(button(page, 'Take away'));
    await activate(jump('+1'));
    await activate(jump('+1'));
    for (let i = 0; i < 4; i++) await activate(first('+10'));
    assert.deepEqual(await shown(), [60, 55, 50, 45, 40]);
    await handOver(page);

    assert.deepEqual(await cells(page), ['60', '55', '50', '45', 'Missing item']);
    await page.keyboard.press(await keyFor(page, '40'));
    await expectSolved(page, 'Take away 5 each time (−5).');
  }));

  it('"Change my pattern" goes back to the pattern as it was', TIMEOUT, () => scenario(env, 'maker change', {}, async ({ page, site }) => {
    await openMaker(page, site);
    await addShapes(page, [['red', 'square'], ['red', 'square'], ['sky', 'triangle']]);
    // A part is three at most: the shape buttons go off, and the keyboard moves to the way back instead of being dropped.
    assert.equal(await page.getByRole('button', { name: /^Add an? / }).first().isDisabled(), true);
    assert.equal(await page.evaluate(() => document.activeElement?.textContent), '⌫Take the last one back');
    await activate(page.getByRole('button', { name: /^Place 4: / }));
    const before = await places(page);
    await activate(button(page, /Give it to a friend/));
    await page.locator('.handover').waitFor();
    await activate(button(page, 'Change my pattern'));
    await page.locator('.maker').waitFor();
    assert.deepEqual(await places(page), before);
  }));

  it('in 3D the friend\'s case stands on pedestals and is solved by the cards', TIMEOUT, () => scenario(env, 'maker 3d', {}, async ({ page, site }) => {
    await openMaker(page, site, { view: '3d' });
    await addShapes(page, [['green', 'circle'], ['yellow', 'square'], ['purple', 'star']]);
    await handOver(page);
    await expectPicture(page);
    assert.deepEqual(await cells(page), ['green circle', 'yellow square', 'purple star', 'green circle', 'yellow square', 'Missing item']);
    await page.keyboard.press(await keyFor(page, 'purple star'));
    await expectSolved(page, 'The pattern repeats: green circle, then yellow square, then purple star.');
  }));

  for (const screen of ['smallPhone', 'tinyPhone']) {
    it(`${screen}: the maker, the handover and the friend's case fit and pass the accessibility checks`, TIMEOUT, () => scenario(env, `maker ${screen}`, { screen }, async ({ page, site }) => {
      await openMaker(page, site, { view: '2d' });
      await addShapes(page, [['blue', 'star'], ['orange', 'circle']]);
      const fits = async (what) => {
        assert.ok(await fitsWidth(page), `${what}: no sideways scrolling`);
        assert.deepEqual(await unreachableControls(page), [], `${what}: every control can be reached`);
        assert.deepEqual(await problemsOnScreen(page), [], what);
      };
      const tops = () => page.locator('.maker__row:not([hidden]) .place').evaluateAll((nodes) => new Set(nodes.map((node) => Math.round(node.getBoundingClientRect().top))).size);
      assert.equal(await tops(), 1, 'the six places are one row');
      await fits('shapes');

      await activate(button(page, 'Numbers'));
      for (let i = 0; i < 19; i++) await activate(page.getByRole('button', { name: '+10, First number', exact: true }));
      assert.equal(await tops(), 1, 'the five places are one row');
      // The widest numbers: three digits in every place and in the stepper.
      const row = await page.locator('.stepper__row').first().boundingBox();
      const panel = await page.locator('.maker__panel:not([hidden])').boundingBox();
      assert.ok(row.x >= panel.x && row.x + row.width <= panel.x + panel.width, `the stepper stays in its panel (${row.x} + ${row.width} in ${panel.x} + ${panel.width})`);
      await fits('numbers');

      await activate(button(page, /Give it to a friend/));
      await page.locator('.handover').waitFor();
      await fits('handover');
      await activate(button(page, /show the case/));
      await page.locator('.option').first().waitFor();
      await fits('the friend\'s case');
      await page.keyboard.press(await keyFor(page, '200'));
      await eventually(async () => (await page.locator('.stamp').first().isVisible()), { message: 'the case to be solved' });
      await fits('solved');
    }));
  }
});
