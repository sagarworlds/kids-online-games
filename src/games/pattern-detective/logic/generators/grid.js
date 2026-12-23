/**
 * Grid cases: nine places in three rows of three, one of them empty. The rule runs both ways at once, so the child reads along a row and down a column.
 * `items` lists the places row by row (index 0 is top left, index 8 bottom right) and `columns` says how many make a row.
 */
import { pick, randInt, shuffle } from '../../../../engine/utils/random.js';
import { numberOptions, pickColors, pickShapes, tokenOptions } from './helpers.js';

/** Places in a row (and rows in a grid). */
export const GRID_SIDE = 3;
const PLACES = GRID_SIDE * GRID_SIDE;

/** @param {number} index @returns {{ row: number, column: number }} Where an item stands, counted from 0. */
export const placeOf = (index) => ({ row: Math.floor(index / GRID_SIDE), column: index % GRID_SIDE });

/** The other places in the same row, or the same column, as `index`. */
const rowOf = (index) => Array.from({ length: GRID_SIDE }, (_, c) => placeOf(index).row * GRID_SIDE + c).filter((i) => i !== index);
const columnOf = (index) => Array.from({ length: GRID_SIDE }, (_, r) => r * GRID_SIDE + placeOf(index).column).filter((i) => i !== index);

/** The last place on Medium; anywhere but the first on Hard. */
const gapFor = (levelId, rng) => (levelId === 'hard' ? randInt(rng, 1, PLACES - 1) : PLACES - 1);

/**
 * A grid of shapes. Medium: one thing belongs to the rows and the other to the columns (every row a shape and every column a colour, or the
 * other way round). Hard: every row and every column holds each of three shapes once and each of three colours once, and no two places hold
 * the same pair, so the gap is the one shape and the one colour its row lacks.
 *
 * @type {{ id: string, levels: readonly string[], generate: (rng: () => number, levelId: 'easy'|'medium'|'hard') => import('../puzzle.js').Puzzle }}
 */
export const gridShapes = {
  id: 'grid-shapes',
  levels: ['medium', 'hard'],
  generate(rng, levelId) {
    const shapes = pickShapes(rng, GRID_SIDE);
    const colors = pickColors(rng, GRID_SIDE);
    const once = levelId === 'hard';
    const rowsAreShapes = once ? true : rng() < 0.5;
    const items = Array.from({ length: PLACES }, (_, i) => {
      const { row, column } = placeOf(i);
      // Two different steps through the three choices (+1 and +2 per row) give all nine pairs exactly once.
      if (once) return { shape: shapes[(row + column) % GRID_SIDE], color: colors[(row + 2 * column) % GRID_SIDE] };
      return rowsAreShapes ? { shape: shapes[row], color: colors[column] } : { shape: shapes[column], color: colors[row] };
    });
    const missingIndex = gapFor(levelId, rng);
    const answer = items[missingIndex];

    // Slips: the right shape in another colour of the grid, another shape in the right colour, and a neighbour copied across.
    const groups = [
      colors.filter((c) => c !== answer.color).map((color) => ({ shape: answer.shape, color })),
      shapes.filter((s) => s !== answer.shape).map((shape) => ({ shape, color: answer.color })),
      [...rowOf(missingIndex), ...columnOf(missingIndex)].map((i) => items[i]),
    ];
    const options = tokenOptions(answer, groups, rng, () => ({ shape: pick(rng, shapes), color: pick(rng, colors) }));
    const rowWord = rowsAreShapes ? 'shape' : 'colour';
    const columnWord = rowsAreShapes ? 'colour' : 'shape';
    return {
      type: 'grid-shapes', columns: GRID_SIDE, items, missingIndex, answer, options,
      ruleText: once
        ? 'Every row and every column has each shape once and each colour once.'
        : `Each row keeps one ${rowWord}, and each column keeps one ${columnWord}.`,
      hint: once
        ? { kind: 'grid-once', text: 'Look at the circled row. Which shape is not in it yet? And which colour?', highlight: rowOf(missingIndex) }
        : { kind: 'grid', text: 'Look along the circled row: what stays the same? Then look down the circled column.', highlight: [...rowOf(missingIndex), ...columnOf(missingIndex)] },
    };
  },
};

/**
 * A grid of numbers: every step to the right adds the same amount, and every step down adds another. Medium uses small steps across and
 * fives or tens down with the gap at the end; Hard uses any steps and hides a place anywhere but the first.
 *
 * @type {{ id: string, levels: readonly string[], generate: (rng: () => number, levelId: 'easy'|'medium'|'hard') => import('../puzzle.js').Puzzle }}
 */
export const gridNumbers = {
  id: 'grid-numbers',
  levels: ['medium', 'hard'],
  generate(rng, levelId) {
    const hard = levelId === 'hard';
    const start = randInt(rng, 1, hard ? 20 : 10);
    const across = randInt(rng, hard ? 2 : 1, hard ? 9 : 5);
    // The two steps must differ, or "one step across" and "one step down" would be the same wrong answer.
    const downs = hard ? shuffle(rng, [3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 15]) : shuffle(rng, [5, 10]);
    const down = downs.find((d) => d !== across);
    const items = Array.from({ length: PLACES }, (_, i) => {
      const { row, column } = placeOf(i);
      return start + row * down + column * across;
    });
    const missingIndex = gapFor(levelId, rng);
    const answer = items[missingIndex];
    const options = numberOptions(answer, [[answer + across, answer - across], [answer + down, answer - down], [answer + 1, answer - 1]], rng);
    // Circle a whole row and a whole column that do not pass through the gap: they show the two steps.
    const { row, column } = placeOf(missingIndex);
    const fullRow = (row + 1) % GRID_SIDE;
    const fullColumn = (column + 1) % GRID_SIDE;
    const highlight = [...new Set([0, 1, 2].flatMap((n) => [fullRow * GRID_SIDE + n, n * GRID_SIDE + fullColumn]))].sort((a, b) => a - b);
    return {
      type: 'grid-numbers', columns: GRID_SIDE, items, missingIndex, answer, options,
      ruleText: `Each step to the right adds ${across}, and each step down adds ${down}.`,
      hint: { kind: 'grid-sums', text: 'In the circled row, what is added at each step? Then check the circled column.', highlight },
    };
  },
};
