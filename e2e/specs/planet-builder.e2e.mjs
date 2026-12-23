// Planet Hop's "Build your own solar system", through the real screens: pick a planet and tap orbits, by pointer and by keyboard; the
// status line says how long the year is there; the planets go round at their orbit's speed (and not at all with less motion asked
// for); and on small and sideways phones the names fit their buttons, the picture can still be seen and the screen is accessible.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { switchView } from '../support/flow.mjs';
import { unreachableControls } from '../support/reach.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { activate, eventually, fitsWidth, textOf, unreachable } from '../support/ui.mjs';

const TIMEOUT = { timeout: 120_000 };
const GAME = '/src/games/planet-hop/index.html';

async function openBuilder(page, site) {
  await page.goto(`${site.url}${GAME}`);
  await page.locator('.menu').waitFor();
  await switchView(page, '2d');
  await page.getByRole('button', { name: 'Build your own solar system' }).click();
  await page.locator('.sandbox').waitFor();
}

const tool = (page, name) => page.locator('.sandbox__tool', { hasText: name });
const orbit = (page, number) => page.getByRole('button', { name: new RegExp(`^Orbit ${number}:`) });
const status = (page) => textOf(page.locator('.sandbox__status'));
const put = async (page, planet, number) => {
  await tool(page, planet).click();
  await orbit(page, number).click();
};

/** The angle of the planet drawn in each orbit (orbit numbers from 0), in radians anticlockwise from the right of the Sun. */
const angles = (page) => page.evaluate(() => Object.fromEntries([...document.querySelectorAll('.system__body')].map((body) => {
  const [, x, y] = /translate\((\S+) (\S+)\)/.exec(body.getAttribute('transform'));
  return [body.dataset.orbit, Math.atan2(-Number(y), Number(x))];
})));
const turned = (from, to) => (to - from + 2 * Math.PI) % (2 * Math.PI);

/** Button labels that stick out past their button. */
const spilling = (page) => page.evaluate(() => [...document.querySelectorAll('.sandbox button')].filter((button) => {
  const outer = button.getBoundingClientRect();
  return [...button.querySelectorAll('span')].some((part) => {
    const box = part.getBoundingClientRect();
    return box.left < outer.left + 1 || box.right > outer.right - 1;
  });
}).map((button) => button.textContent));

