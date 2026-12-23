// Planet Hop's "Line them up", on small phones and sideways ones, in the flat view and in 3D: every planet's name and picture stays inside its
// tile, and once planets are in their orbits the names stay inside those too.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { launchBrowser } from '../support/browser.mjs';
import { openGame, switchView } from '../support/flow.mjs';
import { GAMES } from '../support/games.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';

const TIMEOUT = { timeout: 120_000 };
const SIZES = [{ width: 320, height: 568 }, { width: 360, height: 640 }, { width: 390, height: 844 }, { width: 568, height: 320 }, { width: 667, height: 375 }];
/** From the Sun outwards, which is the order of the orbits. All but the last are placed, so that one tile is still waiting. */
const ORDER = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus'];
const planetHop = GAMES.find((game) => game.slug === 'planet-hop');

/** The names and pictures on screen that are not clear of their tile's or orbit's sides. */
const spilling = (page) => page.locator('.tile__name, .tile__art, .slot__name').evaluateAll((parts) => parts.filter((part) => {
  if (!part.checkVisibility()) return false;
  const inside = part.getBoundingClientRect();
  const box = part.closest('.tile, .slot').getBoundingClientRect();
  return inside.left < box.left + 1 || inside.right > box.right - 1;
}).map((part) => `${part.className} in "${part.closest('.tile, .slot').textContent}"`));

describe('planet tiles and orbits hold their names', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  for (const viewport of SIZES) {
    for (const view of ['2d', '3d']) {
      const name = `${viewport.width}x${viewport.height}, ${view}`;
      it(name, TIMEOUT, () => scenario(env, `planet tiles ${name}`, { screen: 'phone', contextOptions: { viewport } }, async ({ page, site }) => {
        await openGame(page, site, planetHop);
        await switchView(page, view);
        await planetHop.start(page, { mode: view, touch: true });
        await page.locator('.pool .tile').first().waitFor();
        assert.deepEqual(await spilling(page), []);

        for (const [orbit, planet] of ORDER.entries()) {
          await page.locator(`.pool .tile[data-id="${planet}"]`).click();
          await page.locator('.slot').nth(orbit).click();
        }
        assert.equal(await page.locator('.slot__name').count(), ORDER.length, 'the planets are in their orbits');
        assert.deepEqual(await spilling(page), []);
      }));
    }
  }
});
