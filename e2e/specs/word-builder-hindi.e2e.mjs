// Word Builder Bubbles' Hindi pack, through the real screens: the menu says what its akshars are, a round shows Hindi letters marked as
// Hindi with the English word as the clue, the arrow keys and Enter pop bubbles (a Latin keyboard cannot type Hindi), and the results give
// each word with its meaning. Spelling every level of every pack is checked in word-packs.e2e.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { scriptOf } from '../../src/games/word-builder-bubbles/logic/scripts.js';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { placesOnScreen } from '../support/reach.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { button, eventually, textOf } from '../support/ui.mjs';
import { ringAndPop, spell, startRound, WORD_BUILDER } from '../support/wordBuilder.mjs';

const TIMEOUT = { timeout: 300_000 };
const HINDI = JSON.parse(readFileSync(new URL('../../src/games/word-builder-bubbles/data/words.json', import.meta.url), 'utf8'))
  .packs.find((pack) => pack.id === 'hindi');
const script = scriptOf(HINDI);
const DEVANAGARI = /[ऀ-ॿ]/;

/** Stands in for the browser's speech, which a headless browser cannot do, and records what is said. */
const recordSpeech = (context) => context.addInitScript(() => {
  const spoken = [];
  const synth = { getVoices: () => [], speak: (u) => spoken.push({ lang: u.lang, text: u.text }), cancel() {}, addEventListener() {}, removeEventListener() {} };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  window.__spoken = spoken;
});

/** The word of the round on screen, found by its clue. */
async function wordOnScreen(page) {
  const clue = await textOf(page.locator('.wb__clue'));
  const entry = HINDI.words.find((candidate) => script.clueText(candidate.clue) === clue);
  assert.ok(entry, `the clue "${clue}" belongs to a Hindi word`);
  return entry;
}

const filled = (page) => page.locator('.slot.is-filled').count();

