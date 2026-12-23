// Planet Hop's "Line them up" in 3D: where the planet tiles are narrowest (the smallest phone, and beside the picture on a sideways one), every
// planet's name stays inside its tile.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { launchBrowser } from '../support/browser.mjs';
import { switchView } from '../support/flow.mjs';
import { GAMES } from '../support/games.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';

const TIMEOUT = { timeout: 120_000 };
const SIZES = [{ width: 320, height: 568 }, { width: 568, height: 320 }, { width: 667, height: 375 }];
const planetHop = GAMES.find((game) => game.slug === 'planet-hop');

describe('planet tiles hold their names', () => {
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
    const size = `${viewport.width}x${viewport.height}`;
    it(size, TIMEOUT, () => scenario(env, `planet tiles ${size}`, { screen: 'phone', contextOptions: { viewport } }, async ({ page, site }) => {
      await page.goto(`${site.url}/src/games/planet-hop/index.html`);
      await page.locator(planetHop.menu).first().waitFor();
      await switchView(page, '3d');
      await planetHop.start(page, { mode: '3d', touch: true });
      await page.locator('.scene3d__panel .tile').first().waitFor();
      const spilling = await page.locator('.scene3d__panel .tile').evaluateAll((tiles) => tiles.filter((tile) => {
        const box = tile.getBoundingClientRect();
        return [...tile.querySelectorAll('span')].some((part) => {
          const inside = part.getBoundingClientRect();
          return inside.width > 1 && (inside.left < box.left + 1 || inside.right > box.right - 1);
        });
      }).map((tile) => tile.textContent));
      assert.deepEqual(spilling, []);
    }));
  }
});
