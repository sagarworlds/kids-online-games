// Pizza Fractions' sharing problems, through the real screens: the menu offers them and keeps their stars apart, the slices are dealt one each
// until a cut comes out even, any equal fraction is right, three wrong answers show it, a round is recorded under its own key, more than one
// pizza each fills a second pie, the keyboard can do all of it, and the screens pass the accessibility checks on a phone.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { eventually, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 180_000 };
const GAME = '/src/games/pizza-fractions/index.html';
const SAVE_KEY = 'kidsgames:pizza-fractions';
/** The game's random seed, fixed where a check needs a question of a particular kind: with it, a Hard round has one with more than one each. */
const SEED = 11;

const save = (bestStars) => JSON.stringify({ version: 1, bestStars, bestScore: 0, badges: [], extra: {} });
/** Puts a save in the browser before any page runs, as if it had been played on this device. Only when there is none yet. */
const saved = (value) => (context) => context.addInitScript(([key, text]) => { if (localStorage.getItem(key) === null) localStorage.setItem(key, text); }, [SAVE_KEY, value]);
const seeded = (context) => context.addInitScript((seed) => { crypto.getRandomValues = (array) => array.fill(seed); }, SEED);

async function openMenu(page, site) {
  await page.goto(`${site.url}${GAME}`);
  await page.locator('.menu').waitFor();
}

/** From the menu to the first question. */
async function startSharing(page, level = 'easy') {
  await page.locator('#game-sharing').check({ force: true });
  await page.locator(`fieldset.segmented input[name^="level-"][value="${level}"]`).check({ force: true });
  await page.getByRole('button', { name: /Start sharing/ }).click();
  await page.locator('.share').waitFor();
}

/** The question on screen. */
async function readQuestion(page) {
  const text = await textOf(page.locator('.share__question'));
  const found = /^Share (\d+) pizzas? between (\d+) friends\.$/.exec(text);
  assert.ok(found, `"${text}" is a sharing question`);
  return { pizzas: Number(found[1]), friends: Number(found[2]) };
}

/** The numbers of slices the cut buttons offer. */
async function offered(page) {
  const texts = await page.getByRole('group', { name: 'Cut each pizza into' }).getByRole('button').allTextContents();
  return texts.map((text) => Number(/^(\d+) slices$/.exec(text.trim())[1]));
}

const comesOutEven = ({ pizzas, friends }, cut) => (pizzas * cut) % friends === 0;
const cutInto = (page, count) => page.getByRole('button', { name: `${count} slices`, exact: true }).click();
const status = (page) => textOf(page.locator('.kitchen__status'));
const top = (page) => page.getByLabel('Top number');
const bottom = (page) => page.getByLabel('Bottom number');
const checkButton = (page) => page.getByRole('button', { name: /Check/ });
const nextQuestion = (page) => page.getByRole('button', { name: /Next question|See results/ }).click();

async function answer(page, num, den) {
  await top(page).fill(String(num));
  await bottom(page).fill(String(den));
  await checkButton(page).click();
}

/** Cuts fairly and types the share, so that the question is answered right first time. */
async function solve(page) {
  const question = await readQuestion(page);
  await cutInto(page, (await offered(page)).find((cut) => comesOutEven(question, cut)));
  await answer(page, question.pizzas, question.friends);
  await eventually(async () => /^Yes!.*\+10 coins\.$/.test(await status(page)), { message: 'the share to be accepted' });
}

/**
 * Answers questions properly until one offers what `wanted` looks for (a cut, say), and returns the question with it.
 * @template T
 * @param {(question: { pizzas: number, friends: number }, cuts: number[]) => T|undefined} wanted
 */
async function questionWhere(page, wanted) {
  for (let number = 1; number <= 6; number++) {
    const question = await readQuestion(page);
    const found = wanted(question, await offered(page));
    if (found !== undefined) return { question, found };
    await solve(page);
    await nextQuestion(page);
    await page.locator('.share__question').waitFor();
  }
  throw new Error('none of six questions had what the check needs');
}

