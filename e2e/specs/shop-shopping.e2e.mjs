// Shop Keeper's shopper, through the real screens: the menu offers it and keeps its stars apart, the list and shelf show what to buy and what
// each tag costs, a basket that costs too much is refused with the difference (and swapped for the cheapest after three), the child says what
// is left (and is helped), a round is recorded under its own key, and the screens pass the accessibility checks on a phone.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { eventually, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 180_000 };
const GAME = '/src/games/shop-keeper/index.html';
const SAVE_KEY = 'kidsgames:shop-keeper';

const save = (bestStars) => JSON.stringify({ version: 1, bestStars, bestScore: 0, badges: [], extra: {} });
/** Puts a save in the browser before any page runs, as if it had been played on this device. Only when there is none yet. */
const saved = (value) => (context) => context.addInitScript(([key, text]) => { if (localStorage.getItem(key) === null) localStorage.setItem(key, text); }, [SAVE_KEY, value]);

async function openMenu(page, site) {
  await page.goto(`${site.url}${GAME}`);
  await page.locator('.menu').waitFor();
}

/** From the menu to the first trip as the shopper, on a level. */
async function goShopping(page, level) {
  await page.locator('#role-shopper').check({ force: true });
  await page.locator(`fieldset.segmented input[value="${level}"]`).check({ force: true });
  await page.getByRole('button', { name: /Go shopping/ }).click();
  await page.locator('.shelf').waitFor();
}

const rupees = (text) => Number(/₹(\d+)/.exec(text)[1]);
const budgetOf = async (page) => rupees(await textOf(page.locator('.purse h2')));

/** What the shelf offers, as shown: for each thing its name, how many the list wants, and the price on each tag. */
async function shelfOf(page) {
  return page.locator('.shelf__group').evaluateAll((groups) => groups.map((group) => {
    const [, name, times] = /^(.+?)(?: × (\d+))?$/.exec(group.querySelector('legend').textContent);
    const prices = [...group.querySelectorAll('.tag__price > span')].map((price) => Number(price.textContent.replace(/\D/g, '')));
    return { name, quantity: times ? Number(times) : 1, prices };
  }));
}

const indexOfBest = (prices, choose) => prices.indexOf(choose(...prices));
const costOf = (shelf, choose) => shelf.reduce((total, line) => total + choose(...line.prices) * line.quantity, 0);
const tag = (page, line, index) => page.locator('.shelf__group').nth(line).locator('input').nth(index);

async function chooseTags(page, shelf, choose) {
  for (const [line, { prices }] of shelf.entries()) await tag(page, line, indexOfBest(prices, choose)).check();
}

const pay = (page) => page.getByRole('button', { name: 'Pay', exact: true }).click();
async function sayLeft(page, typed) {
  await page.locator('#money-left').fill(String(typed));
  await page.getByRole('button', { name: 'Check', exact: true }).click();
}

