import { StationShell } from './StationShell.js';
import { makeDraggable } from '../../../engine/ui/DragDrop.js';
import { sentenceText } from '../logic/sentences.js';
import { scramble } from '../logic/scrambler.js';
import { check } from '../logic/checker.js';
import { newBoard, place, remove, placeInFirstEmpty, nudge, hintNext, solved, sidingCarriages, slotWords, isFull } from '../logic/board.js';
import { createCarriage } from '../ui/Carriage.js';

const MISTAKE_HELP = {
  order: 'The words are not in the right order yet. Read your sentence out loud.',
  punctuation: 'Look for the capital letter at the start and the full stop or question mark at the end.',
  extra: 'One carriage does not belong in this sentence. Leave it on the siding.',
};

/** Building one sentence: drag the carriages behind the engine in the right order, then blow the whistle. */
export class StationScene extends StationShell {
  #board = null;
  #wrongIndex = -1;
  #mistakes = { order: 0, punctuation: 0, extra: 0 };
  #focusId = null;
  #handles = [];

  setUp() {
    this.#board = newBoard(scramble(this.entry, this.services.rng), this.entry.words.length);
  }

  get slotCount() {
    return this.entry.words.length;
  }

  get helpText() {
    return 'Drag the carriages behind the engine to make the sentence. You can also press Enter on a carriage.';
  }

  releaseControls() {
    this.#handles.forEach((h) => h.destroy());
    this.#handles = [];
  }

  /** Redraws the track and the siding from the board, and wires up dragging for every carriage that can move. */
  redraw() {
    this.releaseControls();
    const zones = () => [...this.slotEls, this.sidingEl];
    if (this.finished) this.#wrongIndex = -1;

    this.slotEls.forEach((slotEl, i) => {
      slotEl.replaceChildren();
      const id = this.#board.slots[i];
      slotEl.classList.toggle('is-empty', id === null);
      if (id === null) return;
      const carriage = this.#board.carriages.find((c) => c.id === id);
      const node = createCarriage(carriage, { where: 'track', position: i, locked: this.#board.locked[i], wrong: i === this.#wrongIndex });
      slotEl.append(node);
      if (!this.#board.locked[i] && !this.finished) this.#wire(node, id, zones, 'track');
    });

    this.sidingEl.replaceChildren(...sidingCarriages(this.#board).map((carriage) => {
      const node = createCarriage(carriage, { where: 'siding' });
      if (!this.finished) this.#wire(node, carriage.id, zones, 'siding');
      return node;
    }));

    this.showPicture({ words: slotWords(this.#board), locked: this.#board.locked, wrong: this.#wrongIndex });
    this.showButtons({ full: isFull(this.#board), note: 'Fill every slot, then blow the whistle.' });
    if (this.#focusId !== null) {
      this.ui.querySelector(`.carriage[data-id="${this.#focusId}"]`)?.focus();
      this.#focusId = null;
    }
  }

  /** Dragging, tapping and keyboard for one carriage. */
  #wire(node, id, zones, where) {
    this.#handles.push(makeDraggable(node, {
      getZones: zones,
      onDrop: (zone) => this.#dropOn(id, zone),
      onActivate: () => this.#change(where === 'siding' ? placeInFirstEmpty(this.#board, id) : remove(this.#board, id), id, where === 'siding' ? 'click' : 'pop'),
    }));
    if (where === 'track') {
      node.addEventListener('keydown', (event) => {
        const direction = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
        if (!direction) return;
        event.preventDefault();
        this.#change(nudge(this.#board, id, direction), id, 'click');
      });
    }
  }

  /** A carriage was dropped on a slot (place or swap) or back on the siding (remove). @returns {boolean} False to snap back. */
  #dropOn(id, zone) {
    const next = zone === this.sidingEl ? remove(this.#board, id) : place(this.#board, id, Number(zone.dataset.slot));
    return this.#change(next, id, zone === this.sidingEl ? 'pop' : 'click');
  }

  /** Applies a new board. @returns {boolean} False when the move was refused (nothing changed). */
  #change(next, id, sound) {
    if (next === this.#board || this.finished) return false;
    this.#board = next;
    this.#wrongIndex = -1; // the old "this one is wrong" marker no longer applies
    this.say('');
    this.#focusId = id;
    this.services.audio.play(sound);
    this.redraw();
    return true;
  }

  hint() {
    const result = hintNext(this.#board, this.entry);
    if (!result) {
      this.say('Every carriage is already in the right place. Blow the whistle!');
      return;
    }
    this.#board = result.board;
    this.#wrongIndex = -1;
    this.spendHint(`Hint: "${slotWords(result.board)[result.slot]}" is locked into slot ${result.slot + 1}.`);
  }

  whistle() {
    const result = check(slotWords(this.#board), this.entry);
    if (result.ok) {
      this.finish(this.firstTry ? 'first' : 'retry', this.#mistakes);
    } else if (result.reason === 'wrong') {
      this.#onWrong(result);
    }
  }

  #onWrong({ firstWrongIndex, type }) {
    this.#mistakes[type] += 1;
    const left = this.countWrongWhistle();
    if (left === 0) {
      this.#board = solved(this.#board, this.entry);
      this.finish('failed', this.#mistakes);
      return;
    }
    this.#wrongIndex = firstWrongIndex;
    this.say(`Not yet. The carriage with the cross is in the wrong place. ${MISTAKE_HELP[type]} ${left === 1 ? '1 try' : `${left} tries`} left.`);
    this.announce(`Not yet. Carriage ${firstWrongIndex + 1} is in the wrong place.`);
    this.redraw();
  }
}
