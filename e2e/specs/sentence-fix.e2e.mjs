// Sentence Train's "Fix the sentence" mode, through the real screens: the menu offers it beside building, a sentence arrives in order with
// its capitals and end mark wrong, tapping a word changes its first letter and the mark is chosen (tapped, dragged or pressed with Enter), a
// wrong whistle puts a cross on what is wrong and the third shows the answer, a hint locks one thing, the stars are kept apart from
// building's, Hard has one capital that has to go, and the screens pass the accessibility checks.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { switchView } from '../support/flow.mjs';
import { REPO } from '../support/headers.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { eventually, fitsWidth, textOf, unreachable } from '../support/ui.mjs';

const TIMEOUT = { timeout: 180_000 };
const GAME = '/src/games/sentence-train/index.html';
const SAVE_KEY = 'kidsgames:sentence-train';
const { sentences } = JSON.parse(readFileSync(resolve(REPO, 'src/games/sentence-train/data/sentences.json'), 'utf8'));

const bare = (entry) => [...entry.words.slice(0, -1), entry.words.at(-1).slice(0, -1)];
const BY_WORDS = new Map(sentences.map((s) => [bare(s).join(' ').toLowerCase(), s]));

const save = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), SAVE_KEY);
const wordsOnTrain = (page) => page.locator('.train .slot .carriage:not(.carriage--mark) .carriage__word').allTextContents();
const wordButton = (page, number) => page.locator(`.train .slot .carriage[data-id="word-${number - 1}"]`);
const sidingMark = (page, name) => page.getByRole('button', { name: `${name}, put it at the end` });
const MARK_NAMES = { '.': 'full stop', '?': 'question mark', '!': 'exclamation mark' };
const status = (page) => textOf(page.locator('.station__status'));

/** The sentence on screen, found from its words as they stand (their case may be wrong). */
async function sentenceOnScreen(page) {
  const words = await wordsOnTrain(page);
  const entry = BY_WORDS.get(words.join(' ').toLowerCase());
  assert.ok(entry, `no sentence has the words "${words.join(' ')}"`);
  return { entry, words, answer: bare(entry), mark: entry.words.at(-1).slice(-1) };
}

/** Puts the first letters right, chooses the right mark and blows the whistle. Returns the sentence. */
async function fixIt(page) {
  const { entry, words, answer, mark } = await sentenceOnScreen(page);
  for (const [i, word] of words.entries()) if (word !== answer[i]) await wordButton(page, i + 1).click();
  await sidingMark(page, MARK_NAMES[mark]).click();
  await page.getByRole('button', { name: /Whistle/ }).click();
  return entry;
}

/** The wrong mark for the sentence. */
const otherMark = (mark) => (mark === '.' ? '?' : '.');

async function openFix(page, site, { level = 'easy', view = null } = {}) {
  await page.goto(`${site.url}${GAME}`);
  await page.locator('.menu').waitFor();
  if (view) await switchView(page, view);
  await page.locator('#mode-fix').check({ force: true });
  await page.locator(`fieldset.segmented input[value="${level}"]`).check({ force: true });
  await page.getByRole('button', { name: /All aboard/ }).click();
  await page.locator('.train .slot .carriage').first().waitFor();
}

/** Goes on to the next sentence (or the results) once the train has gone. */
async function next(page) {
  const number = Number((await textOf(page.locator('.hud__stat', { hasText: 'Sentence' }).locator('.hud__value'))).split('/')[0]);
  await page.getByRole('button', { name: /Next sentence|See results/ }).click();
  if (number < 8) await eventually(async () => (await textOf(page.locator('.hud__stat', { hasText: 'Sentence' }).locator('.hud__value'))) === `${number + 1}/8`, { message: `sentence ${number + 1}` });
  else await page.locator('.result').waitFor();
}

