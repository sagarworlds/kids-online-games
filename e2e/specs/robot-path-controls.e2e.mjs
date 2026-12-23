// Robot Path's run buttons: Run, Step, Reset and Clear share one row, so on a narrow screen each picture and word must still be inside its
// button, in the flat view and in 3D.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { MIN_TARGET } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { openGame, switchView } from '../support/flow.mjs';
import { GAMES } from '../support/games.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';

const TIMEOUT = { timeout: 120_000 };
const ROBOT = GAMES.find((game) => game.slug === 'robot-path');

/** One line for each run button whose picture or word runs into or past its border, or which is too small to tap. */
const badButtons = (page) => page.locator('.controls .btn').evaluateAll((buttons, smallest) => buttons.flatMap((button) => {
  const box = button.getBoundingClientRect();
  const border = parseFloat(getComputedStyle(button).borderLeftWidth);
  const out = [...button.children].some((part) => {
    const inner = part.getBoundingClientRect();
    return inner.left < box.left + border - 0.5 || inner.right > box.right - border + 0.5;
  });
  const small = box.width < smallest || box.height < smallest;
  return out || small ? [`${button.textContent}: ${Math.round(box.width)}×${Math.round(box.height)}px${out ? ', its words stick out' : ''}`] : [];
}), MIN_TARGET);

describe('Robot Path: the run buttons', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  for (const screen of ['desktop', 'phone', 'smallPhone', 'tinyPhone', 'landscapePhone']) {
    for (const view of ['2d', '3d']) {
      it(`${screen}, ${view}: the words stay inside the buttons`, TIMEOUT, () => scenario(env, `controls ${screen} ${view}`, { screen }, async ({ page, site }) => {
        await openGame(page, site, ROBOT);
        await switchView(page, view);
        await page.locator('.levelbtn[data-level="1"]').click();
        await page.locator('.controls .btn').first().waitFor();
        assert.equal(await page.locator('.controls .btn').count(), 4);
        assert.deepEqual(await badButtons(page), []);
      }));
    }
  }

  // Widths between the named screens, where the row's share of the screen is smallest for its size.
  for (const [width, height] of [[414, 896], [1024, 768]]) {
    for (const view of ['2d', '3d']) {
      it(`${width}×${height}, ${view}: the words stay inside the buttons`, TIMEOUT, () => scenario(env, `controls ${width} ${view}`, { screen: 'desktop', contextOptions: { viewport: { width, height } } }, async ({ page, site }) => {
        await openGame(page, site, ROBOT);
        await switchView(page, view);
        await page.locator('.levelbtn[data-level="1"]').click();
        await page.locator('.controls .btn').first().waitFor();
        assert.deepEqual(await badButtons(page), []);
      }));
    }
  }
});