describe('Shop Keeper as the shopper', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('is chosen on the menu, which then says what the shopper does, hides Sale day and shows the shopper\'s own stars', TIMEOUT, () => scenario(env, 'shopper menu', { screen: 'desktop', prepare: saved(save({ medium: 3, 'shop-easy': 3 })) }, async ({ page, site }) => {
    await openMenu(page, site);
    const levelLines = () => page.locator('fieldset.segmented label[for^="level-"]').evaluateAll((labels) => labels.map((label) => label.textContent.replace(/\s+/g, ' ').trim()));
    const stars = () => page.locator('.menu__best li').evaluateAll((items) => items.map((item) => item.getAttribute('aria-label')));
    const chosen = () => page.locator('fieldset.segmented input[name^="level-"]:checked').getAttribute('value');

    assert.equal(await page.locator('#role-keeper').isChecked(), true, 'the shopkeeper is the game as it was');
    assert.match(await textOf(page.locator('.menu__intro')), /Customers buy things and pay with a note/);
    assert.equal(await page.locator('#sale-day').isVisible(), true);

    await page.locator('#role-shopper').check({ force: true });
    assert.match(await textOf(page.locator('.menu__intro')), /You are the customer!/);
    assert.match((await levelLines())[0], /Two things, your basket is added up/);
    assert.match((await levelLines())[2], /Two of some things, three price tags/);
    assert.equal(await page.locator('#sale-day').isVisible(), false, 'there are no discounts to take off when you are the customer');
    assert.match(await textOf(page.locator('.menu__note')), /5 shopping trips per round/);
    assert.deepEqual(await stars(), ['Easy: 3 of 3 stars', 'Medium: 0 of 3 stars', 'Hard: 0 of 3 stars'], 'the shopper\'s own stars');
    assert.equal(await textOf(page.locator('.menu__best h2')), 'Your best as a shopper');
    assert.equal(await chosen(), 'hard', 'the level the shopkeeper menu opened on is kept; only the pointer moves');
    assert.match(await textOf(page.locator('fieldset.segmented label', { hasText: /^Medium/ }).locator('.segmented__suggested')), /Suggested/);

    await page.locator('#role-keeper').check({ force: true });
    assert.equal(await page.locator('#sale-day').isVisible(), true);
    assert.deepEqual(await stars(), ['Easy: 0 of 3 stars', 'Medium: 3 of 3 stars', 'Hard: 0 of 3 stars']);
    assert.equal(await page.getByRole('button', { name: /Open the shop/ }).count(), 1);
  }));

  it('a trip on Easy: the basket is added up, too dear is refused with the difference, and then what is left is counted', TIMEOUT, () => scenario(env, 'shopper easy trip', { screen: 'desktop' }, async ({ page, site }) => {
    await openMenu(page, site);
    await goShopping(page, 'easy');
    const shelf = await shelfOf(page);
    const budget = await budgetOf(page);
    assert.equal(shelf.length, 2);
    assert.ok(shelf.every((line) => line.prices.length === 2 && line.quantity === 1));
    assert.deepEqual(await page.locator('.list__items li > span:last-child').allTextContents(), shelf.map((line) => line.name), 'the list asks for what the shelf sells');
    assert.ok(costOf(shelf, Math.min) <= budget && costOf(shelf, Math.max) > budget, `the cheapest fits and the dearest does not: ${budget}`);

    // Paying before choosing names what is missing, and uses no try.
    await pay(page);
    assert.equal(await textOf(page.locator('.shop__status')), `Pick a price tag for ${shelf[0].name} and ${shelf[1].name} first.`);
    assert.equal(await textOf(page.locator('.shelf__basket')), 'In your basket: ₹0');

    // The dearest tags are too much, and the message says by how much.
    await chooseTags(page, shelf, Math.max);
    assert.equal(await textOf(page.locator('.shelf__basket')), `In your basket: ₹${costOf(shelf, Math.max)}`);
    await pay(page);
    assert.equal(await textOf(page.locator('.shop__status')),
      `That is ₹${costOf(shelf, Math.max) - budget} more than you have. Swap something for a cheaper one. You have 2 tries left.`);
    assert.equal(await page.locator('#money-left').count(), 0, 'the till does not open for a basket that costs too much');

    // Keyboard: Space chooses a tag, and the arrows move between the tags of one thing and choose as they go.
    await tag(page, 0, 0).focus();
    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowRight');
    assert.equal(await tag(page, 0, 1).isChecked(), true);
    assert.equal(await textOf(page.locator('.shelf__basket')), `In your basket: ₹${shelf[0].prices[1] + Math.max(...shelf[1].prices)}`);
    await chooseTags(page, shelf, Math.min);
    await pay(page);
    assert.equal(await textOf(page.locator('.shop__status')), 'Paid! Now count what is left.');
    assert.match(await textOf(page.locator('.till__receipt')), new RegExp(`Total ₹${costOf(shelf, Math.min)}\\.$`));
    assert.equal(await tag(page, 0, 0).isDisabled(), true, 'the basket cannot change once it is paid for');
    assert.equal(await page.getByRole('button', { name: 'Pay', exact: true }).isDisabled(), true);
    await eventually(async () => page.locator('#money-left').evaluate((input) => input === document.activeElement), { message: 'the money left to be asked for' });

    const left = budget - costOf(shelf, Math.min);
    await sayLeft(page, 'lots');
    assert.equal(await textOf(page.locator('.till__message')), 'Type the money left as a number, like 15.');
    await sayLeft(page, left + 1);
    assert.equal(await textOf(page.locator('.till__message')), 'Not quite. Take what you spent away from what you had.');
    await page.locator('#money-left').fill(String(left));
    await page.keyboard.press('Enter');
    assert.equal(await textOf(page.locator('.till__message')), `Yes! ₹${left} is left. Well counted!`);
    assert.equal(await page.locator('#money-left').isDisabled(), true);
    assert.match(await textOf(page.locator('.hud')), /Score\s*5/, 'right after a retry earns half the points');
    await page.getByRole('button', { name: 'Next trip' }).click();
    await page.locator('.shelf').waitFor();
    assert.match(await textOf(page.locator('.hud')), /Trip\s*2\/5/);
  }));

  it('on Hard, some things are wanted more than once; after three dear baskets the cheapest is bought, and the money left is shown', TIMEOUT, () => scenario(env, 'shopper hard revealed', { screen: 'desktop' }, async ({ page, site }) => {
    await openMenu(page, site);
    await goShopping(page, 'hard');
    const shelf = await shelfOf(page);
    const budget = await budgetOf(page);
    assert.equal(shelf.length, 3);
    assert.ok(shelf.every((line) => line.prices.length === 3));
    const twice = shelf.filter((line) => line.quantity > 1);
    assert.equal(twice.length, 1, 'one thing is wanted two or three times');
    assert.match(await page.locator('.shelf__group').filter({ hasText: `× ${twice[0].quantity}` }).locator('label').first().textContent(), /each$/);
    assert.equal(await page.locator('.shelf__basket').count(), 0, 'Hard does not add the basket up');

    await chooseTags(page, shelf, Math.max);
    const over = costOf(shelf, Math.max) - budget;
    await pay(page);
    assert.match(await textOf(page.locator('.shop__status')), new RegExp(`^That is ₹${over} more than you have\\..*2 tries left\\.$`));
    await pay(page);
    assert.match(await textOf(page.locator('.shop__status')), /You have 1 try left\.$/);
    await pay(page);
    const spent = costOf(shelf, Math.min);
    assert.equal(await textOf(page.locator('.shop__status')), `Still too much. The cheapest of each costs ₹${spent}, so that is what you bought.`);
    for (const [line, { prices }] of shelf.entries()) assert.equal(await tag(page, line, indexOfBest(prices, Math.min)).isChecked(), true, 'the cheapest is chosen');
    assert.doesNotMatch(await textOf(page.locator('.till__receipt')), /Total/, 'the adding up is still the child\'s');

    const left = budget - spent;
    for (let i = 0; i < 3; i++) await sayLeft(page, left + 1);
    assert.equal(await textOf(page.locator('.till__message')), `₹${budget} take away ₹${spent} leaves ₹${left}.`);
    assert.match(await textOf(page.locator('.hud')), /Score\s*0/);
    assert.equal(await page.getByRole('button', { name: 'Next trip' }).count(), 1);
  }));

  it('a whole round is recorded under shop-<level>, and Play again and Change level stay with the shopper', TIMEOUT, () => scenario(env, 'shopper round', { screen: 'desktop' }, async ({ page, site }) => {
    await openMenu(page, site);
    await goShopping(page, 'easy');
    let kept = 0;
    for (let trip = 1; trip <= 5; trip++) {
      assert.match(await textOf(page.locator('.hud')), new RegExp(`Trip\\s*${trip}/5`));
      const shelf = await shelfOf(page);
      const left = (await budgetOf(page)) - costOf(shelf, Math.min);
      kept += left;
      await chooseTags(page, shelf, Math.min);
      await pay(page);
      await sayLeft(page, left);
      await page.getByRole('button', { name: trip === 5 ? 'See results' : 'Next trip' }).click();
    }
    await page.locator('.result').waitFor();
    assert.match(await textOf(page.locator('.result')), /You went shopping/);
    assert.match(await textOf(page.locator('.result__counts')), new RegExp(`Right first time: 5 of 5.*Money left over: ₹${kept}.*Score: 50`));
    assert.equal(await page.locator('.result__stars').getAttribute('aria-label'), '3 out of 3 stars');
    assert.equal(await page.locator('.results tbody tr').count(), 5);
    const stored = JSON.parse(await page.evaluate((key) => localStorage.getItem(key), SAVE_KEY));
    assert.deepEqual(stored.bestStars, { 'shop-easy': 3 }, 'only the shopper\'s Easy has stars');

    await page.getByRole('button', { name: /Play again/ }).click();
    await page.locator('.shelf').waitFor();
    assert.match(await textOf(page.locator('.hud')), /Trip\s*1\/5/, 'Play again is another shopping round');

    // The menu shows the stars where they belong.
    await openMenu(page, site);
    assert.equal(await page.locator('.menu__best li').first().getAttribute('aria-label'), 'Easy: 0 of 3 stars', 'the shopkeeper earned none');
    await page.locator('#role-shopper').check({ force: true });
    assert.equal(await page.locator('.menu__best li').first().getAttribute('aria-label'), 'Easy: 3 of 3 stars');
  }));

  it('the menu, the shelf, the till and the results pass the accessibility checks on a phone', TIMEOUT, () => scenario(env, 'shopper a11y', { screen: 'phone' }, async ({ page, site }) => {
    const report = async (where) => {
      const problems = await problemsOnScreen(page);
      assert.equal(problems.length, 0, `${where}: accessibility problems:\n${problems.join('\n')}`);
    };
    await openMenu(page, site);
    await page.locator('#role-shopper').check({ force: true });
    await report('the shopper menu');
    await goShopping(page, 'hard');
    await report('the shelf on Hard');
    for (let trip = 1; trip <= 5; trip++) {
      const shelf = await shelfOf(page);
      const left = (await budgetOf(page)) - costOf(shelf, Math.min);
      await chooseTags(page, shelf, Math.min);
      await pay(page);
      if (trip === 1) await report('the till');
      await sayLeft(page, left);
      await page.getByRole('button', { name: trip === 5 ? 'See results' : 'Next trip' }).click();
      if (trip < 5) await page.locator('.shelf').waitFor();
    }
    await page.locator('.result').waitFor();
    await report('the results');
    await page.getByRole('button', { name: 'Change level' }).click();
    await page.locator('.menu').waitFor();
    assert.equal(await page.locator('#role-shopper').isChecked(), true, 'Change level comes back to the shopper');
  }));
});
