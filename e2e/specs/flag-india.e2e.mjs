// Flag & Capital Quest's India pack, through the real screens: the world hub offers it, its questions are answered from the game's own data file,
// a right answer teaches and a wrong one is corrected, a state answered right twice is learnt and listed, the stars are kept apart from the world
// quiz's, keys answer too, Hard asks both ways round, and the screens pass the accessibility checks on a small phone.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { REPO } from '../support/headers.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { eventually, fitsWidth, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 180_000 };
const GAME = '/src/games/flag-capital-quest/index.html';
const SAVE_KEY = 'kidsgames:flag-capital-quest';
const { states } = JSON.parse(readFileSync(resolve(REPO, 'src/games/flag-capital-quest/data/india.json'), 'utf8'));

const stat = (page, label) => page.locator('.hud__stat', { hasText: label }).locator('.hud__value');
const option = (page, label) => page.getByRole('button', { name: new RegExp(`^${label}\\. Key [1-4]$`) });
const save = (page) => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? 'null'), SAVE_KEY);

/** The right answer to a question as it is written: a capital, or the state the capital is in. */
function answerFor(prompt) {
  const capital = /^What is the capital of (.+)\?$/.exec(prompt);
  if (capital) return states.find((s) => s.name === capital[1]).capital[0];
  const state = /^(.+) is the capital of which state\?$/.exec(prompt);
  assert.ok(state, `not a question of this quiz: "${prompt}"`);
  return states.find((s) => s.capital.includes(state[1])).name;
}

async function openIndia(page, site) {
  await page.goto(`${site.url}${GAME}`);
  await page.getByRole('button', { name: /India: states and capitals/ }).click();
  await page.locator('.hub__title', { hasText: 'India' }).waitFor();
}

async function start(page, level) {
  await page.locator(`fieldset.segmented input[value="${level}"]`).check({ force: true });
  await page.getByRole('button', { name: /Start/ }).click();
  await page.locator('.trip__prompt').waitFor();
}

/**
 * Answers the question on screen, right or wrong, and returns what was asked.
 * @returns {Promise<{ prompt: string, answer: string }>}
 */
async function answer(page, { wrong = false } = {}) {
  const prompt = await textOf(page.locator('.trip__prompt'));
  const right = answerFor(prompt);
  let pick = right;
  if (wrong) pick = (await page.locator('.option__label').allTextContents()).find((label) => label !== right);
  await option(page, pick).click();
  return { prompt, answer: right };
}

/** Presses Next and waits until the following question (or the results) is up. */
async function next(page, number) {
  await page.getByRole('button', { name: /Next question|See my results/ }).click();
  if (number <= 10) await eventually(async () => (await textOf(stat(page, 'Question'))) === `${number}/10`, { message: `question ${number}` });
  else await page.locator('.result').waitFor();
}

/** Plays a whole round; `wrongAt` lists the question numbers answered wrong. */
async function playRound(page, { wrongAt = [] } = {}) {
  const asked = [];
  for (let number = 1; number <= 10; number++) {
    asked.push(await answer(page, { wrong: wrongAt.includes(number) }));
    await next(page, number + 1);
  }
  return asked;
}

