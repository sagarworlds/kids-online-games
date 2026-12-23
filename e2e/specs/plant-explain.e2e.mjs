// Plant Grower's "How plants make food", through the real screens: from the menu it walks the five steps, each adding its part to the
// picture and moving only that one; the last adds the whole of it in one line and offers to start again; it works from the keyboard
// without the focus ever dropping; nothing moves with less motion; and it fits and passes the accessibility checks on small phones.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { SUMMARY, STEPS } from '../../src/games/plant-grower/logic/photosynthesis.js';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { unreachableControls } from '../support/reach.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { activate, button, fitsWidth, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 120_000 };
const GAME = '/src/games/plant-grower/index.html';

async function openExplainer(page, site) {
  await page.goto(`${site.url}${GAME}`);
  await button(page, /How plants make food/).click();
  await page.locator('.explain').waitFor();
}

const next = (page) => button(page, /^(Next|Again)$/);
const back = (page) => button(page, /^Back$/);
const shown = (page) => page.locator('.ps-part.is-shown').evaluateAll((parts) => parts.map((part) => part.classList[1].replace('ps-part--', '')));
/** The parts of the picture that are moving right now. */
const moving = (page) => page.locator('.ps-part').evaluateAll((parts) => parts
  .filter((part) => [...part.querySelectorAll('.ps-move, .ps-ray')].some((node) => node.getAnimations().length > 0))
  .map((part) => part.classList[1].replace('ps-part--', '')));
const focused = (page) => page.evaluate(() => `${document.activeElement.tagName} ${document.activeElement.textContent}`);

describe('Plant Grower: how plants make food', () => {
  const env = {};
  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('adds one part at each step, moving that one, and sums it up at the end', TIMEOUT, () => scenario(env, 'explain steps', {}, async ({ page, site }) => {
    await openExplainer(page, site);
    assert.equal(await back(page).getAttribute('aria-disabled'), 'true', 'nowhere to go back to yet');
    await back(page).click({ force: true });
    for (const [i, step] of STEPS.entries()) {
      assert.equal(await textOf(page.locator('.explain__count')), `Step ${i + 1} of ${STEPS.length}`);
      assert.ok((await textOf(page.locator('.explain__text'))).endsWith(step.text), step.id);
      assert.deepEqual(await shown(page), STEPS.slice(0, i + 1).map((s) => s.id), 'the picture keeps what came before');
      assert.deepEqual(await moving(page), [step.id], 'only the new part moves');
      assert.equal(await page.locator('.explain__summary').isVisible(), i === STEPS.length - 1);
      if (i < STEPS.length - 1) await next(page).click();
    }
    assert.ok((await textOf(page.locator('.explain__summary'))).includes(SUMMARY));
    assert.equal(await textOf(next(page)), '↺Again');
    await next(page).click();
    assert.equal(await textOf(page.locator('.explain__count')), `Step 1 of ${STEPS.length}`);

    await button(page, /^Menu$/).click();
    await page.locator('.seeds').waitFor();
  }));

  it('is walked from the keyboard without the focus ever dropping', TIMEOUT, () => scenario(env, 'explain keyboard', {}, async ({ page, site }) => {
    await openExplainer(page, site);
    for (let i = 1; i < STEPS.length; i++) {
      await activate(next(page));
      assert.match(await focused(page), /^BUTTON.*(Next|Again)$/, `after step ${i}`);
    }
    for (let i = STEPS.length - 1; i > 0; i--) await activate(back(page), 'Space');
    assert.equal(await textOf(page.locator('.explain__count')), `Step 1 of ${STEPS.length}`);
    assert.match(await focused(page), /^BUTTON.*Back$/, 'Back keeps the focus on the first step');
  }));

  it('holds still with less motion asked for, with every part still named', TIMEOUT, () => scenario(env, 'explain still', { contextOptions: { reducedMotion: 'reduce' } }, async ({ page, site }) => {
    await openExplainer(page, site);
    for (let i = 1; i < STEPS.length; i++) await next(page).click();
    assert.deepEqual(await moving(page), []);
    for (const words of ['water', 'carbon dioxide', 'sunlight', 'sugar', 'oxygen']) {
      assert.equal(await page.locator('.ps-part.is-shown .ps-label', { hasText: words }).count(), 1, words);
    }
  }));

  it('fits, can be reached and passes the accessibility checks on the smallest phone and a phone on its side', TIMEOUT, async () => {
    for (const screen of ['tinyPhone', 'landscapePhone']) {
      await scenario(env, `explain ${screen}`, { screen }, async ({ page, site }) => {
        await openExplainer(page, site);
        for (const when of ['first step', 'last step']) {
          assert.ok(await fitsWidth(page), `no sideways scrolling (${when})`);
          assert.deepEqual(await unreachableControls(page), [], when);
          assert.deepEqual(await problemsOnScreen(page), [], when);
          // The way on is on screen without scrolling.
          const box = await next(page).boundingBox();
          assert.ok(box.y >= 0 && box.y + box.height <= page.viewportSize().height, `${when}: the next button is in view`);
          if (when === 'first step') for (let i = 1; i < STEPS.length; i++) await next(page).click();
        }
      });
    }
  });
});
