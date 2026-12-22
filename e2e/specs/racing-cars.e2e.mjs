// Times-Table Racing's car colours, through the real screens: a new child has a red car and sees what the others take, a race that wins enough stars
// unlocks a colour, and the chosen one is remembered and paints the car in both views.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { switchView } from '../support/flow.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { button, eventually, fitsWidth, textOf } from '../support/ui.mjs';
import { CANVAS } from '../support/webgl.mjs';

const TIMEOUT = { timeout: 180_000 };
const GAME = '/src/games/times-table-racing/index.html';
const RED = [230, 57, 70];
const BLUE = [37, 99, 201];

const colourRadio = (page, id) => page.locator(`#car-${id}`);

/** Which colours the menu has chosen and which it will not let the child pick. */
const colours = (page) => page.evaluate(() => {
  const radios = [...document.querySelectorAll('input[name="car"]')];
  return { chosen: radios.find((radio) => radio.checked)?.value, locked: radios.filter((radio) => radio.disabled).map((radio) => radio.value) };
});

async function openMenu(page, site, view = '2d') {
  await page.goto(`${site.url}${GAME}`);
  await page.locator('.menu').waitFor();
  await switchView(page, view);
}

/**
 * Pixels of the game's flat track that are exactly this paint. The picture is copied to a canvas made for reading first, because Chrome warns about
 * reading a drawing canvas back over and over, and a warning fails a check.
 */
const paintedPixels = (page, [r, g, b]) => page.evaluate(([red, green, blue]) => {
  const track = document.querySelector('canvas');
  const copy = Object.assign(document.createElement('canvas'), { width: track.width, height: track.height });
  const context = copy.getContext('2d', { willReadFrequently: true });
  context.drawImage(track, 0, 0);
  const { data } = context.getImageData(0, 0, copy.width, copy.height);
  let count = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i] === red && data[i + 1] === green && data[i + 2] === blue) count += 1;
  return count;
}, [r, g, b]);

/**
 * Pixels of the 3D picture whose hue is between these angles. The lit car is never one exact colour, so it is found by its hue; nothing else in the scene
 * (sky, grass, road, trees, kerbs) is purple.
 */
async function pixelsOfHue(page, from, to) {
  const picture = (await page.locator(CANVAS).screenshot()).toString('base64');
  return page.evaluate(async ([png, low, high]) => {
    const bytes = Uint8Array.from(atob(png), (character) => character.charCodeAt(0));
    const image = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    const copy = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height });
    const context = copy.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const { data } = context.getImageData(0, 0, copy.width, copy.height);
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      const [r, g, b] = data.subarray(i, i + 3);
      const max = Math.max(r, g, b);
      const spread = max - Math.min(r, g, b);
      if (spread < 40) continue; // greys and near-whites: the road, the clouds, the name tags
      const sixth = max === r ? ((g - b) / spread + 6) % 6 : max === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
      if (sixth * 60 >= low && sixth * 60 <= high) count += 1;
    }
    return count;
  }, [picture, from, to]);
}

/** Answers every question of an Easy race correctly, with the number keys. */
async function winRace(page) {
  for (let i = 0; i < 20; i++) {
    await page.waitForFunction(() => { const option = document.querySelector('.option'); return option && !option.disabled; }, null, { timeout: 20_000 });
    const [, a, b] = /^(\d+) × (\d+) = \?$/.exec(await textOf(page.locator('.question')));
    const answers = await page.locator('.option__value').allTextContents();
    await page.keyboard.press(String(answers.indexOf(String(Number(a) * Number(b))) + 1));
  }
}

const seed = (extra, bestStars) => (context) => context.addInitScript(([save]) => {
  if (!localStorage.getItem('kidsgames:times-table-racing')) localStorage.setItem('kidsgames:times-table-racing', save);
}, [JSON.stringify({ version: 1, bestStars, bestScore: 0, badges: [], extra })]);

describe("Times-Table Racing's car colours", () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('starts red, wins blue with a race, keeps the choice and paints the car with it', TIMEOUT, () => scenario(env, 'racing car unlock', {}, async ({ page, site }) => {
    await openMenu(page, site);
    assert.deepEqual(await colours(page), { chosen: 'red', locked: ['blue', 'green', 'purple', 'gold'] });
    assert.match(await textOf(page.locator('label[for="car-blue"]')), /^Blue 🔒 2 stars$/);
    assert.equal(await textOf(page.locator('.menu__cars-note')), 'You have 0 of 9 stars. Win more to unlock colours.');
    assert.deepEqual(await problemsOnScreen(page), []);

    await button(page, 'Start race').click();
    await eventually(async () => (await paintedPixels(page, RED)) > 100, { message: 'the red car on the track' });
    await winRace(page);
    await page.locator('.result').waitFor();
    assert.equal(await textOf(page.locator('.result__unlock')), '🎉 New car colour: Blue! Pick it on the menu.');
    assert.deepEqual(await problemsOnScreen(page), []);

    await button(page, 'Change tables').click();
    await page.locator('.menu').waitFor();
    assert.deepEqual(await colours(page), { chosen: 'red', locked: ['green', 'purple', 'gold'] });
    await colourRadio(page, 'blue').check({ force: true });

    await openMenu(page, site);
    assert.deepEqual(await colours(page), { chosen: 'blue', locked: ['green', 'purple', 'gold'] }, 'remembered after a new visit');
    await button(page, 'Start race').click();
    await eventually(async () => (await paintedPixels(page, BLUE)) > 100, { message: 'the blue car on the track' });
    assert.equal(await paintedPixels(page, RED), 0, 'no red car is left');
  }));

  it('paints the 3D car too, and says which colour it is', TIMEOUT, () => scenario(env, 'racing car 3d', { prepare: seed({ car: 'purple' }, { easy: 3, medium: 3 }) }, async ({ page, site }) => {
    await openMenu(page, site, '3d');
    assert.deepEqual(await colours(page), { chosen: 'purple', locked: ['gold'] });
    await button(page, 'Start race').click();
    await page.locator(CANVAS).waitFor();
    assert.equal(await page.locator(CANVAS).getAttribute('aria-label'), 'Race track seen from behind your car. Your car is purple; the see-through grey car is the ghost.');
    await eventually(async () => (await pixelsOfHue(page, 260, 300)) > 200, { message: 'a purple car in the 3D picture' });
  }));

  it('fits a small phone', TIMEOUT, () => scenario(env, 'racing cars on a small phone', { screen: 'smallPhone' }, async ({ page, site }) => {
    await openMenu(page, site);
    assert.ok(await fitsWidth(page), 'no sideways scrolling');
    assert.deepEqual(await problemsOnScreen(page), []);
  }));
});
