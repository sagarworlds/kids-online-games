// Pattern Detective's grid cases, through the real screens: nine places in three rows of three, each named by its row and column, solved from
// what is on screen alone (both a grid of shapes and a number grid), in the flat case file and in the 3D one, and on a small phone.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { problemsOnScreen } from '../support/a11y.mjs';
import { launchBrowser } from '../support/browser.mjs';
import { switchView } from '../support/flow.mjs';
import { scenario } from '../support/scenario.mjs';
import { startSite } from '../support/site.mjs';
import { eventually, fitsWidth, textOf } from '../support/ui.mjs';

const TIMEOUT = { timeout: 180_000 };
const GAME = '/src/games/pattern-detective/index.html';
/** A fixed seed: with it, a Medium round of ten has both a grid of shapes and a number grid. */
const SEED = 5;
const seeded = (context) => context.addInitScript((seed) => { crypto.getRandomValues = (array) => array.fill(seed); }, SEED);

async function openCases(page, site, { level = 'medium', view = null } = {}) {
  await page.goto(`${site.url}${GAME}`);
  await page.locator('.menu').waitFor();
  if (view) await switchView(page, view);
  await page.locator(`fieldset.segmented input[value="${level}"]`).check({ force: true });
  await page.getByRole('button', { name: /Open the case files/ }).click();
  await page.locator('.option').first().waitFor();
}

/** The grid on screen as rows of cell names without their position, the gap as null; or null when the case is a row. */
async function readGrid(page) {
  if ((await page.locator('.strip--grid').count()) === 0) return null;
  const labels = await page.locator('.strip--grid .cell').evaluateAll((cells) => cells.map((cell) => cell.getAttribute('aria-label')));
  assert.equal(labels.length, 9);
  const cells = labels.map((label, i) => {
    const found = new RegExp(`^Row ${Math.floor(i / 3) + 1}, column ${(i % 3) + 1}: (.+)$`).exec(label);
    assert.ok(found, `"${label}" is named by its row and column`);
    return found[1] === 'missing item' ? null : found[1];
  });
  return [0, 3, 6].map((start) => cells.slice(start, start + 3));
}

/** Works out what goes in the gap, from the other eight places alone. */
function answerFor(grid) {
  const row = grid.findIndex((line) => line.includes(null));
  const column = grid[row].indexOf(null);
  const columnOf = (c) => grid.map((line) => line[c]);
  if (/^\d+$/.test(grid[row === 0 ? 1 : 0][0])) {
    // The step along a row, read in a row without the gap, then walked along the gap's row.
    const full = grid[(row + 1) % 3].map(Number);
    const known = column === 0 ? 1 : 0;
    return String(Number(grid[row][known]) + (column - known) * (full[1] - full[0]));
  }
  // Each place is "colour shape". An attribute the other places of the gap's row share is the row's; one its column shares is the column's;
  // otherwise it is the one of the three the gap's row has not got.
  const part = (name, n) => name.split(' ')[n];
  return [0, 1].map((n) => {
    const all = [...new Set(grid.flat().filter(Boolean).map((name) => part(name, n)))];
    const inRow = grid[row].filter(Boolean).map((name) => part(name, n));
    const inColumn = columnOf(column).filter(Boolean).map((name) => part(name, n));
    if (inRow[0] === inRow[1]) return inRow[0];
    if (inColumn[0] === inColumn[1]) return inColumn[0];
    return all.find((value) => !inRow.includes(value));
  }).join(' ');
}

/** Solves the case on screen: a grid from the screen alone, a row case by trying the cards. Returns the grid's kind, or null. */
async function solveCase(page) {
  const grid = await readGrid(page);
  const stamp = page.locator('.stamp');
  if (grid) {
    const answer = answerFor(grid);
    await page.getByRole('button', { name: new RegExp(`^${answer}\\. Key [1-4]$`) }).click();
    await stamp.waitFor({ state: 'visible', timeout: 5000 });
    return /^\d+$/.test(answer) ? 'numbers' : 'shapes';
  }
  for (let i = 0; i < 4 && (await stamp.isHidden()); i++) {
    const card = page.locator('.option').nth(i);
    if (await card.isEnabled()) await card.click();
  }
  assert.ok(await stamp.isVisible());
  return null;
}

