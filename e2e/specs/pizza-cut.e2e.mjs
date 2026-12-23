// Pizza Fractions' cut-it-yourself, through the real screens: the menu offers it and keeps its stars apart, the pizza arrives whole and Serve asks for
// a cut first, a cut that cannot make the order is explained, any cut that can is accepted, a whole round is recorded under its own key, the 3D pizza
// is cut and cut again on the same plate, and the screens pass the accessibility checks on a phone.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { currentView, expectPicture, switchView } from '../support/flow.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { eventually, textOf } from '../support/ui.mjs';
import { CANVAS } from '../support/webgl.mjs';

const TIMEOUT = { timeout: 180_000 };
const GAME = '/src/games/pizza-fractions/index.html';
const SAVE_KEY = 'kidsgames:pizza-fractions';

const save = (bestStars) => JSON.stringify({ version: 1, bestStars, bestScore: 0, badges: [], extra: {} });
/** Puts a save in the browser before any page runs, as if it had been played on this device. Only when there is none yet. */
const saved = (value) => (context) => context.addInitScript(([key, text]) => { if (localStorage.getItem(key) === null) localStorage.setItem(key, text); }, [SAVE_KEY, value]);

async function openMenu(page, site, view) {
  await page.goto(`${site.url}${GAME}`);
  await page.locator('.menu').waitFor();
  if (view) await switchView(page, view);
}

/** From the menu to the first customer, cutting the pizzas oneself. */
async function openShop(page, level = 'easy') {
  await page.locator('#cut-yourself').check();
  await page.locator(`fieldset.segmented input[value="${level}"]`).check({ force: true });
  await page.getByRole('button', { name: /Open the shop/ }).click();
  await page.locator('.ticket').waitFor();
}

/** The order on the ticket, from what a screen reader hears ("3/8 Pepperoni"). */
async function readOrder(page) {
  const labels = await page.locator('.ticket__line').evaluateAll((lines) => lines.map((line) => line.getAttribute('aria-label')));
  return labels.map((label) => {
    const found = /^(\d+)\/(\d+) (\w+)$/.exec(label);
    assert.ok(found, `"${label}" is an order line: a fraction and a topping`);
    return { num: Number(found[1]), den: Number(found[2]), topping: found[3] };
  });
}

/** The numbers of slices the cut buttons offer. */
async function offered(page) {
  const texts = await page.getByRole('group', { name: 'Cut the pizza into' }).getByRole('button').allTextContents();
  return texts.map((text) => Number(/^(\d+) slices$/.exec(text.trim())[1]));
}

const makes = (order, cut) => order.every(({ num, den }) => (num * cut) % den === 0);
const cutInto = (page, count) => page.getByRole('button', { name: `${count} slices`, exact: true }).click();
const status = (page) => textOf(page.locator('.kitchen__status'));
const serve = (page) => page.locator('.kitchen__actions button').click();
const next = (page) => page.getByRole('button', { name: /Next customer|See results/ }).click();

/** Puts each line's topping on the next slices: choose the topping, then press its slices (the flat pizza by keyboard, the 3D one by its buttons). */
async function topPizza(page, order, cut) {
  const chips = page.locator('.slicebar__chip');
  const flat = (await chips.count()) === 0;
  let slice = 0;
  for (const { num, den, topping } of order) {
    await page.getByRole('button', { name: new RegExp(`^${topping}`) }).click();
    for (let i = 0; i < (num * cut) / den; i++, slice++) {
      if (flat) await page.locator('.pizza__slice').nth(slice).press('Space');
      else await chips.nth(slice).click();
    }
  }
}

/** Cuts, tops and serves exactly what was ordered, and waits for the customer to be pleased. */
async function servePerfectly(page, order, cut) {
  await cutInto(page, cut);
  await topPizza(page, order, cut);
  await serve(page);
  await eventually(async () => /^Perfect! \+10 coins\./.test(await status(page)), { message: 'the customer to be pleased' });
}

/**
 * Serves customers properly until one orders something that `wanted` accepts, and returns that order with what `wanted` returned.
 * @template T
 * @param {(order: Awaited<ReturnType<typeof readOrder>>, cuts: number[]) => T|undefined} wanted
 */
async function customerWho(page, wanted) {
  for (let customer = 1; customer <= 8; customer++) {
    const order = await readOrder(page);
    const cuts = await offered(page);
    const found = wanted(order, cuts);
    if (found !== undefined) return { order, cuts, found };
    await servePerfectly(page, order, cuts.find((cut) => makes(order, cut)));
    await next(page);
  }
  throw new Error('none of eight customers ordered what the check needs');
}

