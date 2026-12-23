import { el } from '../../../engine/utils/dom.js';
import { GameError } from '../../../engine/utils/errors.js';
import { nextGridCell } from '../../../engine/utils/gridNav.js';
import { facing, isRobot } from '../logic/draft.js';
import { parseMap } from '../logic/levels.js';
import { createBoardView } from './BoardView.js';

const NAMES = { '.': 'empty', '#': 'rock', '*': 'gem', G: 'battery' };

/** @param {string} ch A map character. @returns {string} What the square holds, in words. */
const describeSquare = (ch) => (isRobot(ch) ? `robot facing ${facing(ch)}` : NAMES[ch]);

/** The draft's board as the real game draws it (no par or blocks needed to draw it). */
function picture({ world, size, map }) {
  const parts = parseMap(map, [size, size], (field, problem) => {
    throw new GameError('BAD_LEVEL_FILE', `the board cannot be drawn: ${field} ${problem}`);
  });
  return createBoardView({ world, size: [size, size], ...parts }).el;
}

/**
 * The board a child draws on: the real game board, so it looks just as the friend will see it, with a button over each
 * square. The squares are one Tab stop: the arrow keys (and Home and End) move between them, Enter or Space picks one.
 *
 * @param {{ draft: import('../logic/draft.js').Draft, onPick: (at: { x: number, y: number }) => void }} options
 * @returns {{ el: HTMLElement, update: (draft: import('../logic/draft.js').Draft) => void }} `update` redraws the board
 *   after a change; the focus stays on the same square.
 */
export function createLevelGrid({ draft, onPick }) {
  const art = el('div', { class: 'maker__art', attrs: { 'aria-hidden': 'true' } });
  const cells = el('div', { class: 'maker__cells', attrs: { role: 'grid', 'aria-label': 'Your board. Arrow keys move between squares, Enter puts the chosen thing there.' } });
  const root = el('div', { class: 'maker__board' }, art, cells);
  /** @type {HTMLButtonElement[][]} The square buttons, by row then column. */
  let buttons = [];
  let current = { row: 0, col: 0 };

  const setCurrent = (row, col) => {
    buttons[current.row][current.col].tabIndex = -1;
    current = { row, col };
    buttons[row][col].tabIndex = 0;
  };

  const onKey = (event) => {
    if (event.altKey || event.metaKey) return; // a shortcut of the browser or the screen reader
    const to = nextGridCell(current, event.key, { rows: buttons.length, cols: buttons.length, ctrl: event.ctrlKey });
    if (!to) return;
    event.preventDefault(); // also at an edge: the key must not scroll the page
    setCurrent(to.row, to.col);
    buttons[to.row][to.col].focus();
  };
  cells.addEventListener('keydown', onKey);

  /** Makes the squares for a board of `size`; the focus goes back to the top left. */
  const build = (size) => {
    current = { row: 0, col: 0 };
    root.style.setProperty('--cells', String(size)); // the stylesheet keeps each square at least 48px
    buttons = Array.from({ length: size }, (_, y) => Array.from({ length: size }, (_, x) => el('button', {
      class: 'maker__square',
      attrs: { type: 'button', tabindex: x === 0 && y === 0 ? 0 : -1, 'data-x': x, 'data-y': y },
      on: { click: () => { setCurrent(y, x); onPick({ x, y }); }, focus: () => setCurrent(y, x) },
    })));
    cells.replaceChildren(...buttons.map((row) => el('div', { class: 'maker__row', attrs: { role: 'row' } },
      ...row.map((button) => el('div', { class: 'maker__cell', attrs: { role: 'gridcell' } }, button)))));
  };

  const update = (next) => {
    if (next.size !== buttons.length) build(next.size);
    art.replaceChildren(picture(next));
    buttons.forEach((row, y) => row.forEach((button, x) => {
      button.setAttribute('aria-label', `Column ${x + 1}, row ${y + 1}: ${describeSquare(next.map[y][x])}`);
    }));
  };

  update(draft);
  return { el: root, update };
}