async function nextCase(page) {
  const number = () => textOf(page.locator('.hud__stat', { hasText: 'Case' }).locator('.hud__value'));
  const before = await number();
  await page.getByRole('button', { name: /Next case/ }).click();
  await eventually(async () => (await number()) !== before, { message: 'the next case' });
}

/** Plays on until both kinds of grid have been solved, checking `onGrid` once for each kind on the way. */
async function solveBothKinds(page, onGrid = async () => {}) {
  const solved = new Set();
  for (let number = 1; number <= 10; number++) {
    const grid = await readGrid(page);
    const kind = grid === null ? null : /^\d+$/.test(grid[0].find(Boolean)) ? 'numbers' : 'shapes';
    if (kind !== null && !solved.has(kind)) await onGrid(kind);
    const done = await solveCase(page);
    if (done) solved.add(done);
    if (solved.size === 2) return solved;
    await nextCase(page);
  }
  assert.fail(`the round had only these grids: ${[...solved]}`);
}

/** How many different places across and down the nine cells take up. */
const shapeOnScreen = (page) => page.locator('.strip--grid .cell').evaluateAll((cells) => {
  const boxes = cells.map((cell) => cell.getBoundingClientRect());
  return { columns: new Set(boxes.map((b) => Math.round(b.x))).size, rows: new Set(boxes.map((b) => Math.round(b.y))).size };
});

describe('Pattern Detective grid cases', () => {
  const env = /** @type {{ site: Awaited<ReturnType<typeof startSite>>, browser: import('playwright').Browser }} */ ({});

  before(async () => {
    env.site = await startSite();
    env.browser = await launchBrowser();
  });
  after(async () => {
    await env.browser?.close();
    await env.site?.close();
  });

  it('are drawn as three rows of three in the flat case file and solved from what is on screen', TIMEOUT, () => scenario(env, 'grid flat', { prepare: seeded }, async ({ page, site }) => {
    await openCases(page, site, { view: '2d' });
    await solveBothKinds(page, async () => {
      assert.deepEqual(await shapeOnScreen(page), { columns: 3, rows: 3 });
      assert.match(await page.locator('.strip--grid').getAttribute('aria-label'), /a grid with 3 places in each row/);
      assert.match(await page.locator('.options').getAttribute('aria-label'), /goes in the gap/);
      assert.deepEqual(await problemsOnScreen(page), []);
    });
    // The rule is spelled out, and a circled hint never includes the gap.
    assert.match(await textOf(page.locator('.case__rule')), /row|step/);
  }));

  it('stand in a grid in the 3D case file', TIMEOUT, () => scenario(env, 'grid 3d', { prepare: seeded }, async ({ page, site }) => {
    await openCases(page, site, { view: '3d' });
    await solveBothKinds(page, async () => {
      assert.match(await page.locator('.case3d canvas').getAttribute('aria-label'), /a grid of 3 rows of 3 places/);
      assert.deepEqual(await problemsOnScreen(page), []);
    });
  }));

  it('circle what to look at after a wrong pick, and fit a small phone', TIMEOUT, () => scenario(env, 'grid phone', { screen: 'smallPhone', prepare: seeded }, async ({ page, site }) => {
    await openCases(page, site, { view: '2d' });
    await solveBothKinds(page, async () => {
      assert.ok(await fitsWidth(page));
      const answer = answerFor(await readGrid(page));
      const names = await page.locator('.option').evaluateAll((cards) => cards.map((card) => card.getAttribute('aria-label')));
      await page.locator('.option').nth(names.findIndex((name) => !name.startsWith(`${answer}.`))).click();
      assert.ok((await page.locator('.strip--grid .cell.is-circled').count()) >= 2, 'something is circled');
      assert.equal(await page.locator('.strip--grid .cell--missing.is-circled').count(), 0, 'never the gap');
      assert.match(await textOf(page.locator('.case__hint')), /circled/);
      assert.deepEqual(await problemsOnScreen(page), []);
    });
  }));
});
