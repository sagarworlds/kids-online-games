// Hindi–English Match with pictures, for a child who cannot read Hindi or Marathi yet: the cards are pictures and English words, the picture
// is drawn big and inside its card on every screen, a face-up picture says its English word, a whole round keeps its own stars, and the menu
// offers only the topics that have enough pictures for the level.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { LEVELS } from '../../src/games/hindi-english-match/logic/levels.js';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { PAIRS, chooseLanguage, expectFaceUpBoardAccessible, faces, openMatchMenu, startWithPeek, waitForGo } from '../support/matchBoard.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { eventually, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 180_000 };
const SAVE_KEY = 'kidsgames:hindi-english-match';
const DEVANAGARI = /[ऀ-ॿ]/;

/** Stands in for the browser's speech, which a headless browser cannot do, and records what is said. */
const recordSpeech = (context) => context.addInitScript(() => {
  const spoken = [];
  const synth = { getVoices: () => [{ lang: 'en-IN', name: 'en' }], speak: (u) => spoken.push({ lang: u.lang, text: u.text }), cancel() {}, addEventListener() {}, removeEventListener() {} };
  Object.defineProperty(window, 'speechSynthesis', { value: synth, configurable: true });
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
  window.__spoken = spoken;
});

/** The picture cards and the English cards of a board in Practice, paired up from the game's own word file. */
function picturePairs(cards) {
  return cards.filter((card) => card.picture !== null).map((picture) => {
    const english = cards.find((card) => card.text !== null && PAIRS.some((pair) => pair.image === picture.picture && pair.en === card.text));
    assert.ok(english, `the English card for ${picture.picture} is on the board`);
    return { picture, english };
  });
}

