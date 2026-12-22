// The games whose play area needs the whole height at once, on a phone turned on its side (667x375 and the smaller 568x320). That every control of
// every game can be reached is checked in phones.e2e.mjs; this looks at what that cannot see: pictures shrunk to thumbnails, bubbles that drift off
// the screen, pads that light up out of sight, carriages hidden under buttons.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { launchBrowser } from '../support/browser.mjs';
import { switchView } from '../support/flow.mjs';
import { placesOnScreen, unreachableControls } from '../support/reach.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { button, eventually, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 120_000 };
const SIZES = [{ width: 667, height: 375 }, { width: 568, height: 320 }];

const open = async (page, site, slug) => {
  await page.goto(`${site.url}/src/games/${slug}/index.html`);
  await page.locator('.menu').waitFor();
};
const choose = (page, value) => page.locator(`input[value="${value}"]`).check({ force: true });

/** Every one of the `count` things matching the selector is wholly on screen, and at least this wide. */
async function assertAllOnScreen(page, selector, count, minWidth) {
  const places = await placesOnScreen(page, selector);
  assert.equal(places.length, count, `${selector}: ${count} of them`);
  for (const [index, place] of places.entries()) {
    assert.ok(place.onScreen, `${selector} ${index + 1} is wholly on screen (${Math.round(place.width)}x${Math.round(place.height)})`);
    assert.ok(place.width >= minWidth, `${selector} ${index + 1} is at least ${minWidth}px wide, not ${Math.round(place.width)}px`);
  }
}

const CHECKS = [
  {
    title: 'the racing answers, typed or tapped, are on screen',
    async run(page, site) {
      for (const [level, selector, count] of [['easy', '.option', 4], ['hard', '.typed, .typing .btn', 2]]) {
        await open(page, site, 'times-table-racing');
        await switchView(page, '2d');
        await choose(page, level);
        await button(page, 'Start race').click();
        await page.locator('.question').waitFor();
        await assertAllOnScreen(page, selector, count, 48);
        assert.deepEqual(await unreachableControls(page), []);
      }
    },
  },
  {
    title: 'Spot the Difference shows two big pictures side by side',
    async run(page, site) {
      await open(page, site, 'spot-the-difference');
      await page.locator('.theme').first().click();
      await assertAllOnScreen(page, '.spot__pictures .picture', 2, 240);
      const [first, second] = await page.locator('.spot__pictures .picture').evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().top));
      assert.equal(first, second, 'side by side');
    },
  },
  {
    title: 'the whole sea of bubbles is on screen beside the letters, and so is "Next word"',
    async run(page, site) {
      await open(page, site, 'word-builder-bubbles');
      await button(page, /Start/).click();
      await page.locator('.slot').first().waitFor();
      await assertAllOnScreen(page, '.wb__sea', 1, 240);
      const clue = await textOf(page.locator('.wb__clue'));
      const word = await page.evaluate(async (wanted) => {
        const { packs } = await (await fetch('./data/words.json')).json();
        return packs.flatMap((pack) => pack.words).find((entry) => entry.clue === wanted).word;
      }, clue);
      // Which word comes up is chance, so the screen is given the longest clue there is and slots for the longest word.
      const letters = await page.evaluate(async () => {
        const { packs } = await (await fetch('./data/words.json')).json();
        const words = packs.flatMap((pack) => pack.words);
        document.querySelector('.wb__clue').textContent = words.map((entry) => entry.clue).sort((a, b) => b.length - a.length)[0];
        const longest = Math.max(...words.map((entry) => entry.word.length));
        const slots = document.querySelector('.wb__slots');
        while (slots.children.length < longest) slots.append(slots.firstElementChild.cloneNode(true));
        return longest;
      });
      await assertAllOnScreen(page, '.wb__sea', 1, 240);
      await assertAllOnScreen(page, '.slot', letters, 28);
      const intoTheSea = await page.evaluate(() => {
        const sea = document.querySelector('.wb__sea').getBoundingClientRect();
        return [...document.querySelectorAll('.slot')].filter((slot) => slot.getBoundingClientRect().right > sea.left + 1).length;
      });
      assert.equal(intoTheSea, 0, 'every slot is beside the sea, not in it');
      for (const letter of word) await page.keyboard.press(letter);
      await page.locator('.wb__next .btn').waitFor();
      await assertAllOnScreen(page, '.wb__next .btn', 1, 48);
    },
  },
  {
    title: 'every Simon Says pad is on screen, four or six, in a game or in Music Maker',
    async run(page, site) {
      for (const [level, mode, pads] of [['easy', 'classic', 4], ['hard', 'classic', 6], ['easy', 'music', 4]]) {
        await open(page, site, 'simon-says');
        await switchView(page, '2d');
        await choose(page, level);
        await choose(page, mode);
        await button(page, /Start/).click();
        await eventually(async () => (await page.locator('.pads .pad').count()) === pads, { message: 'the pads' });
        await assertAllOnScreen(page, '.pads .pad', pads, 90);
      }
    },
  },
  {
    title: 'Sentence Train 3D shows every carriage of a Medium sentence above Whistle and Hint',
    async run(page, site) {
      await open(page, site, 'sentence-train');
      await switchView(page, '3d');
      await choose(page, 'medium');
      await button(page, /All aboard/).click();
      await page.locator('.siding .carriage').first().waitFor();
      // Which sentence comes up is chance, so the siding is given the widest Medium one there is: what fits for it fits for all.
      const count = await page.evaluate(async () => {
        const { sentences } = await (await fetch('./data/sentences.json')).json();
        const widest = sentences.filter((sentence) => sentence.level === 'medium').map((sentence) => sentence.words)
          .sort((a, b) => b.join('').length - a.join('').length)[0];
        const siding = document.querySelector('.siding');
        const model = siding.querySelector('.carriage');
        siding.replaceChildren(...widest.map((word) => {
          const carriage = model.cloneNode(true);
          carriage.querySelector('.carriage__word').textContent = word;
          return carriage;
        }));
        return widest.length;
      });
      await assertAllOnScreen(page, '.siding .carriage', count, 48);
      const covered = await page.evaluate(() => {
        const bar = document.querySelector('.station__actions').getBoundingClientRect();
        return [...document.querySelectorAll('.siding .carriage')].filter((carriage) => carriage.getBoundingClientRect().bottom > bar.top + 4)
          .map((carriage) => carriage.textContent);
      });
      assert.deepEqual(covered, [], 'no carriage is under Whistle and Hint');
      // The picture hint sits over the track picture, where no slot is.
      const hidden = await page.evaluate(() => {
        const hint = document.querySelector('.station__picture').getBoundingClientRect();
        return [...document.querySelectorAll('.train .slot')].filter((slot) => {
          const box = slot.getBoundingClientRect();
          return box.left < hint.right && box.right > hint.left && box.top < hint.bottom && box.bottom > hint.top;
        }).length;
      });
      assert.equal(hidden, 0, 'the picture hint covers no slot of the track');
    },
  },
];

describe('a phone on its side', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  for (const { title, run } of CHECKS) {
    for (const viewport of SIZES) {
      const size = `${viewport.width}x${viewport.height}`;
      it(`${title} (${size})`, TIMEOUT, () => scenario(env, `sideways ${title} ${size}`, { screen: 'landscapePhone', contextOptions: { viewport } }, ({ page, site }) => run(page, site)));
    }
  }
});