describe('Planet Hop: build your own solar system', () => {
  const env = {};
  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('puts the picked planet in the orbit that is tapped and says how long a year is there', TIMEOUT, () => scenario(env, 'builder', {}, async ({ page, site }) => {
    await openBuilder(page, site);
    await orbit(page, 1).click();
    assert.equal(await status(page), 'Pick a planet first, then tap an orbit.');

    await tool(page, 'Jupiter').click();
    assert.equal(await tool(page, 'Jupiter').getAttribute('aria-pressed'), 'true');
    await orbit(page, 1).click();
    assert.match(await status(page), /^Jupiter in orbit 1: a year here lasts 88 days\. This close to the Sun it would be very hot\. .*"hot Jupiters"\.$/);
    assert.equal(await orbit(page, 1).getAttribute('aria-label'), 'Orbit 1: Jupiter');
    // The picked planet stays in hand, so it can go in another orbit too.
    await orbit(page, 8).click();
    assert.match(await status(page), /^Jupiter in orbit 8: a year here lasts 165 years\./);
    assert.deepEqual(await page.locator('.system__body').evaluateAll((all) => all.map((body) => `${body.dataset.orbit}:${body.dataset.planet}`)), ['0:jupiter', '7:jupiter']);

    await put(page, 'Earth', 3);
    assert.match(await status(page), /That is where it really is\. Here water could stay liquid/);
    assert.equal(await tool(page, 'Jupiter').getAttribute('aria-pressed'), 'false');

    await put(page, 'Take away', 1);
    assert.equal(await status(page), 'Orbit 1 is empty now.');
    assert.equal(await orbit(page, 1).getAttribute('aria-label'), 'Orbit 1: empty');
    await orbit(page, 1).click();
    assert.equal(await status(page), 'Orbit 1 is already empty.');
    assert.equal(await page.locator('.system__body').count(), 2);
  }));

  it('fills every orbit for real, clears them all, and goes back to the menu', TIMEOUT, () => scenario(env, 'builder real', {}, async ({ page, site }) => {
    await openBuilder(page, site);
    await page.getByRole('button', { name: /Real solar system/ }).click();
    const names = await page.locator('.sandbox__orbit').evaluateAll((all) => all.map((button) => button.getAttribute('aria-label')));
    assert.deepEqual(names, ['Mercury', 'Venus', 'Earth', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'].map((name, i) => `Orbit ${i + 1}: ${name}`));
    assert.equal(await page.locator('.system__body').count(), 8);

    await page.getByRole('button', { name: /Clear all/ }).click();
    assert.equal(await status(page), 'All the orbits are empty.');
    assert.equal(await page.locator('.system__body').count(), 0);

    await page.getByRole('button', { name: /Menu/ }).click();
    await page.locator('.menu').waitFor();
  }));

  it('can be used from the keyboard, and the focus stays on the orbit that was filled', TIMEOUT, () => scenario(env, 'builder keyboard', {}, async ({ page, site }) => {
    await openBuilder(page, site);
    await activate(tool(page, 'Mars'));
    await activate(orbit(page, 4), 'Space');
    assert.equal(await orbit(page, 4).getAttribute('aria-label'), 'Orbit 4: Mars');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Orbit 4: Mars');
  }));

  it('the planets go round at the speed of their orbit', TIMEOUT, () => scenario(env, 'builder motion', {}, async ({ page, site }) => {
    await openBuilder(page, site);
    // Mars in the first orbit and Mercury in the last: the speed belongs to the orbit, not to the planet.
    await put(page, 'Mars', 1);
    await put(page, 'Mercury', 8);
    const start = await angles(page);
    await eventually(async () => turned(start[0], (await angles(page))[0]) > 1, { message: 'the planet in the first orbit to go round' });
    const now = await angles(page);
    assert.ok(turned(start[7], now[7]) < 0.05, `the planet in the last orbit hardly moved (${turned(start[7], now[7]).toFixed(3)} radians)`);
  }));

  it('with less motion asked for, nothing moves', TIMEOUT, () => scenario(env, 'builder still', { contextOptions: { reducedMotion: 'reduce' } }, async ({ page, site }) => {
    await openBuilder(page, site);
    await put(page, 'Mercury', 1);
    const start = await angles(page);
    await page.waitForTimeout(600);
    assert.deepEqual(await angles(page), start);
  }));

  for (const screen of ['tinyPhone', 'phone']) {
    it(`on a ${screen} the names fit their buttons and the screen passes the accessibility checks`, TIMEOUT, () => scenario(env, `builder ${screen}`, { screen }, async ({ page, site }) => {
      await openBuilder(page, site);
      await page.getByRole('button', { name: /Real solar system/ }).click();
      assert.deepEqual(await spilling(page), []);
      assert.ok(await fitsWidth(page), 'no sideways scrolling');
      assert.deepEqual(await unreachableControls(page), []);
      assert.deepEqual(await problemsOnScreen(page), []);
    }));
  }

  it('on the smallest sideways phone every planet\'s name is inside its button', TIMEOUT, () => scenario(env, 'builder smallest sideways', { screen: 'landscapePhone', contextOptions: { viewport: { width: 568, height: 320 } } }, async ({ page, site }) => {
    await openBuilder(page, site);
    assert.deepEqual(await spilling(page), []);
    assert.ok(await fitsWidth(page), 'no sideways scrolling');
  }));

  it('on a sideways phone the picture stays in view while the buttons are used', TIMEOUT, () => scenario(env, 'builder sideways', { screen: 'landscapePhone' }, async ({ page, site }) => {
    await openBuilder(page, site);
    await page.getByRole('button', { name: /Real solar system/ }).scrollIntoViewIfNeeded();
    const picture = await page.locator('.system').boundingBox();
    assert.ok(picture.y >= 0 && picture.y + picture.height <= page.viewportSize().height, `the picture spans ${picture.y} to ${picture.y + picture.height}`);
    assert.deepEqual(await unreachable(page, '.system'), []);
    assert.deepEqual(await spilling(page), []);
    assert.ok(await fitsWidth(page), 'no sideways scrolling');
    assert.deepEqual(await problemsOnScreen(page), []);
  }));
});