describe('Sentence Train fix the sentence', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('is offered beside building, with its own words on the menu and its own stars', TIMEOUT, () => scenario(env, 'fix menu', {}, async ({ page, site }) => {
    await page.goto(`${site.url}${GAME}`);
    await page.locator('.menu').waitFor();
    assert.equal(await page.locator('#mode-build').isChecked(), true);
    assert.match(await textOf(page.locator('.menu__intro')), /mixed up/);
    await page.locator('#mode-fix').check({ force: true });
    assert.match(await textOf(page.locator('.menu__intro')), /end mark are wrong/);
    assert.match(await textOf(page.locator('.menu__best h2')), /fixing/);
    assert.match(await textOf(page.locator('label[for$="-hard"] small')), /should not be there/);
    assert.deepEqual(await problemsOnScreen(page), []);
  }));

  it('plays a whole round: capitals and marks are put right, the results say "fixed", and the stars are saved under fix-', TIMEOUT, () => scenario(env, 'fix round', {}, async ({ page, site }) => {
    await openFix(page, site);
    const first = await sentenceOnScreen(page);
    assert.ok(first.words.every((w) => w[0] === w[0].toLowerCase()), `Easy starts with small letters only: ${first.words}`);
    assert.equal(await page.getByRole('button', { name: /Whistle/ }).isDisabled(), true, 'no whistle before the end mark is chosen');
    assert.equal(await page.locator('.train .slot').count(), first.words.length + 1, 'one more place, for the end mark');
    assert.deepEqual(await problemsOnScreen(page), []);
    const seen = new Set();
    for (let number = 1; number <= 8; number++) {
      const entry = await fixIt(page);
      seen.add(entry.id);
      assert.equal(await status(page), entry.words.join(' '));
      await next(page);
    }
    assert.equal(seen.size, 8, 'eight different sentences');
    assert.equal(await textOf(page.locator('.result__built')), 'You fixed 8 sentences. 8 on the first whistle.');
    assert.deepEqual(await page.locator('.mistakes li').allTextContents(), ['Capital letters0', 'End mark0']);
    assert.equal(await page.locator('[aria-label="3 out of 3 stars"]').count(), 1);
    assert.deepEqual((await save(page)).bestStars, { 'fix-easy': 3 }, 'building keeps its own stars');
    assert.deepEqual(await problemsOnScreen(page), []);

    // Change level goes back to this mode, and it now suggests Medium.
    await page.getByRole('button', { name: /Change level/ }).click();
    await page.locator('.menu').waitFor();
    assert.equal(await page.locator('#mode-fix').isChecked(), true);
    assert.equal(await page.locator('fieldset.segmented input[value="medium"]').isChecked(), true);
    await page.locator('#mode-build').check({ force: true });
    assert.equal(await page.locator('.segmented__suggested').count(), 0, 'building has no stars yet, so nothing is suggested there');
  }));

  it('crosses what is wrong, counts the tries, and shows the answer after the third wrong whistle', TIMEOUT, () => scenario(env, 'fix wrong', {}, async ({ page, site }) => {
    await openFix(page, site, { view: '2d' });
    const { entry, words, answer, mark } = await sentenceOnScreen(page);
    await sidingMark(page, MARK_NAMES[otherMark(mark)]).click();
    const whistle = page.getByRole('button', { name: /Whistle/ });
    await whistle.click();
    const wrongWords = words.map((w, i) => i).filter((i) => words[i] !== answer[i]);
    assert.equal(await page.locator('.train .carriage.is-wrong').count(), wrongWords.length + 1, 'every wrong word and the mark have a cross');
    assert.match(await status(page), /^Not yet\. .*capital letter.*end mark.* 2 tries left\.$/);
    assert.match(await page.locator('.train .carriage--mark').getAttribute('aria-label'), /This one is not right yet/);
    assert.deepEqual(await problemsOnScreen(page), []);

    // Touching a word takes the crosses away; whistling wrong again counts down.
    await wordButton(page, 1).click();
    assert.equal(await page.locator('.train .carriage.is-wrong').count(), 0);
    await whistle.click();
    assert.match(await status(page), /1 try left\.$/);
    await whistle.click();
    assert.equal(await status(page), `Here is the sentence: ${entry.words.join(' ')}`);
    assert.deepEqual(await wordsOnTrain(page), answer);
    assert.equal(await page.locator('.train .carriage--mark .carriage__word').textContent(), mark);
    await next(page);
  }));

  it('lets a hint lock one thing at a time, and counts the hint', TIMEOUT, () => scenario(env, 'fix hint', {}, async ({ page, site }) => {
    await openFix(page, site, { view: '2d' });
    const hints = page.getByRole('button', { name: /Hint/ });
    await hints.click();
    assert.match(await status(page), /^Hint: ".+" starts with a capital letter\. It is locked\.$/);
    assert.equal(await wordButton(page, 1).isDisabled(), true);
    assert.equal((await wordsOnTrain(page))[0][0], (await wordsOnTrain(page))[0][0].toUpperCase());
    assert.match(await hints.textContent(), /Hint \(1\)/);
  }));

  it('is fixed with the keyboard alone, and a mark can be dragged to the end', TIMEOUT, () => scenario(env, 'fix keys and drag', {}, async ({ page, site }) => {
    await openFix(page, site, { view: '2d' });
    const { words, answer, mark } = await sentenceOnScreen(page);
    for (const [i, word] of words.entries()) {
      if (word === answer[i]) continue;
      await wordButton(page, i + 1).focus();
      await page.keyboard.press('Enter');
      assert.equal(await page.evaluate(() => document.activeElement.textContent), answer[i], 'the focus stays on the word that changed');
    }
    // Drag the mark to the last place with the mouse.
    const from = await sidingMark(page, MARK_NAMES[mark]).boundingBox();
    const to = await page.locator('.train .slot').last().boundingBox();
    await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
    await page.mouse.down();
    await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
    await page.mouse.up();
    await eventually(async () => (await page.locator('.train .carriage--mark').count()) === 1, { message: 'the mark in the last place' });
    // Tapping the placed mark takes it off again, and Enter on the siding puts it back.
    await page.locator('.train .carriage--mark').click();
    assert.equal(await page.locator('.train .carriage--mark').count(), 0);
    assert.equal(await page.getByRole('button', { name: /Whistle/ }).isDisabled(), true);
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('.train .carriage--mark .carriage__word').textContent(), mark);
    await page.getByRole('button', { name: /Whistle/ }).press('Enter');
    assert.equal(await status(page), `${answer.join(' ')}${mark}`);
  }));

  it('can be played on a phone held sideways, where nothing lies over the siding (building too)', TIMEOUT, () => scenario(env, 'fix sideways', { screen: 'landscapePhone' }, async ({ page, site }) => {
    await openFix(page, site, { level: 'hard' });
    assert.deepEqual(await unreachable(page, '.siding .carriage'), [], 'all three end marks can be reached without scrolling');
    const entry = await fixIt(page);
    assert.equal(await status(page), entry.words.join(' '));
    assert.deepEqual(await problemsOnScreen(page), []);

    await page.goto(`${site.url}${GAME}`);
    await page.locator('.menu').waitFor();
    await page.getByRole('button', { name: /All aboard/ }).click();
    await page.locator('.siding .carriage').first().waitFor();
    assert.deepEqual(await unreachable(page, '.siding .carriage:first-child'), [], 'the first word to place can be reached');
    await page.locator('.siding .carriage').first().click();
    assert.equal(await page.locator('.train .slot .carriage').count(), 1);
  }));

  it('on Hard has one capital that has to go, and fits a small phone', TIMEOUT, () => scenario(env, 'fix hard phone', { screen: 'smallPhone' }, async ({ page, site }) => {
    await openFix(page, site, { level: 'hard' });
    const { words, answer } = await sentenceOnScreen(page);
    const stray = words.filter((w, i) => w !== answer[i] && answer[i][0] === answer[i][0].toLowerCase());
    assert.equal(stray.length, 1, `one capital too many: ${words}`);
    assert.ok(await fitsWidth(page));
    assert.deepEqual(await unreachable(page, '.siding .carriage'), [], 'all three end marks can be reached without scrolling');
    assert.deepEqual(await problemsOnScreen(page), []);
    // A wrong whistle: what to look at is brought on screen.
    await sidingMark(page, MARK_NAMES[otherMark((await sentenceOnScreen(page)).mark)]).click();
    await page.getByRole('button', { name: /Whistle/ }).click();
    assert.match(await status(page), /^Not yet\./);
    assert.deepEqual(await unreachable(page, '.station__status'), [], 'the help is on screen without scrolling');
    // Changing something takes the message away and brings the end marks back.
    await page.locator('.train .carriage--mark').click();
    assert.deepEqual(await unreachable(page, '.siding .carriage'), [], 'the end marks are back in reach');
    const entry = await fixIt(page);
    assert.equal(await status(page), entry.words.join(' '));
    assert.ok(await fitsWidth(page));
  }));
});
