import { LightsScene } from './LightsScene.js';
import { el } from '../../../engine/utils/dom.js';
import { createButton, setDisabled } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { launchConfetti } from '../../../engine/ui/Confetti.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { getLevel, PUZZLES_PER_ROUND } from '../logic/levels.js';
import { generateForLevel } from '../logic/puzzleGenerator.js';
import { newPuzzleState, tap, undo, restart } from '../logic/puzzleState.js';
import { starsForPuzzle } from '../logic/scoring.js';
import { getVariant } from '../logic/variants.js';
import { hintTap } from '../logic/hint.js';
import { createBoardView } from '../ui/BoardView.js';

/** One puzzle of the round: tap jars until every firefly is free. */
export class PuzzleScene extends LightsScene {
  #variant = null;
  #state = null;
  #board = null;
  #hint = null;
  #hud = null;
  #moveEl = null;
  #status = null;
  #buttons = {};
  #overlay = null;

  /** @param {import('./LightsScene.js').Round} round */
  enter(round) {
    const { services } = this;
    this.round = round;
    const level = getLevel(round.levelId);
    this.#variant = getVariant(round.variantId);
    this.#state = newPuzzleState(generateForLevel(round.levelId, services.rng, this.#variant.id), round.levelId, this.#variant.id);

    this.#hud = createHud({
      homeHref: services.game.homeHref, title: services.game.title,
      stats: [{ id: 'puzzle', label: 'Puzzle' }, { id: 'moves', label: 'Moves' }, { id: 'par', label: 'Par' }],
      onSettings: () => services.openSettings(),
    });
    this.#hud.setStat('puzzle', `${round.index + 1}/${PUZZLES_PER_ROUND}`);
    this.#hud.setStat('par', this.#state.par);

    this.#board = this.createBoard({ size: level.size, variant: this.#variant, onTap: (r, c) => this.#onTap(r, c) });
    this.#status = el('p', { class: 'lo-status', attrs: { role: 'status' } });
    this.#buttons.undo = createButton({ label: 'Undo', icon: '↶', onClick: () => this.#apply(undo(this.#state), 'click') });
    this.#buttons.restart = createButton({ label: 'Restart', icon: '↺', onClick: () => this.#apply(restart(this.#state), 'click') });
    this.#buttons.hint = createButton({ label: 'Hint', icon: '💡', onClick: () => this.#showHint() });
    const controls = el('div', { class: 'lo-controls', attrs: { role: 'group', 'aria-label': 'Puzzle controls' } },
      this.#buttons.undo, this.#buttons.restart, this.#buttons.hint);

    const costNote = round.levelId === 'easy' ? 'Undo and Restart are free.' : 'Undo and Restart count as moves.';
    this.#overlay = el('div', { class: 'lo-solved', attrs: { role: 'dialog', 'aria-label': 'Puzzle solved' } });
    this.#overlay.hidden = true;

    this.ui.append(this.#hud.el, this.layout({
      board: this.#board, overlay: this.#overlay, status: this.#status, controls,
      note: el('p', { class: 'lo-note', text: `Fewer taps earn more stars. ${costNote}` }),
    }));
    this.#render();
    this.#board.focusCell(0, 0);
  }

  /**
   * Makes the board the child taps. The 3D puzzle overrides this; whatever it makes has to offer what `createBoardView` offers (`el`, `render`,
   * `focusCell`), and may also offer `tick`, `draw` and `dispose` (the 3D board animates and holds graphics memory).
   * @param {{ size: number, variant: import('../logic/variants.js').Variant, onTap: (r: number, c: number) => void }} options
   */
  createBoard({ size, variant, onTap }) {
    return createBoardView({ size, onTap, goalLit: variant.goalLit });
  }

  /**
   * Puts the screen's parts together. The default is the flat puzzle: the grid of jars (with the "solved" card over it), the status line, the
   * buttons and a note. The 3D puzzle overrides this to put the picture on top and everything else in a panel.
   * @param {{ board: { el: HTMLElement }, overlay: HTMLElement, status: HTMLElement, controls: HTMLElement, note: HTMLElement }} parts
   * @returns {HTMLElement} The `main` element.
   */
  layout({ board, overlay, status, controls, note }) {
    return el('div', { class: 'lo' }, el('div', { class: 'lo-board' }, board.el, overlay), status, controls, note);
  }

  /** Frees what the board holds (the 3D board holds graphics memory). */
  exit() {
    this.#board?.dispose?.();
  }

  /** @param {number} dt Seconds since the last frame. */
  update(dt) {
    this.#board?.tick?.(dt);
  }

  render() {
    this.#board?.draw?.();
  }

  #onTap(r, c) {
    this.#hint = null;
    this.#apply(tap(this.#state, r, c), 'click');
  }

  #apply(next, sound) {
    if (next === this.#state) return;
    this.#state = next;
    this.#hint = null;
    this.services.audio.play(sound);
    this.#render();
    if (next.solved) this.#onSolved();
  }

  #showHint() {
    const hint = hintTap(this.#state);
    this.#hint = hint;
    this.#render();
    if (hint) {
      this.#status.textContent = `Try the jar in row ${hint[0] + 1}, column ${hint[1] + 1}.`;
      this.#board.focusCell(hint[0], hint[1]);
    }
  }

  #render() {
    const s = this.#state;
    this.#board.render(s.board, { hint: this.#hint, locked: s.solved });
    this.#hud.setStat('moves', s.moves);
    setDisabled(this.#buttons.undo, s.solved || s.history.length === 0);
    setDisabled(this.#buttons.restart, s.solved || (s.history.length === 0 && s.moves === 0));
    setDisabled(this.#buttons.hint, s.solved);
    // With no hint to show, the line says what is different in this way of playing (nothing, in the original game). It is only written when it
    // changes, so a screen reader is not told the same thing after every tap.
    if (!this.#hint && !s.solved && this.#status.textContent !== this.#variant.reminder) this.#status.textContent = this.#variant.reminder;
  }

  #onSolved() {
    const { services } = this;
    const s = this.#state;
    const stars = starsForPuzzle(s.moves, s.par);
    const results = [...this.round.results, { moves: s.moves, par: s.par, stars }];
    const last = results.length >= PUZZLES_PER_ROUND;

    services.audio.play(stars === 3 ? 'cheer' : 'chime');
    if (stars === 3) launchConfetti({ rng: services.rng });
    this.#status.textContent = `Solved in ${s.moves} moves. Par is ${s.par}.`;

    const next = { ...this.round, index: this.round.index + 1, results };
    this.#overlay.replaceChildren(
      el('h2', { text: this.#variant.solvedText }),
      el('div', { class: 'lo-solved__stars', attrs: { role: 'img', 'aria-label': `${stars} out of 3 stars` }, html: ICONS.star.repeat(stars) + ICONS.starEmpty.repeat(3 - stars) }),
      el('p', { text: `${s.moves} moves · par ${s.par}` }),
      createButton({ label: last ? 'See results' : 'Next puzzle', icon: '▶', variant: 'primary', big: true,
        onClick: () => (last ? this.routes.results(next) : this.routes.play(next)) }));
    this.#overlay.hidden = false;
    this.#overlay.querySelector('button')?.focus();
  }
}