describe('Flag & Capital Quest India pack', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('is offered on the world hub and opens its own menu, with nothing learnt yet', TIMEOUT, () => scenario(env, 'india menu', {}, async ({ page, site }) => {
    await openIndia(page, site);
    assert.equal(await textOf(page.locator('.states h2')), 'States learnt: 0 of 28');
    assert.equal(await textOf(page.locator('.states__none')), 'None yet.');
    assert.equal(await page.locator('fieldset.segmented input:checked').getAttribute('value'), 'easy');
    assert.equal(await page.locator('.segmented__suggested').count(), 0, 'a new child is not pointed anywhere');
    assert.deepEqual(await problemsOnScreen(page), []);
    await page.getByRole('button', { name: /World map/ }).click();
    await page.locator('.continent').first().waitFor();
  }));

  it('teaches the right answer, corrects a wrong one, and keeps a round under India, apart from the world quiz', TIMEOUT, () => scenario(env, 'india round', {}, async ({ page, site }) => {
    await openIndia(page, site);
    await start(page, 'easy');

    const first = await answer(page, { wrong: true });
    assert.match(await textOf(page.locator('.trip__wrong')), /^✖? ?The capital of .+ is .+\.$/);
    assert.equal(await page.locator('.option.is-right .option__label').textContent(), first.answer, 'the right answer is marked');
    assert.equal(await page.locator('.trip__after .stamp-card').count(), 0);
    await next(page, 2);

    await answer(page);
    assert.match(await textOf(page.locator('.trip__right')), /Correct!/);
    assert.match(await textOf(page.locator('.trip__explored')), /Answer once more about .+ to learn it\./);
    assert.ok((await textOf(page.locator('.trip__after .stamp-card__fact'))).length > 20, 'a fun fact is shown');
    await next(page, 3);
    for (let number = 3; number <= 10; number++) {
      await answer(page);
      await next(page, number + 1);
    }

    assert.equal(await textOf(page.locator('.result__correct')), '9 of 10 answers right.');
    assert.equal(await page.locator('[aria-label="3 out of 3 stars"]').count(), 1);
    assert.match(await textOf(page.locator('.result__nostamps')), /No new states this time/);
    assert.deepEqual((await save(page)).bestStars, { 'india-easy': 3 });

    // A second round learns states: the ones answered right twice.
    await page.getByRole('button', { name: /Play again/ }).click();
    await page.locator('.trip__prompt').waitFor();
    await playRound(page);
    const learnt = await page.locator('.states__list li').allTextContents();
    assert.ok(learnt.length >= 7, `at least the seven states asked in both rounds are learnt, not ${learnt.length}`);
    assert.equal(await textOf(page.locator('.states h2')), `New states learnt (${learnt.length})`);

    await page.reload();
    await openIndia(page, site);
    assert.equal(await textOf(page.locator('.states h2')), `States learnt: ${learnt.length} of 28`);
    assert.deepEqual((await page.locator('.states__list li').allTextContents()).sort(), [...learnt].sort());
    assert.equal(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).extra.progress, SAVE_KEY), undefined, 'the world quiz is untouched');
    // Three stars on India's Easy make Medium the level to suggest here, and only here.
    assert.equal(await page.locator('fieldset.segmented input:checked').getAttribute('value'), 'medium');
    assert.equal(await textOf(page.locator('.segmented__suggested')), 'Suggested');
    await page.getByRole('button', { name: /World map/ }).click();
    await page.locator('.continent').first().waitFor();
    assert.equal(await page.locator('fieldset.segmented input:checked').getAttribute('value'), 'easy', 'the world quiz has its own stars');
  }));

  it('is played with the keys 1 to 4, and Next takes the focus', TIMEOUT, () => scenario(env, 'india keys', {}, async ({ page, site }) => {
    await openIndia(page, site);
    await start(page, 'medium');
    const right = answerFor(await textOf(page.locator('.trip__prompt')));
    const index = (await page.locator('.option__label').allTextContents()).indexOf(right);
    await page.keyboard.press(String(index + 1));
    assert.match(await textOf(page.locator('.trip__right')), /Correct!/);
    assert.match(await page.evaluate(() => document.activeElement.textContent), /Next question/);
    await page.keyboard.press('Enter');
    await eventually(async () => (await textOf(stat(page, 'Question'))) === '2/10', { message: 'question 2' });
    assert.equal(await textOf(stat(page, 'Right')), '1');
  }));

  it('asks which state a capital is in on Hard, never about a capital two states share', TIMEOUT, () => {
    // A fixed seed for the game's random numbers, so that the round has both kinds of question every time.
    const prepare = (context) => context.addInitScript(() => { crypto.getRandomValues = (array) => { array.fill(7); return array; }; });
    return scenario(env, 'india hard', { prepare }, async ({ page, site }) => {
      await openIndia(page, site);
      await start(page, 'hard');
      const asked = await playRound(page);
      const reverse = asked.filter((q) => q.prompt.endsWith('which state?'));
      assert.ok(reverse.length > 0 && reverse.length < 10, `both kinds of question, not ${reverse.length} of 10 the other way`);
      assert.ok(reverse.every((q) => !q.prompt.startsWith('Chandigarh')));
      assert.equal(await textOf(page.locator('.result__correct')), '10 of 10 answers right.');
      assert.deepEqual((await save(page)).bestStars, { 'india-hard': 3 });
    });
  });

  it('fits a small phone and passes the accessibility checks on its menu, a question and the results', TIMEOUT, () => scenario(env, 'india phone', { screen: 'smallPhone' }, async ({ page, site }) => {
    await openIndia(page, site);
    assert.deepEqual(await problemsOnScreen(page), []);
    assert.ok(await fitsWidth(page));
    await start(page, 'easy');
    assert.deepEqual(await problemsOnScreen(page), []);
    await answer(page);
    assert.deepEqual(await problemsOnScreen(page), []);
    assert.ok(await fitsWidth(page));
    await next(page, 2);
    for (let number = 2; number <= 10; number++) {
      await answer(page, { wrong: number === 2 });
      await next(page, number + 1);
    }
    assert.deepEqual(await problemsOnScreen(page), []);
    assert.ok(await fitsWidth(page));
  }));
});
