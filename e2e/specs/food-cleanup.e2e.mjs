// Food Chain Builder's bonus, "Close the loop", through the real screens: from a solved habitat's results it opens with the plant in
// place; a wrong tap asks the question that leads to the right step; tapped in order the steps close the loop and the clean-up crew is
// introduced; the focus moves on with each tap; and it fits and passes the accessibility checks on the smallest phone.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { byId, validateOrganisms } from '../../src/games/food-chain-builder/logic/organisms.js';
import { validateHabitats } from '../../src/games/food-chain-builder/logic/habitats.js';
import { buildLoop, validateCleanup } from '../../src/games/food-chain-builder/logic/cleanup.js';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { unreachableControls } from '../support/reach.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { activate, button, fitsWidth, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 120_000 };
const GAME = '/src/games/food-chain-builder/index.html';

const read = (name) => JSON.parse(readFileSync(new URL(`../../src/games/food-chain-builder/data/${name}`, import.meta.url), 'utf8'));
const organisms = validateOrganisms(read('organisms.json'));
const { places, habitats } = validateHabitats(read('habitats.json'), organisms);
const HABITAT = habitats.find((h) => h.id === 'grassland-easy');
const LOOP = buildLoop(HABITAT, byId(organisms), validateCleanup(read('cleanup.json'), places));

/** Solves the habitat and opens the bonus from its results, as a child would. */
async function openBonus(page, site) {
  await page.goto(`${site.url}${GAME}`);
  await page.locator(`.place--${HABITAT.place}`).click();
  await page.locator('.board .card').first().waitFor();
  const gotIt = button(page, 'Got it');
  if (await gotIt.isVisible()) await gotIt.click();
  for (const { from, to } of HABITAT.required) {
    await page.locator(`.cardwrap[data-id="${from}"] .card`).click();
    await page.locator(`.cardwrap[data-id="${to}"] .card`).click();
  }
  await button(page, /Check/).click();
  await page.locator('.build__after button').click();
  await button(page, /Bonus: the clean-up crew/).click();
  await page.locator('.cleanup').waitFor();
}

const choice = (page, step) => page.locator(`.cleanup__choice[data-step="${step.id}"]`);
const placed = (page) => page.locator('.loop__step').allTextContents();

describe('Food Chain Builder: the clean-up crew bonus', () => {
  const env = {};
  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('takes the steps in order, asks a question after a wrong one and closes the loop', TIMEOUT, () => scenario(env, 'cleanup', {}, async ({ page, site }) => {
    await openBonus(page, site);
    const [plant, ...rest] = LOOP.steps;
    assert.equal((await placed(page)).length, 1, 'the plant is in place');
    assert.match((await placed(page))[0], new RegExp(plant.text));
    assert.equal(await page.locator('.cleanup__choice').count(), rest.length);
    assert.equal(await textOf(page.locator('.cleanup__left')), `${rest.length} steps to go`);

    await choice(page, rest.at(-1)).click();
    assert.equal(await textOf(page.locator('.cleanup__status')), `Not yet. ${rest[0].question}`);
    assert.ok(await choice(page, rest.at(-1)).evaluate((node) => node.classList.contains('is-wrong')));
    assert.equal((await placed(page)).length, 1, 'a wrong tap places nothing');

    for (const [i, step] of rest.slice(0, -1).entries()) {
      await choice(page, step).click();
      assert.equal(await page.locator('.cleanup__choice').count(), rest.length - i - 1, `${step.id} is no longer offered`);
    }
    await choice(page, rest.at(-1)).click();
    assert.deepEqual((await placed(page)).map((text) => text.replace(/^\S+\s/, '')), LOOP.steps.map((step) => step.text));
    assert.equal(await textOf(page.locator('.cleanup__status')), `${rest.at(-1).text} ${LOOP.closing}`);
    assert.equal(await textOf(page.locator('.cleanup__left')), '↺ And round again.');
    assert.equal(await page.locator('.cleanup__cleaner').count(), 2);
    assert.match(await page.evaluate(() => document.activeElement.textContent), /Choose a habitat$/, 'the way on has the focus');

    await button(page, /Choose a habitat/).click();
    await page.locator('.places').waitFor();
  }));

  it('can be played from the keyboard, with the focus moving on to another step each time', TIMEOUT, () => scenario(env, 'cleanup keyboard', {}, async ({ page, site }) => {
    await openBonus(page, site);
    for (const step of LOOP.steps.slice(1, -1)) {
      await activate(choice(page, step));
      assert.ok(await page.evaluate(() => document.activeElement.classList.contains('cleanup__choice')), `after ${step.id} a step has the focus`);
    }
    await activate(choice(page, LOOP.steps.at(-1)), 'Space');
    assert.equal(await page.locator('.cleanup__choice').count(), 0);
  }));

  it('on the smallest phone it fits, can be reached and passes the accessibility checks', TIMEOUT, () => scenario(env, 'cleanup tiny phone', { screen: 'tinyPhone' }, async ({ page, site }) => {
    await openBonus(page, site);
    await choice(page, LOOP.steps.at(-1)).click();
    assert.ok(await fitsWidth(page), 'no sideways scrolling');
    assert.deepEqual(await unreachableControls(page), []);
    assert.deepEqual(await problemsOnScreen(page), []);
    for (const step of LOOP.steps.slice(1)) await choice(page, step).click();
    assert.ok(await fitsWidth(page), 'no sideways scrolling at the end');
    assert.deepEqual(await problemsOnScreen(page), []);
  }));
});