describe('Pizza Fractions, cut it yourself', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('is off until it is chosen, changes the words and the stars shown, keeps the level, and stays on through the view switch', TIMEOUT, () => scenario(env, 'cut menu', { screen: 'desktop', prepare: saved(save({ easy: 3, 'cut-medium': 2 })) }, async ({ page, site }) => {
    await openMenu(page, site);
    const box = page.locator('#cut-yourself');
    const best = () => page.locator('.menu__best li').evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')));
    assert.equal(await box.isChecked(), false);
    assert.deepEqual(await best(), ['Easy: 3 of 3 stars', 'Medium: 0 of 3 stars', 'Hard: 0 of 3 stars']);
    await page.locator('fieldset.segmented input[value="hard"]').check({ force: true });
    await box.check();
    assert.match(await textOf(page.locator('.menu__intro')), /arrives whole/);
    assert.deepEqual(await best(), ['Easy: 0 of 3 stars', 'Medium: 2 of 3 stars', 'Hard: 0 of 3 stars']);
    assert.equal(await page.locator('fieldset.segmented input[name^="level-"]:checked').getAttribute('value'), 'hard', 'the level the child chose is kept');
    // The view switch draws the menu again: the choice must come back with it.
    await switchView(page, '2d');
    assert.equal(await box.isChecked(), true);
    assert.match(await textOf(page.locator('.menu__best h2')), /when cutting/);
  }));

  it('brings the pizza whole, asks for a cut before serving, and explains a cut that cannot make the order', TIMEOUT, () => scenario(env, 'cut whole', { screen: 'desktop' }, async ({ page, site }) => {
    await openMenu(page, site, '2d');
    await openShop(page, 'medium');
    assert.equal(await textOf(page.locator('.ticket__cut')), 'You choose how to cut it');
    assert.equal(await page.locator('.pizza__slice').count(), 0, 'not cut yet');
    assert.equal(await page.locator('.pizza__svg').getAttribute('aria-label'), 'A whole pizza, not cut yet');
    await serve(page);
    assert.equal(await status(page), 'Cut the pizza first!');

    const { order, cuts, found: bad } = await customerWho(page, (lines, all) => all.find((cut) => !makes(lines, cut)));
    await cutInto(page, bad);
    assert.equal(await page.locator('.pizza__slice').count(), bad);
    await page.getByRole('button', { name: new RegExp(`^${order[0].topping}`) }).click();
    await page.locator('.pizza__slice').first().press('Space');
    await serve(page);
    assert.match(await status(page), new RegExp(`^${bad} equal slices cannot make ${order[0].num}/${order[0].den}\\b.* goes into\\. You have 2 tries left\\.$`));
    assert.equal(await page.locator('.pizza__slice.is-off').count(), 0, 'it is the cut that is wrong, not a slice');

    // Cutting again gives a bare pizza, and the right one is then served on the second try.
    const good = cuts.find((cut) => makes(order, cut));
    await cutInto(page, good);
    assert.equal(await page.locator('.pizza__slice[aria-label$="no topping"]').count(), good);
    await topPizza(page, order, good);
    await serve(page);
    assert.match(await status(page), /^Perfect! \+5 coins\./);
    assert.equal(await page.getByRole('button', { name: `${good} slices`, exact: true }).isDisabled(), true, 'no more cutting once served');
  }));

  it('accepts any cut that makes the fraction, and says what the slices amount to when it is not the written one', TIMEOUT, () => scenario(env, 'cut equivalent', { screen: 'desktop' }, async ({ page, site }) => {
    await openMenu(page, site, '2d');
    await openShop(page, 'medium');
    const { order, found: cut } = await customerWho(page, (lines, all) => all.find((count) => makes(lines, count) && count !== lines[0].den));
    const [{ num, den }] = order;
    await cutInto(page, cut);
    await topPizza(page, order, cut);
    await serve(page);
    assert.equal(await status(page), `Perfect! +10 coins. ${(num * cut) / den} of ${cut} slices is ${num}/${den}.`);
  }));

  it('records a round under cut-<level>, leaves the plain level alone, and Play again is cutting again', TIMEOUT, () => scenario(env, 'cut round', { screen: 'desktop', prepare: saved(save({ easy: 1 })) }, async ({ page, site }) => {
    await openMenu(page, site, '2d');
    await openShop(page, 'easy');
    for (let customer = 1; customer <= 8; customer++) {
      const order = await readOrder(page);
      await servePerfectly(page, order, (await offered(page)).find((cut) => makes(order, cut)));
      await next(page);
    }
    await page.locator('.result').waitFor();
    assert.match(await textOf(page.locator('.result__mode')), /cut every pizza yourself/);
    assert.match(await textOf(page.locator('.results')), /\(cut into \d+\)/);
    const stored = JSON.parse(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY));
    assert.deepEqual(stored.bestStars, { easy: 1, 'cut-easy': 3 });
    await page.getByRole('button', { name: /Play again/ }).click();
    await page.locator('.ticket').waitFor();
    assert.equal(await textOf(page.locator('.ticket__cut')), 'You choose how to cut it');
    assert.equal(await page.locator('.pizza__slice').count(), 0, 'the new pizza is whole again');
  }));

  it('cuts the 3D pizza, and cuts it again, on the same plate', TIMEOUT, () => scenario(env, 'cut 3d', { screen: 'desktop' }, async ({ page, site }) => {
    await openMenu(page, site);
    assert.equal(await currentView(page), '3d');
    await openShop(page, 'easy');
    await expectPicture(page);
    const canvas = page.locator(CANVAS);
    assert.match(await canvas.getAttribute('aria-label'), /whole pizza, not cut yet/);
    assert.equal(await page.locator('.slicebar__chip').count(), 0);
    const uncut = await canvas.screenshot();
    assert.ok(uncut.equals(await canvas.screenshot()), 'a picture of a still pizza does not change by itself, so a change means something');
    // Cut it over and over: the canvas and its graphics stay the same ones.
    for (let round = 0; round < 6; round++) for (const count of [2, 4, 8]) await cutInto(page, count);
    await eventually(async () => !(await canvas.screenshot()).equals(uncut), { message: 'the picture to show the cuts' });
    assert.equal(await page.locator('.slicebar__chip').count(), 8);
    assert.match(await canvas.getAttribute('aria-label'), /cut into 8 slices/);
    assert.equal(await canvas.count(), 1, 'one canvas, not a new one for each cut');
    await expectPicture(page);

    const order = await readOrder(page);
    const cut = (await offered(page)).find((count) => makes(order, count));
    await cutInto(page, cut);
    assert.equal(await page.locator('.slicebar__chip').count(), cut);
    await topPizza(page, order, cut);
    await serve(page);
    assert.match(await status(page), /^Perfect! \+10 coins\./);
    assert.equal(await page.locator('.pizza3d--flat').count(), 0, 'it stayed 3D');
  }));

  it('shows its answer to Serve, and every control that takes the focus, on a small phone in both views', TIMEOUT, () => scenario(env, 'cut small', { screen: 'phone' }, async ({ page, site }) => {
    await page.setViewportSize({ width: 360, height: 640 });
    /** True when the middle of the message is inside the screen and nothing is drawn over it. */
    const seen = () => page.locator('.kitchen__status').evaluate((line) => {
      const box = line.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return Boolean(hit && line.contains(hit));
    });
    for (const view of ['3d', '2d']) {
      await openMenu(page, site, view);
      await openShop(page, 'medium');
      await serve(page);
      await eventually(seen, { message: `${view}: "Cut the pizza first!" to be on screen` });
      const order = await readOrder(page);
      const bad = (await offered(page)).find((cut) => !makes(order, cut)) ?? (await offered(page))[0];
      await cutInto(page, bad);
      await page.getByRole('button', { name: new RegExp(`^${order[0].topping}`) }).click();
      if (view === '3d') await page.locator('.slicebar__chip').first().click();
      else await page.locator('.pizza__slice').first().press('Space');
      await serve(page);
      await eventually(async () => /tries left|Perfect/.test(await status(page)) && (await seen()), { message: `${view}: the answer to a serve to be on screen` });
      const problems = await problemsOnScreen(page);
      assert.equal(problems.length, 0, `${view}, 360 x 640: accessibility problems:\n${problems.join('\n')}`);
    }
  }));

  it('passes the accessibility checks on a phone: menu, whole and cut pizza in both views, and results', TIMEOUT, () => scenario(env, 'cut a11y', { screen: 'phone' }, async ({ page, site }) => {
    const report = async (where) => {
      const problems = await problemsOnScreen(page);
      assert.equal(problems.length, 0, `${where}: accessibility problems:\n${problems.join('\n')}`);
    };
    for (const view of ['3d', '2d']) {
      await openMenu(page, site, view);
      await page.locator('#cut-yourself').check();
      await report(`${view} menu`);
      await openShop(page, 'medium');
      await report(`${view} whole pizza`);
      const cuts = await offered(page);
      await cutInto(page, cuts.at(-1));
      await page.getByRole('button', { name: /^Olive/ }).or(page.getByRole('button', { name: /^Pepperoni/ })).first().click();
      if (view === '3d') await page.locator('.slicebar__chip').first().click();
      else await page.locator('.pizza__slice').first().press('Space');
      await report(`${view} cut pizza`);
    }
    // The results of a cut round, then back to the menu, which is still cutting.
    await openMenu(page, site, '2d');
    await openShop(page, 'easy');
    for (let customer = 1; customer <= 8; customer++) {
      const order = await readOrder(page);
      await servePerfectly(page, order, (await offered(page)).find((cut) => makes(order, cut)));
      await next(page);
    }
    await page.locator('.result').waitFor();
    await report('results');
    await page.getByRole('button', { name: 'Change level' }).click();
    assert.equal(await page.locator('#cut-yourself').isChecked(), true);
  }));
});