/** What each plate holds: its words, the slices drawn on it and how many pies they take. */
const plates = (page) => page.locator('.plate').evaluateAll((items) => items.map((item) => ({
  count: item.querySelector('.plate__count').textContent,
  slices: item.querySelectorAll('path.pizza__cheese').length,
  pies: item.querySelectorAll('.share-pie').length,
})));
const slicesLeft = (page) => page.locator('.share__pizzas path.pizza__cheese').count();

describe('Pizza Fractions, sharing', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('is offered in the menu with its own words, levels and stars, and without the shop\'s controls', TIMEOUT, () => scenario(env, 'share menu', { screen: 'desktop', prepare: saved(save({ easy: 3, 'share-medium': 2 })) }, async ({ page, site }) => {
    await openMenu(page, site);
    const best = () => page.locator('.menu__best li').evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')));
    assert.equal(await page.locator('#game-shop').isChecked(), true);
    assert.deepEqual(await best(), ['Easy: 3 of 3 stars', 'Medium: 0 of 3 stars', 'Hard: 0 of 3 stars']);
    await page.locator('fieldset.segmented input[name^="level-"][value="hard"]').check({ force: true });

    await page.locator('#game-sharing').check({ force: true });
    assert.match(await textOf(page.locator('.menu__intro')), /Friends are round/);
    assert.equal(await textOf(page.locator('.menu__best h2')), 'Your best at sharing');
    assert.deepEqual(await best(), ['Easy: 0 of 3 stars', 'Medium: 2 of 3 stars', 'Hard: 0 of 3 stars']);
    assert.equal(await page.locator('fieldset.segmented input[name^="level-"]:checked').getAttribute('value'), 'hard', 'the level the child chose is kept');
    assert.equal(await page.locator('.menu__cut').isVisible(), false);
    assert.equal(await page.locator('.menu__view').isVisible(), false);
    assert.equal(await page.getByRole('button', { name: /Start sharing/ }).count(), 1);

    await page.locator('#game-shop').check({ force: true });
    assert.equal(await page.locator('.menu__cut').isVisible(), true);
    assert.equal(await page.getByRole('button', { name: /Open the shop/ }).count(), 1);
    assert.deepEqual(await best(), ['Easy: 3 of 3 stars', 'Medium: 0 of 3 stars', 'Hard: 0 of 3 stars']);
  }));

  // Easy has seven questions and a round six of them. Each kind looked for below is true of at least two of the seven, so a round has one.
  it('deals the slices one each and asks for another cut until it comes out even', TIMEOUT, () => scenario(env, 'share deal', { screen: 'desktop' }, async ({ page, site }) => {
    await openMenu(page, site);
    await startSharing(page);
    // A cut that gives everyone something but not the same amount (so there are slices left over).
    const { question, found: uneven } = await questionWhere(page, (q, cuts) => cuts.find((c) => !comesOutEven(q, c) && q.pizzas * c > q.friends));
    const { pizzas, friends } = question;
    assert.equal(await page.locator('.share__pizzas').getAttribute('aria-label'), `${pizzas} ${pizzas === 1 ? 'pizza' : 'pizzas'}, not cut yet`);
    assert.deepEqual(await plates(page), Array(friends).fill({ count: '0 slices', slices: 0, pies: 1 }));

    await cutInto(page, uneven);
    const each = Math.floor((pizzas * uneven) / friends);
    const left = (pizzas * uneven) % friends;
    assert.match(await status(page), new RegExp(`^${left} slices? left over\\.`));
    assert.equal((await plates(page)).every((plate) => plate.slices === each), true);
    assert.equal(await slicesLeft(page), left, 'what cannot be handed round stays with the pizzas');
    assert.equal(await top(page).count(), 0, 'no question about an uneven share');

    const even = (await offered(page)).find((cut) => comesOutEven(question, cut));
    await cutInto(page, even);
    const share = (pizzas * even) / friends;
    assert.equal(await status(page), `Fair! Each friend has ${share} ${share === 1 ? 'slice' : 'slices'}.`);
    assert.equal((await plates(page)).every((plate) => plate.slices === share), true);
    assert.equal(await slicesLeft(page), 0);
    assert.equal(await page.getByRole('button', { name: `${uneven} slices`, exact: true }).isDisabled(), true, 'no more cutting');
    assert.equal(await top(page).evaluate((box) => box === document.activeElement), true, 'the keyboard goes to the answer');

    // A cut into fewer slices than there are friends hands nothing round. It gets a new round of its own: the search above may have used
    // up the questions that have such a cut.
    await openMenu(page, site);
    await startSharing(page);
    const short = await questionWhere(page, (q, cuts) => cuts.find((c) => q.pizzas * c < q.friends));
    await cutInto(page, short.found);
    assert.match(await status(page), new RegExp(`not enough for ${short.question.friends} friends`));
    assert.equal((await plates(page)).every((plate) => plate.slices === 0), true);
  }));

  it('takes any equal fraction, costs a try for a wrong answer but not for empty boxes, and shows the answer after three', TIMEOUT, () => scenario(env, 'share answers', { screen: 'desktop' }, async ({ page, site }) => {
    await openMenu(page, site);
    await startSharing(page, 'medium');
    let question = await readQuestion(page);
    await cutInto(page, (await offered(page)).find((cut) => comesOutEven(question, cut)));
    await checkButton(page).click();
    assert.equal(await status(page), 'Type a number in both boxes. The bottom number cannot be 0.');
    await answer(page, question.friends + 1, question.friends);
    assert.match(await status(page), /^Not quite\. Top: .* You have 2 tries left\.$/);
    // The same amount written with bigger numbers.
    const { pizzas, friends } = question;
    await answer(page, pizzas * 2, friends * 2);
    assert.equal(await status(page), `Yes! ${pizzas} ${pizzas === 1 ? 'pizza' : 'pizzas'} shared by ${friends} friends is ${pizzas}/${friends} each. ${pizzas * 2}/${friends * 2} is the same as ${pizzas}/${friends}. +5 coins.`);
    assert.equal(await top(page).isDisabled(), true);

    await nextQuestion(page);
    await page.locator('.share__question').waitFor();
    question = await readQuestion(page);
    await cutInto(page, (await offered(page)).find((cut) => comesOutEven(question, cut)));
    for (let attempt = 0; attempt < 3; attempt++) await answer(page, question.friends + 1, question.friends);
    assert.match(await status(page), /^Each friend gets \d+\/\d+ of a pizza.*No coins this time\.$/);
    assert.equal(await checkButton(page).isDisabled(), true);
  }));

  it('records a round under share-<level> alone, lists every question, and Play again shares again', TIMEOUT, () => scenario(env, 'share round', { screen: 'desktop', prepare: saved(save({ easy: 1 })) }, async ({ page, site }) => {
    await openMenu(page, site);
    await startSharing(page);
    for (let number = 1; number <= 6; number++) {
      await solve(page);
      await nextQuestion(page);
    }
    await page.locator('.result').waitFor();
    assert.match(await textOf(page.locator('.result__mode')), /Sharing pizzas/);
    const rows = await page.locator('.results tr').evaluateAll((trs) => trs.map((tr) => [...tr.children].map((cell) => cell.textContent.trim())));
    assert.equal(rows.length, 6);
    for (const [who, share] of rows) {
      const found = /^(\d+) pizzas?, (\d+) friends$/.exec(who);
      assert.ok(found, `"${who}" names the question`);
      assert.equal(share, `${found[1]}/${found[2]} each`);
    }
    const stored = JSON.parse(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY));
    assert.deepEqual(stored.bestStars, { easy: 1, 'share-easy': 3 });
    await page.getByRole('button', { name: /Play again/ }).click();
    await page.locator('.share__question').waitFor();
    assert.match(await textOf(page.locator('.hud')), /Question\s*1\/6/i);
  }));

  it('fills a second pie when there is more than one pizza each, and says the whole number', TIMEOUT, () => scenario(env, 'share mixed', { screen: 'desktop', prepare: seeded }, async ({ page, site }) => {
    await openMenu(page, site);
    await startSharing(page, 'hard');
    const { question, found: cut } = await questionWhere(page, (q, cuts) => (q.pizzas > q.friends ? cuts.find((c) => comesOutEven(q, c)) : undefined));
    const { pizzas, friends } = question;
    await cutInto(page, cut);
    const each = (pizzas * cut) / friends;
    assert.deepEqual(await plates(page), Array(friends).fill({ count: `${each} slices`, slices: each, pies: 2 }));
    await answer(page, pizzas, friends);
    assert.match(await status(page), new RegExp(`That is ${Math.floor(pizzas / friends)} and ${pizzas % friends}/${friends} pizzas\\.`));
  }));

  it('can be played with the keyboard alone', TIMEOUT, () => scenario(env, 'share keyboard', { screen: 'desktop' }, async ({ page, site }) => {
    await openMenu(page, site);
    await startSharing(page);
    const { pizzas, friends } = await readQuestion(page);
    const cuts = await offered(page);
    const even = cuts.findIndex((cut) => comesOutEven({ pizzas, friends }, cut));
    for (let tab = 0; tab <= even; tab++) await page.keyboard.press('Tab');
    await page.keyboard.press('Enter');
    await page.keyboard.type(String(pizzas));
    await page.keyboard.press('Tab');
    await page.keyboard.type(String(friends));
    await page.keyboard.press('Enter');
    await eventually(async () => /^Yes!/.test(await status(page)), { message: 'the share to be accepted' });
    // The focus is on the Next button, so Enter goes on; the next screen puts it on the question.
    await page.keyboard.press('Enter');
    await eventually(async () => /2\/6/.test(await textOf(page.locator('.hud'))), { message: 'the second question' });
    assert.equal(await page.locator('.share__question').evaluate((heading) => heading === document.activeElement), true);
  }));

  it('keeps the answer boxes and what it says on a small phone\'s screen', TIMEOUT, () => scenario(env, 'share small', { screen: 'smallPhone' }, async ({ page, site }) => {
    await openMenu(page, site);
    await startSharing(page, 'medium');
    /** True when the middle of the thing is inside the screen and nothing is drawn over it. */
    const seen = (locator) => locator.evaluate((thing) => {
      const box = thing.getBoundingClientRect();
      const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
      return Boolean(hit && thing.contains(hit));
    });
    const question = await readQuestion(page);
    await cutInto(page, (await offered(page)).find((cut) => comesOutEven(question, cut)));
    await eventually(() => seen(checkButton(page)), { message: 'Check to be on screen once the cut is fair' });
    assert.equal(await top(page).evaluate((box) => box === document.activeElement), false, 'no on-screen keyboard until a box is tapped');
    await answer(page, question.friends + 1, question.friends);
    await eventually(async () => (await seen(checkButton(page))) && (await seen(page.locator('.kitchen__status'))),
      { message: 'the hint and Check to be on screen together after a wrong answer' });
  }));

  it('passes the accessibility checks on a phone, from the menu to the results', TIMEOUT, () => scenario(env, 'share a11y', { screen: 'phone' }, async ({ page, site }) => {
    const report = async (where) => {
      const problems = await problemsOnScreen(page);
      assert.equal(problems.length, 0, `${where}: accessibility problems:\n${problems.join('\n')}`);
    };
    await openMenu(page, site);
    await page.locator('#game-sharing').check({ force: true });
    await report('menu');
    await startSharing(page, 'medium');
    await report('question');
    const question = await readQuestion(page);
    const uneven = (await offered(page)).find((cut) => !comesOutEven(question, cut));
    if (uneven) {
      await cutInto(page, uneven);
      await report('uneven cut');
    }
    await cutInto(page, (await offered(page)).find((cut) => comesOutEven(question, cut)));
    await report('fair share');
    await answer(page, question.pizzas, question.friends);
    await report('answered');
    await nextQuestion(page);
    for (let number = 2; number <= 6; number++) {
      await page.locator('.share__question').waitFor();
      await solve(page);
      await nextQuestion(page);
    }
    await page.locator('.result').waitFor();
    await report('results');
    await page.getByRole('button', { name: 'Change level' }).click();
    assert.equal(await page.locator('#game-sharing').isChecked(), true, 'back on the menu, still sharing');
  }));
});
