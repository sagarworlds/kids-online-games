import { StationShell } from './StationShell.js';
import { makeDraggable } from '../../../engine/ui/DragDrop.js';
import {
  MARKS, MARK_NAMES, checkFix, fixHelp, hintFix, isCapital, makePuzzle, placeMark, solveFix, toggleCapital,
} from '../logic/fix.js';
import { createCarriage } from '../ui/Carriage.js';

const NOT_RIGHT = 'This one is not right yet';

/**
 * "Fix the sentence": the words are already on the train in order, but the capital letters and the end mark are wrong. Tapping a word
 * changes its first letter; the mark for the end is chosen from the siding (tapped or dragged onto the last place).
 */
export class FixScene extends StationShell {
  #board = null;
  /** What the last wrong whistle marked: the word places, and whether the mark. */
  #wrong = { words: [], mark: false };
  #mistakes = { capital: 0, mark: 0 };
  /** The `data-id` to give the focus back to after the carriages are redrawn. */
  #focusId = null;
  #handles = [];

  setUp() {
    this.#board = makePuzzle(this.entry, this.round.levelId, this.services.rng);
  }

  get slotCount() {
    return this.#board.words.length + 1; // the words and the end mark
  }

  get helpText() {
    return 'The words are in order. Tap a word to change its first letter, then choose the end mark.';
  }

  get sidingName() {
    return 'End marks';
  }

  get stationClass() {
    return 'station--fix';
  }

  get pictureName() {
    return `3D toy train yard: the engine, a place for each of the ${this.#board.words.length} words and one for the end mark. The carriages and the places are also on the page.`;
  }

  releaseControls() {
    this.#handles.forEach((h) => h.destroy());
    this.#handles = [];
  }

  redraw() {
    this.releaseControls();
    if (this.finished) this.#clearWrong();
    const last = this.slotEls.length - 1;
    this.slotEls.forEach((slotEl, i) => {
      const node = i === last ? this.#placedMark() : this.#wordCarriage(i);
      slotEl.replaceChildren(...(node ? [node] : []));
      slotEl.classList.toggle('is-empty', !node);
    });
    this.sidingEl.replaceChildren(...MARKS.map((mark, i) => this.#sidingMark(mark, i)));
    this.showPicture({
      words: [...this.#board.words, this.#board.mark],
      locked: [...this.#board.locked, this.#board.markLocked],
      wrong: this.#wrong.mark ? [...this.#wrong.words, last] : this.#wrong.words,
    });
    this.showButtons({ full: this.#board.mark !== null, note: 'Choose the mark for the end, then blow the whistle.' });
    if (this.#focusId !== null) {
      this.ui.querySelector(`.carriage[data-id="${this.#focusId}"]`)?.focus();
      this.#focusId = null;
    }
  }

  #wordCarriage(i) {
    const word = this.#board.words[i];
    const locked = this.#board.locked[i];
    const capital = isCapital(word);
    const change = locked ? ', locked by a hint' : `, press Enter to make it ${capital ? 'small' : 'capital'}`;
    const id = `word-${i}`;
    const node = createCarriage({ id, word }, {
      locked, wrong: this.#wrong.words.includes(i), wrongNote: NOT_RIGHT,
      label: `${word}, word ${i + 1} of ${this.#board.words.length}, ${capital ? 'capital' : 'small'} first letter${change}`,
    });
    node.classList.add('carriage--tap');
    if (!this.finished) node.addEventListener('click', () => this.#change(toggleCapital(this.#board, i), id, 'click'));
    return node;
  }

  #placedMark() {
    const { mark, markLocked } = this.#board;
    if (mark === null) return null;
    const node = createCarriage({ id: 'placed', word: mark }, {
      locked: markLocked, wrong: this.#wrong.mark, wrongNote: NOT_RIGHT,
      label: `${MARK_NAMES[mark]}, at the end of the sentence${markLocked ? ', locked by a hint' : ', press Enter to take it off'}`,
    });
    node.classList.add('carriage--mark', 'carriage--tap');
    // Taking the mark off leaves the focus on its button in the siding, so another can be chosen at once.
    if (!this.finished) node.addEventListener('click', () => this.#change(placeMark(this.#board, null), `mark-${MARKS.indexOf(mark)}`, 'pop'));
    return node;
  }

  #sidingMark(mark, i) {
    const id = `mark-${i}`;
    const node = createCarriage({ id, word: mark }, { label: `${MARK_NAMES[mark]}, put it at the end`, caption: MARK_NAMES[mark] });
    node.classList.add('carriage--mark');
    if (!this.finished) {
      const put = () => this.#change(placeMark(this.#board, mark), id, 'click');
      this.#handles.push(makeDraggable(node, { getZones: () => [this.slotEls.at(-1)], onDrop: put, onActivate: put }));
    }
    return node;
  }

  #clearWrong() {
    this.#wrong = { words: [], mark: false };
  }

  /** Applies a new board. @returns {boolean} False when nothing changed. */
  #change(next, focusId, sound) {
    if (next === this.#board || this.finished) return false;
    this.#board = next;
    this.#clearWrong(); // the old crosses no longer apply
    this.say('');
    this.#focusId = focusId;
    this.services.audio.play(sound);
    this.redraw();
    return true;
  }

  hint() {
    const result = hintFix(this.#board, this.entry);
    if (!result) {
      this.say('Everything is already right. Blow the whistle!');
      return;
    }
    this.#board = result.board;
    this.#clearWrong();
    if ('mark' in result) {
      this.spendHint(`Hint: this sentence ends with a ${MARK_NAMES[result.mark]}.`);
      return;
    }
    const word = result.board.words[result.word];
    this.spendHint(`Hint: "${word}" starts with a ${isCapital(word) ? 'capital' : 'small'} letter. It is locked.`);
  }

  whistle() {
    const result = checkFix(this.#board, this.entry);
    if (result.ok) {
      this.finish(this.firstTry ? 'first' : 'retry', this.#mistakes);
    } else if (result.reason === 'wrong') {
      this.#onWrong(result);
    }
  }

  #onWrong(result) {
    const { wrongWords, wrongMark } = result;
    if (wrongWords.length > 0) this.#mistakes.capital += 1;
    if (wrongMark) this.#mistakes.mark += 1;
    const left = this.countWrongWhistle();
    if (left === 0) {
      this.#board = solveFix(this.#board, this.entry);
      this.finish('failed', this.#mistakes);
      return;
    }
    this.#wrong = { words: wrongWords, mark: wrongMark };
    this.say(`Not yet. Look at the carriages with a cross. ${fixHelp(result, this.entry)} ${left === 1 ? '1 try' : `${left} tries`} left.`);
    const places = [...wrongWords.map((i) => `word ${i + 1}`), ...(wrongMark ? ['the end mark'] : [])];
    this.announce(`Not yet. Look at ${places.join(' and ')}.`);
    this.redraw();
  }
}
