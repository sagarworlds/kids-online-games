// Plant Grower's garden of three, through the real screens: it waits for the Medium level; each pot keeps its own sliders and the
// weather falls on all of them; a week of ideal care, changed for the weather the morning shows, ends on three stars that are saved
// for the garden; it works from the keyboard; and it fits and passes the accessibility checks on the smallest phone and sideways.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { validatePlants } from '../../src/games/plant-grower/logic/plants.js';
import { trioPlants } from '../../src/games/plant-grower/logic/trio.js';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { unreachableControls } from '../support/reach.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { activate, button, fitsWidth, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 120_000 };
const GAME = '/src/games/plant-grower/index.html';
const PLANTS = validatePlants(JSON.parse(readFileSync(new URL('../../src/games/plant-grower/data/plants.json', import.meta.url), 'utf8')));
const TRIO = trioPlants(PLANTS, 'medium');
const middle = ([low, high]) => Math.round((low + high) / 2);

async function openMenu(page, site, level = 'Medium') {
  await page.goto(`${site.url}${GAME}`);
  await page.locator('.trio-offer__button').waitFor();
  if (level) await chooseLevel(page, level);
}

/** The level picker is a set of radio buttons, each lying invisibly over its label. */
const chooseLevel = (page, level) => page.getByRole('radio', { name: new RegExp(`^${level}`) }).check();

const pot = (page, plant) => page.locator(`.pot[data-plant="${plant.id}"]`);
const slider = (page, label) => page.getByRole('slider', { name: label });

/** Sets one pot's sliders to the plant's ideal middles, with the water changed for the morning's weather. */
async function care(page, plant, weather) {
  await pot(page, plant).click();
  const water = middle(plant.ideal.water);
  await slider(page, 'Water').fill(String(weather === 'rainy' ? Math.max(0, water - 3) : water));
  await slider(page, 'Sunlight').fill(String(middle(plant.ideal.sun)));
  await slider(page, 'Fertiliser').fill(String(middle(plant.ideal.food)));
}

const weatherOf = (page) => page.locator('.weatherbar').evaluate((node) => node.className.match(/weatherbar--(\w+)/)[1]);

describe('Plant Grower: the garden of three', () => {
  const env = {};
  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('waits for the Medium level, then shows its three plants', TIMEOUT, () => scenario(env, 'trio locked', {}, async ({ page, site }) => {
    await openMenu(page, site, null);
    const offer = page.locator('.trio-offer__button');
    assert.equal(await offer.getAttribute('aria-disabled'), 'true');
    assert.match(await textOf(offer), /Opens at Medium level/);
    await offer.click({ force: true }); // Playwright will not click an aria-disabled button by itself; a child can.
    assert.equal(await page.locator('.pot').count(), 0, 'a locked garden does not open');

    await chooseLevel(page, 'Medium');
    assert.match(await textOf(offer), /Sunflower, Tomato, Cactus/);
    await offer.click();
    await page.locator('.pot').first().waitFor();
    assert.equal(await page.locator('.pot').count(), 3);
  }));

  it('keeps each pot’s own sliders, and a week of good care ends on three stars saved for the garden', TIMEOUT, () => scenario(env, 'trio week', {}, async ({ page, site }) => {
    await openMenu(page, site);
    await page.locator('.trio-offer__button').click();
    const [first, second] = TRIO;
    assert.equal(await pot(page, first).getAttribute('aria-pressed'), 'true');
    await slider(page, 'Water').fill('9');
    await pot(page, second).click();
    assert.equal(await slider(page, 'Water').inputValue(), '5', 'the second pot has its own water');
    assert.match(await textOf(pot(page, first)), /water 9/);
    await pot(page, first).click();
    assert.equal(await slider(page, 'Water').inputValue(), '9', 'the first pot kept what it was given');

    for (let day = 1; day <= 7; day++) {
      assert.match(await textOf(page.locator('.weatherbar')), new RegExp(`Day ${day} of 7`));
      const weather = await weatherOf(page);
      for (const plant of TRIO) await care(page, plant, weather);
      if (weather !== 'sunny') assert.match(await textOf(page.locator('.garden__effect')), /your cactus will get/);
      await button(page, /Next day/).click();
      assert.equal(await page.locator('.summary li').count(), 3, 'a line for each plant');
      assert.ok(await page.locator('.garden__controls').isHidden(), 'the day is done: no more changes until the morning');
      await button(page, day < 7 ? /Next morning/ : /See my garden/).click();
    }

    await page.locator('.result').waitFor();
    assert.equal(await page.locator('.result__stars').getAttribute('aria-label'), '3 out of 3 stars');
    assert.equal(await page.locator('.trio__final').count(), 3);
    const journal = page.locator(`.trio__journal[data-plant="${TRIO[2].id}"]`);
    await journal.locator('summary').click();
    assert.equal(await journal.locator('.entry').count(), 7, 'seven days in the journal');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kidsgames:plant-grower')));
    assert.equal(saved.bestStars['garden-medium'], 3);

    await button(page, /Menu/).click();
    await page.locator('.trio-offer__button').waitFor();
    await chooseLevel(page, 'Medium');
    assert.equal(await page.locator('.trio-offer__button .menu__stars').getAttribute('aria-label'), '3 of 3 stars');
  }));

  it('can be looked after from the keyboard', TIMEOUT, () => scenario(env, 'trio keyboard', {}, async ({ page, site }) => {
    await openMenu(page, site);
    await activate(page.locator('.trio-offer__button'));
    await activate(pot(page, TRIO[2]));
    assert.match(await textOf(page.locator('#trio-prompt')), /cactus/);
    await slider(page, 'Water').focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('ArrowLeft');
    assert.match(await textOf(pot(page, TRIO[2])), /water 3/);
    await activate(button(page, /Next day/), 'Space');
    const focused = await page.evaluate(() => `${document.activeElement.tagName} ${document.activeElement.textContent}`);
    assert.match(focused, /^BUTTON.*Next morning$/, 'the way on has the focus');
  }));

  it('fits, can be reached and passes the accessibility checks on the smallest phone and a phone on its side', TIMEOUT, async () => {
    for (const screen of ['tinyPhone', 'landscapePhone']) {
      await scenario(env, `trio ${screen}`, { screen }, async ({ page, site }) => {
        await openMenu(page, site);
        assert.deepEqual(await problemsOnScreen(page), [], 'menu');
        await page.locator('.trio-offer__button').click();
        // The second morning shows yesterday's bubbles over the sliders.
        for (const [when, next] of [['morning', /Next day/], ['after a day', /Next morning/], ['second morning', null]]) {
          assert.ok(await fitsWidth(page), `no sideways scrolling (${when})`);
          assert.deepEqual(await unreachableControls(page), [], when);
          assert.deepEqual(await problemsOnScreen(page), [], when);
          if (next) await button(page, next).click();
        }
      });
    }
  });
});
