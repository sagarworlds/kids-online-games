// Playing Word Builder Bubbles as a child does: choose a pack and a level, then spell the words with the keyboard.
import { scriptOf } from '../../src/games/word-builder-bubbles/logic/scripts.js';
import { button, eventually } from './ui.mjs';

export const WORD_BUILDER = '/src/games/word-builder-bubbles/index.html';

/** More arrow presses than there are ever bubbles, so a ring that skips a bubble is caught rather than looped on for ever. */
const MOST_PRESSES = 24;

/** From the first screen to a round of one pack at one level: the pack, the level, Start. */
export async function startRound(page, site, pack, level) {
  await page.goto(`${site.url}${WORD_BUILDER}`);
  await page.locator('.menu__packs .chip').first().waitFor();
  await page.locator('.menu__packs .chip', { hasText: pack.name }).click();
  await page.locator(`fieldset.segmented input[value="${level}"]`).check({ force: true });
  await button(page, /Start/).click();
  await page.locator('.slot').first().waitFor();
}

/** Moves the ring with the right arrow until it is on a bubble carrying `unit`, then presses Enter. */
export async function ringAndPop(page, unit) {
  // The bubbles are made on the game's first frame, which a busy machine draws late: an arrow pressed before then rings nothing,
  // and no later press would follow while the check waits for the ring.
  await page.locator('.sr-bubble').first().waitFor({ state: 'attached' });
  for (let presses = 0; presses < MOST_PRESSES; presses++) {
    await page.keyboard.press('ArrowRight');
    if ((await page.locator('.sr-bubble[aria-current="true"]').textContent()) === `Bubble ${unit}`) return page.keyboard.press('Enter');
  }
  throw new Error(`the arrow keys never rang a "${unit}" bubble`);
}

/**
 * Spells the word on screen from the first letter the screen has not given: by typing where the pack's script can be typed, with
 * the arrow keys and Enter where it cannot; then waits for the Next button.
 */
export async function spell(page, pack, word) {
  const script = scriptOf(pack);
  const units = script.split(word);
  for (let filled = await page.locator('.slot.is-filled').count(); filled < units.length; filled++) {
    const unit = units[filled];
    await page.waitForFunction((u) => [...document.querySelectorAll('.sr-bubble')].some((bubble) => bubble.textContent === `Bubble ${u}`), unit, { timeout: 20_000 });
    if (script.typed) await page.keyboard.press(unit);
    else await ringAndPop(page, unit);
    await eventually(async () => (await page.locator('.slot.is-filled').count()) === filled + 1, { message: `"${unit}" of "${word}" to fill its slot` });
  }
  await page.locator('.wb__next button').waitFor({ timeout: 15_000 });
}