describe('Word Builder Bubbles in Hindi', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('is chosen on the menu, which then says how long its words are in akshars', TIMEOUT, () => scenario(env, 'hindi menu', {}, async ({ page, site }) => {
    await page.goto(`${site.url}${WORD_BUILDER}`);
    const chip = page.locator('.menu__packs .chip', { hasText: HINDI.name });
    const hints = () => page.locator('.menu__level small').allTextContents();
    await chip.waitFor();
    const english = await hints();
    assert.ok(!(await page.locator('.menu__pack-note').isVisible()), 'no Hindi note for an English pack');

    await chip.click();
    assert.equal(await chip.getAttribute('aria-pressed'), 'true');
    assert.ok(await chip.evaluate((node) => node === document.activeElement), 'the keyboard stays on the chip');
    assert.match((await hints())[0], /akshars/);
    assert.match(await textOf(page.locator('.menu__pack-note')), /arrow keys/);
    assert.deepEqual(await problemsOnScreen(page), []);

    await page.locator('.menu__packs .chip').first().click();
    assert.deepEqual(await hints(), english);
  }));

  it('shows Hindi letters marked as Hindi, the English word as the clue, and reads the word in Hindi', TIMEOUT, () => scenario(env, 'hindi round', { prepare: recordSpeech }, async ({ page, site }) => {
    await startRound(page, site, HINDI, 'easy');
    const entry = await wordOnScreen(page);
    const units = script.split(entry.word);
    assert.equal(await page.locator('.slot').count(), units.length, `one slot for each akshar of ${entry.word}`);
    assert.equal(await textOf(page.locator('.slot.is-filled')), units[0], 'the first akshar is given');
    assert.equal(await page.locator('.slot.is-filled [lang="hi"]').count(), 1);
    await button(page, 'Hear the word').click();
    assert.deepEqual(await page.evaluate(() => window.__spoken.at(-1)), { lang: 'hi-IN', text: entry.word });
    assert.deepEqual(await problemsOnScreen(page), []);
    const bubbles = await page.locator('.sr-bubble').allTextContents();
    assert.ok(bubbles.every((text) => DEVANAGARI.test(text)), `every bubble is Hindi: ${bubbles}`);
  }));

  it('is played with the arrow keys and Enter, which never press a button by mistake', TIMEOUT, () => scenario(env, 'hindi keys', {}, async ({ page, site }) => {
    await startRound(page, site, HINDI, 'easy');
    const units = script.split((await wordOnScreen(page)).word);
    await page.locator('.sr-bubble').first().waitFor({ state: 'attached' });

    // A typed Latin letter does nothing, and does not claim there is no such bubble.
    await page.keyboard.press('a');
    assert.equal(await textOf(page.locator('.wb__status')), '');

    // Enter on the focused Hint button uses a hint, though a bubble is ringed that Enter could otherwise pop.
    await page.keyboard.press('ArrowRight');
    const before = await page.locator('.sr-bubble').count();
    await button(page, /Hint/).focus();
    await page.keyboard.press('Enter');
    assert.match(await textOf(button(page, /Hint/)), /Hint \(2\)/);
    assert.equal(await page.locator('.sr-bubble').count(), before, 'and pops nothing, right or wrong');
    assert.equal(await filled(page), 1);

    // The arrows take the keyboard back to the bubbles, and Enter then pops the ringed one.
    await ringAndPop(page, units[1]);
    await eventually(async () => (await filled(page)) === 2, { message: 'the ringed akshar to fill its slot' });
    assert.match(await textOf(button(page, /Hint/)), /Hint \(2\)/, 'the Hint button was not pressed again');

    // After a pop the ring moves on to another bubble, so a keyboard player need not start again from the first.
    await startRound(page, site, HINDI, 'medium');
    await ringAndPop(page, script.split((await wordOnScreen(page)).word)[0]);
    await eventually(async () => (await filled(page)) === 1, { message: 'the first akshar to fill its slot' });
    assert.equal(await page.locator('.sr-bubble[aria-current="true"]').count(), 1, 'another bubble is ringed');
  }));

  it('gives each word with its English meaning on the results', TIMEOUT, () => scenario(env, 'hindi results', {}, async ({ page, site }) => {
    await startRound(page, site, HINDI, 'easy');
    const spelled = [];
    for (let done = 0; done < 10; done++) {
      const entry = await wordOnScreen(page);
      spelled.push(entry);
      await spell(page, HINDI, entry.word);
      // A label cannot mark its language, so the picture is named by the English word.
      assert.equal(await page.locator('.wb__picture').getAttribute('aria-label'), `Picture: ${entry.clue}`);
      assert.deepEqual(await problemsOnScreen(page, { keyboard: false }), [], `${entry.word} spelled`);
      await page.locator('.wb__next button').click();
      if (done < 9) await page.locator('.wb__next button').waitFor({ state: 'detached' });
    }
    await page.locator('.result').waitFor();
    const rows = await page.locator('.word-row__word').evaluateAll((nodes) => nodes.map((node) => ({
      word: node.querySelector('[lang="hi"]')?.textContent, meaning: node.querySelector('.word-row__meaning')?.textContent,
    })));
    assert.deepEqual(rows, spelled.map((entry) => ({ word: entry.word, meaning: entry.clue })));
    assert.deepEqual(await problemsOnScreen(page), []);

    // Which words come up is chance, so every row is given the meaning with the longest word, which cannot wrap: it must stay inside its card.
    const widest = (clue) => Math.max(...clue.split(/[ -]/).map((part) => part.length));
    const longest = HINDI.words.map((entry) => entry.clue).sort((a, b) => widest(b) - widest(a))[0];
    for (const width of [1280, 640, 320]) {
      await page.setViewportSize({ width, height: 800 });
      const spilling = await page.evaluate((meaning) => {
        for (const node of document.querySelectorAll('.word-row__meaning')) node.textContent = meaning;
        return [...document.querySelectorAll('.word-row')].filter((row) => row.scrollWidth > row.clientWidth + 1).length;
      }, longest);
      assert.equal(spilling, 0, `rows with words sticking out at ${width}px`);
    }
  }));

  for (const viewport of [{ width: 360, height: 640 }, { width: 568, height: 320 }]) {
    const size = `${viewport.width}x${viewport.height}`;
    it(`fits a phone, with every slot on screen (${size})`, TIMEOUT, () => scenario(env, `hindi ${size}`, { screen: 'smallPhone', contextOptions: { viewport } }, async ({ page, site }) => {
      await startRound(page, site, HINDI, 'hard');
      // Hard's longest words: every slot and akshar must still be on screen.
      await page.evaluate(() => {
        const slots = document.querySelector('.wb__slots');
        while (slots.children.length < 5) slots.append(slots.firstElementChild.cloneNode(true));
      });
      const places = await placesOnScreen(page, '.slot');
      assert.equal(places.length, 5);
      assert.ok(places.every((place) => place.onScreen && place.width >= 28), JSON.stringify(places));
      assert.deepEqual(await problemsOnScreen(page, { keyboard: false }), []);
    }));
  }
});