describe('Hindi–English Match with pictures', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('the cards are pictures and English words, a face-up picture says its word, and a whole round keeps its own stars', TIMEOUT, () => scenario(env, 'match pictures round', { screen: 'desktop', prepare: recordSpeech }, async ({ page, site }) => {
    await openMatchMenu(page, site);
    await chooseLanguage(page, 'Pictures');
    assert.match(await textOf(page.locator('.menu__intro')), /a picture and its English word/);
    assert.equal(await page.getByRole('radio', { name: 'Pictures', exact: true }).isChecked(), true, 'the choice is named "Pictures", without the two pictures beside it');

    await startWithPeek(page);
    const cards = await faces(page);
    const found = picturePairs(cards);
    assert.equal(found.length, 6, 'six pictures on Easy');
    assert.equal(cards.filter((card) => card.text !== null).length, 6, 'and six English words');
    assert.ok(!cards.some((card) => DEVANAGARI.test(card.text ?? '') || DEVANAGARI.test(card.label)), 'nothing in Hindi or Marathi');
    assert.equal(await page.locator('.card3d__image').count(), 0, 'no small picture under a word, which would give the answer away');
    for (const { picture } of found) assert.equal(picture.label, `Picture card: ${picture.picture}`);

    const [{ picture, english }] = found;
    await page.locator('.card3d').nth(picture.index).click();
    const pair = PAIRS.find((p) => p.en === english.text && p.image === picture.picture);
    assert.deepEqual(await page.evaluate(() => window.__spoken), [{ lang: 'en-IN', text: pair.en }], 'tapping a face-up picture says its English word');
    await waitForGo(page);
    assert.match(await textOf(page.locator('.board__status')), /Find a picture and its English word/);

    for (const [done, match] of found.entries()) {
      await page.locator('.card3d').nth(match.picture.index).click();
      await page.locator('.card3d').nth(match.english.index).click();
      await eventually(async () => (await page.locator('.card3d.is-matched').count()) === (done + 1) * 2, { message: `pair ${done + 1} to be matched` });
      if (done === 0) assert.equal(await textOf(page.locator('.board__status')), `✔ ${match.picture.picture} = ${match.english.text}`);
    }

    await page.locator('.result').waitFor({ timeout: 20_000 });
    assert.equal(await page.locator('.result__stars').getAttribute('aria-label'), '3 out of 3 stars');
    assert.equal(await page.locator('.review__item').count(), 6);
    assert.equal(await page.locator('.review__word.indic').count(), 0, 'the review lists pictures and English, with no word of Hindi or Marathi');
    const stored = JSON.parse(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY));
    assert.equal(stored.bestStars['pic-easy'], 3, 'pictures have their own stars');
    assert.equal(stored.bestStars.easy, undefined);
    assert.equal(stored.extra.language, 'pic', 'the choice is remembered');

    await openMatchMenu(page, site);
    assert.equal(await page.getByRole('radio', { name: 'Pictures', exact: true }).isChecked(), true);
    assert.deepEqual(await page.locator('.menu__best li').first().getAttribute('aria-label'), 'Easy: 3 of 3 stars');
  }));

  it('offers only the topics with enough pictures for the level, says why, and goes back to Mixed', TIMEOUT, () => scenario(env, 'match pictures topics', { screen: 'desktop' }, async ({ page, site }) => {
    const disabled = () => page.locator('input[name="topic"]:disabled').evaluateAll((radios) => radios.map((radio) => radio.value));
    const chosen = () => page.locator('input[name="topic"]:checked').getAttribute('value');
    const level = (id) => page.locator(`fieldset.segmented input[value="${id}"]`).check({ force: true });
    await openMatchMenu(page, site);
    await chooseLanguage(page, 'Pictures');
    await level('easy');
    assert.deepEqual(await disabled(), [], 'every topic has six pictures');
    assert.equal(await page.locator('.menu__note').count(), 0);

    await page.getByRole('radio', { name: 'Food', exact: true }).check({ force: true });
    await level('medium');
    assert.deepEqual(await disabled(), ['Food', 'Home']);
    assert.equal(await chosen(), 'Mixed', 'the topic that cannot fill eight pairs gives way to Mixed');
    assert.match(await textOf(page.locator('.menu__note')), /do not have enough pictures/);
    await level('hard');
    assert.deepEqual(await disabled(), ['Body', 'Family', 'Vegetables', 'Food', 'Home']);

    await chooseLanguage(page, 'Hindi');
    assert.deepEqual(await disabled(), [], 'the word lists fill every level');
    assert.equal(await page.locator('.menu__note').count(), 0);

    // A topic with just enough pictures deals a round of nothing else, two different pictures at a time.
    await chooseLanguage(page, 'Pictures');
    await page.getByRole('radio', { name: 'Animals', exact: true }).check({ force: true });
    await startWithPeek(page, 'hard');
    const cards = await faces(page);
    const animals = new Set(PAIRS.filter((pair) => pair.topic === 'Animals').map((pair) => pair.image));
    const pictures = cards.filter((card) => card.picture !== null).map((card) => card.picture);
    assert.equal(pictures.length, LEVELS.hard.pairs);
    assert.equal(new Set(pictures).size, LEVELS.hard.pairs);
    assert.ok(pictures.every((picture) => animals.has(picture)));
  }));

  for (const screen of ['desktop', 'phone', 'tinyPhone']) {
    it(`on a ${screen}, the picture is big and inside its card, and the screens pass the accessibility checks`, TIMEOUT, () => scenario(env, `match pictures ${screen}`, { screen }, async ({ page, site }) => {
      const report = async (where) => {
        const problems = await problemsOnScreen(page);
        assert.equal(problems.length, 0, `${where}: accessibility problems:\n${problems.join('\n')}`);
      };
      await openMatchMenu(page, site);
      await chooseLanguage(page, 'Pictures');
      await report('the menu');
      if (screen === 'desktop') {
        const tops = await page.locator('fieldset.segmented input[value="easy"], fieldset.segmented input[value="hard"]').evaluateAll((inputs) => inputs.map((input) => Math.round(input.getBoundingClientRect().top)));
        assert.equal(tops[0], tops[1], 'the three levels are on one row');
      }
      await startWithPeek(page);
      const found = picturePairs(await faces(page));
      await expectFaceUpBoardAccessible(page, 'the board with every card face up');
      const sizes = await page.locator('.card3d__picture').evaluateAll((pictures) => pictures.map((picture) => {
        const front = picture.closest('.card3d__front');
        const card = front.getBoundingClientRect();
        const rect = picture.getBoundingClientRect();
        // The mark in the corner is drawn by the stylesheet, so its place is worked out from its style.
        const mark = getComputedStyle(front, '::after');
        const markBottom = card.top + parseFloat(getComputedStyle(front).borderTopWidth) + parseFloat(mark.top) + parseFloat(mark.fontSize);
        return {
          share: rect.height / card.height,
          inside: rect.left >= card.left - 0.5 && rect.right <= card.right + 0.5 && rect.top >= card.top - 0.5 && rect.bottom <= card.bottom + 0.5,
          clear: rect.top >= markBottom - 0.5,
        };
      }));
      assert.ok(sizes.every((size) => size.inside), 'every picture is inside its card');
      assert.ok(sizes.every((size) => size.clear), 'and below the mark in the corner, which would cover it');
      assert.ok(sizes.every((size) => size.share >= 0.4), `every picture takes at least four tenths of its card's height (${sizes.map((size) => size.share.toFixed(2)).join(' ')})`);
      await waitForGo(page);
      for (const [done, { picture, english }] of found.entries()) {
        await page.locator('.card3d').nth(picture.index).click();
        await page.locator('.card3d').nth(english.index).click();
        await eventually(async () => (await page.locator('.card3d.is-matched').count()) === (done + 1) * 2, { message: `pair ${done + 1} to be matched` });
      }
      await page.locator('.result').waitFor({ timeout: 20_000 });
      await report('the results');
    }));
  }
});
