// Number Ninja's boss star, through the real screens: a whole round is played by typing the answers to the sums on the stars, the boss comes out after
// the twentieth with a two-step sum, beating it adds 50 points and nothing else, and a boss that gets away costs no shield and shows its sum.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { switchView } from '../support/flow.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { eventually, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 180_000 };
// The game never moves on more than 50 ms in one frame, so a software renderer that draws only a few frames a second runs the game clock
// at a third of real time (seen in CI, where a 17.5-second wait for the boss to land passed 40 seconds). Checks that have to wait for
// stars to fall allow for that; a quick machine is done long before these limits.
const FALL_WAIT = 150_000;
const FALL_TIMEOUT = { timeout: 360_000 };
const GAME = '/src/games/number-ninja/index.html';

const APPLY = { '+': (x, y) => x + y, '−': (x, y) => x - y, '×': (x, y) => x * y, '÷': (x, y) => x / y };

/** The answer of a sum as a star writes it: "3 × 4", or for the boss "(3 × 4) + 5", brackets first. */
function answerOf(sum) {
  const twoSteps = /^\((\d+) ([+−×÷]) (\d+)\) ([+−×÷]) (\d+)$/.exec(sum);
  if (twoSteps) return APPLY[twoSteps[4]](APPLY[twoSteps[2]](Number(twoSteps[1]), Number(twoSteps[3])), Number(twoSteps[5]));
  const oneStep = /^(\d+) ([+−×÷]) (\d+)$/.exec(sum);
  assert.ok(oneStep, `no sum in "${sum}"`);
  return APPLY[oneStep[2]](Number(oneStep[1]), Number(oneStep[3]));
}

const stat = (page, label) => page.locator('.hud__stat', { hasText: label }).locator('.hud__value');
const stars = (page) => page.locator('ul[aria-label="Stars on screen"] li');

async function type(page, value) {
  await page.keyboard.type(String(value));
  await page.keyboard.press('Enter');
}

async function startRound(page, site, { level, view }) {
  await page.goto(`${site.url}${GAME}`);
  await page.locator('.menu').waitFor();
  if (view) await switchView(page, view);
  await page.locator(`fieldset.segmented input[value="${level}"]`).check({ force: true });
  await page.getByRole('button', { name: /Start/ }).click();
  await page.locator('.play__panel').waitFor();
}

/**
 * Answers every star as it appears, like a child who never misses, until the boss comes out.
 * @returns {Promise<{ sum: string, answered: number }>} The boss's sum, and how many stars came before it.
 */
async function playToTheBoss(page) {
  for (let answered = 0; answered <= 30; answered++) {
    const first = stars(page).first();
    await first.waitFor({ state: 'attached', timeout: 20_000 });
    const text = await first.textContent();
    if (text.startsWith('Boss star: ')) return { sum: text.slice('Boss star: '.length), answered };
    await type(page, answerOf(text));
  }
  assert.fail('the boss star never came out');
}

describe('Number Ninja boss star', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('comes out after the twentieth star, is explained, and beating it adds 50 points to a perfect round', TIMEOUT, () => scenario(env, 'ninja boss beaten', {}, async ({ page, site }) => {
    await startRound(page, site, { level: 'easy' });
    const { sum, answered } = await playToTheBoss(page);

    assert.equal(answered, 20, 'the boss is the star after the twentieth');
    assert.match(sum, /^\(\d+ [+−] \d+\) [+−] \d+$/, 'two steps, made of the kinds of sum Easy has');
    assert.equal(await textOf(stat(page, 'Left')), 'Boss');
    assert.match(await textOf(page.locator('.play__banner')), /Boss star! Brackets first/);
    assert.equal(await textOf(page.locator('[aria-live="polite"]')), `Boss star! ${sum}. Do the brackets first.`);
    assert.deepEqual(await problemsOnScreen(page), []);

    // Wrong goes at the boss are free, and after two a hint says which step to do first.
    await type(page, answerOf(sum) + 1);
    await type(page, answerOf(sum) + 2);
    assert.match(await textOf(page.locator('.play__hint')), /Hint: Do the brackets first: \d+ [+−] \d+\. Then [+−] \d+\./);

    await type(page, answerOf(sum));
    await page.locator('.result').waitFor();
    assert.equal(await textOf(page.locator('.result__boss')), '⭐ You beat the boss star! +50 points.');
    // Twenty answers in a row score 10, 12, … up to 30 each, 490 in all; the boss adds 50. Its two wrong goes do not touch the accuracy or the streak.
    const shown = await page.locator('.result__stat').evaluateAll((boxes) => Object.fromEntries(boxes.map((box) => [box.querySelector('dt').textContent, box.querySelector('dd').textContent])));
    assert.deepEqual(shown, { Accuracy: '100%', Score: '540', 'Best streak': '20', 'Stars sliced': '20 of 20' });
    assert.deepEqual(await problemsOnScreen(page), []);
  }));

  it('costs no shield when it gets away, and the results show its sum and answer', FALL_TIMEOUT, () => scenario(env, 'ninja boss missed', {}, async ({ page, site }) => {
    // Hard has the fastest stars, so the boss is on the ground soonest; the flat view is the cheaper one to draw.
    await startRound(page, site, { level: 'hard', view: '2d' });
    const { sum } = await playToTheBoss(page);
    assert.match(sum, /^\(\d+ [+−×÷] \d+\) [+−×÷] \d+$/);

    const announced = page.locator('[aria-live="polite"]');
    await eventually(async () => (await textOf(announced)).includes('No shield lost'), { timeout: FALL_WAIT, message: 'the boss star to land' });
    assert.equal(await textOf(announced), `The boss star landed. ${sum} = ${answerOf(sum)}. No shield lost.`);
    assert.equal(await page.locator('[aria-label="5 of 5 shields"]').count(), 1);

    await page.locator('.result').waitFor();
    assert.equal(await textOf(page.locator('.result__boss')), `The boss star got away: ${sum} = ${answerOf(sum)}. You can beat the next one.`);
    assert.equal(await page.locator('.result__stat', { hasText: 'Accuracy' }).locator('dd').textContent(), '100%');
  }));

  it('is not mentioned on the results when the shields ran out before it', FALL_TIMEOUT, () => scenario(env, 'ninja no boss', {}, async ({ page, site }) => {
    await startRound(page, site, { level: 'hard', view: '2d' });
    // Nobody answers: five stars land and the round is over long before the boss.
    await page.locator('.result').waitFor({ timeout: FALL_WAIT });
    assert.equal(await page.locator('.result__boss').count(), 0);
  }));
});
