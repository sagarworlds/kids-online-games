// How the Number Ninja checks read the sums on the falling stars and answer them.
import assert from 'node:assert/strict';

const APPLY = { '+': (x, y) => x + y, '−': (x, y) => x - y, '×': (x, y) => x * y, '÷': (x, y) => x / y };

/** The answer of a sum as a star writes it: "3 × 4", or for the boss "(3 × 4) + 5", brackets first. */
export function answerOf(sum) {
  const twoSteps = /^\((\d+) ([+−×÷]) (\d+)\) ([+−×÷]) (\d+)$/.exec(sum);
  if (twoSteps) return APPLY[twoSteps[4]](APPLY[twoSteps[2]](Number(twoSteps[1]), Number(twoSteps[3])), Number(twoSteps[5]));
  const oneStep = /^(\d+) ([+−×÷]) (\d+)$/.exec(sum);
  assert.ok(oneStep, `no sum in "${sum}"`);
  return APPLY[oneStep[2]](Number(oneStep[1]), Number(oneStep[3]));
}

/** The sums on screen, as the game lists them for screen readers. */
export const stars = (page) => page.locator('ul[aria-label="Stars on screen"] li');

export async function typeAnswer(page, value) {
  await page.keyboard.type(String(value));
  await page.keyboard.press('Enter');
}

/** Waits for a star, answers it and returns its sum, once the star has gone. */
export async function answerNextStar(page) {
  const first = stars(page).first();
  await first.waitFor({ state: 'attached', timeout: 20_000 });
  const sum = await first.textContent();
  await typeAnswer(page, answerOf(sum));
  await stars(page).filter({ hasText: sum }).first().waitFor({ state: 'detached' });
  return sum;
}

/**
 * Answers every star as it appears, like a child who never misses, until the boss comes out.
 * @returns {Promise<{ sum: string, answered: number }>} The boss's sum, and how many stars came before it.
 */
export async function playToTheBoss(page) {
  for (let answered = 0; answered <= 30; answered++) {
    const first = stars(page).first();
    await first.waitFor({ state: 'attached', timeout: 20_000 });
    const text = await first.textContent();
    if (text.startsWith('Boss star: ')) return { sum: text.slice('Boss star: '.length), answered };
    await typeAnswer(page, answerOf(text));
  }
  assert.fail('the boss star never came out');
}
