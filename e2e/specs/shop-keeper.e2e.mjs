// Shop Keeper's change tray with a piece placed in it: the tray is a labelled group (like the cash drawer), each piece keeps its native button
// role so screen readers announce it as a button (not role="listitem"), and the screen passes the accessibility checks on a phone.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { eventually } from '../support/ui.mjs';

const TIMEOUT = { timeout: 120_000 };
const GAME = '/src/games/shop-keeper/index.html';

describe('Shop Keeper change tray', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('keeps button semantics for pieces placed in the tray and passes accessibility checks on a phone', TIMEOUT, () => scenario(env, 'shop-keeper tray a11y', { screen: 'phone' }, async ({ page, site }) => {
    await page.goto(`${site.url}${GAME}`);
    await page.locator('.menu').waitFor();
    await page.getByRole('button', { name: /Open the shop/ }).click();
    await page.locator('.counter').waitFor();

    await page.getByRole('button', { name: '₹1 coin: add to the tray' }).click();
    await eventually(async () => (await page.locator('.tray__pieces .piece').count()) === 1, { message: 'a ₹1 coin to land in the tray' });

    const trayPiece = page.locator('.tray__pieces .piece').first();
    assert.equal(await page.locator('.tray__pieces').getAttribute('role'), 'group');
    assert.equal(await trayPiece.getAttribute('role'), null, 'tray piece keeps its native button role');
    assert.equal(await page.getByRole('button', { name: '₹1 coin: put back in the drawer' }).count(), 1);

    const problems = await problemsOnScreen(page);
    assert.equal(problems.length, 0, `change tray with a piece: accessibility problems:\n${problems.join('\n')}`);
  }));
});
