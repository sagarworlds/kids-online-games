// Planet Hop's jump in the flat weigh-in, through the real screens: after a hop the astronaut jumps, as high and as slow as the
// place's gravity says, with marks for Earth's jump and this one; "Jump again" repeats it; with less motion asked for it is held at
// the top; and the screen still fits and passes the accessibility checks on the smallest phone.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { switchView } from '../support/flow.mjs';
import { unreachableControls } from '../support/reach.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { eventually, fitsWidth, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 120_000 };
const GAME = '/src/games/planet-hop/index.html';

async function openWeighIn(page, site) {
  await page.goto(`${site.url}${GAME}`);
  await page.locator('.menu').waitFor();
  await switchView(page, '2d');
  await page.getByRole('button', { name: /Weigh-in/ }).click();
  await page.locator('.preset').first().click();
  await page.locator('.weigh__card').waitFor();
}

const hopTo = (page, place) => page.getByRole('button', { name: new RegExp(`^Hop to ${place}`) }).click();

/** How far above the ground the two marks and the astronaut's feet are, in pixels, and the astronaut's running jump if any. */
const jumpOnScreen = (page) => page.evaluate(() => {
  const ground = document.querySelector('.jumpstage__ground').getBoundingClientRect().top;
  const above = (selector) => ground - document.querySelector(selector).getBoundingClientRect().bottom;
  const [jump] = document.querySelector('.jumper').getAnimations();
  return {
    earth: above('.jumpmark--earth'),
    here: document.querySelector('.jumpmark--here').hidden ? null : above('.jumpmark--here'),
    feet: above('.jumper'),
    jump: jump ? { state: jump.playState, at: jump.currentTime, seconds: jump.effect.getTiming().duration / 1000, times: jump.effect.getTiming().iterations } : null,
  };
});

describe('Planet Hop: the jump in the flat weigh-in', () => {
  const env = {};
  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('jumps high and slow on the Moon, low on Jupiter, and again on request', TIMEOUT, () => scenario(env, 'jump', {}, async ({ page, site }) => {
    await openWeighIn(page, site);
    assert.equal((await jumpOnScreen(page)).jump, null, 'nothing jumps before a hop');

    await hopTo(page, 'Moon');
    assert.equal(await textOf(page.locator('.weigh__jumpnote')), 'On the Moon the same push lifts you 5.9 times as high as on Earth: about 1.8 m.');
    const moon = await jumpOnScreen(page);
    assert.ok(Math.abs(moon.here / moon.earth - 1 / 0.17) < 0.2, `the Moon's mark is ${(moon.here / moon.earth).toFixed(2)} times Earth's`);
    assert.equal(moon.jump.state, 'running');
    assert.equal(moon.jump.seconds.toFixed(1), '4.7');
    assert.equal(moon.jump.times, 1);
    await eventually(async () => (await jumpOnScreen(page)).feet > moon.earth * 3, { message: 'the astronaut to rise well above an Earth jump' });

    await page.waitForTimeout(300);
    await page.getByRole('button', { name: /Jump again/ }).click();
    assert.ok((await jumpOnScreen(page)).jump.at < 300, 'the jump starts over');

    await hopTo(page, 'Jupiter');
    assert.match(await textOf(page.locator('.weigh__jumpnote')), /only 40% as high as on Earth: about 12 cm\.$/);
    const jupiter = await jumpOnScreen(page);
    assert.ok(jupiter.here < jupiter.earth / 2, 'a little hop');
    assert.equal(jupiter.jump.times, 2);

    await hopTo(page, 'Earth');
    assert.equal((await jumpOnScreen(page)).here, null, 'one mark on Earth');
  }));

  it('with less motion asked for, the astronaut is held at the top of the jump', TIMEOUT, () => scenario(env, 'jump still', { contextOptions: { reducedMotion: 'reduce' } }, async ({ page, site }) => {
    await openWeighIn(page, site);
    await hopTo(page, 'Mars');
    const mars = await jumpOnScreen(page);
    assert.equal(mars.jump, null);
    assert.ok(Math.abs(mars.feet - mars.here) <= 3, `feet ${mars.feet} at the mark ${mars.here}`);
  }));

  it('on the smallest phone everything fits, can be reached and passes the accessibility checks', TIMEOUT, () => scenario(env, 'jump tiny phone', { screen: 'tinyPhone' }, async ({ page, site }) => {
    await openWeighIn(page, site);
    await hopTo(page, 'Moon');
    assert.ok(await fitsWidth(page), 'no sideways scrolling');
    assert.deepEqual(await unreachableControls(page), []);
    assert.deepEqual(await problemsOnScreen(page), []);
  }));
});
