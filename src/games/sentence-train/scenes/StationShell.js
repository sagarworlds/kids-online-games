import { TrainScene } from './TrainScene.js';
import { el } from '../../../engine/utils/dom.js';
import { GameError } from '../../../engine/utils/errors.js';
import { createButton, setDisabled } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { prefersReducedMotion } from '../../../engine/utils/motion.js';
import { getLevel, MAX_RETRIES } from '../logic/levels.js';
import { sentenceText } from '../logic/sentences.js';

/** If the animation never reports it has finished (a hidden tab, say), carry on after this long. */
const LEAVE_FALLBACK_MS = 2600;

/**
 * What the two station screens share: the engine and a train of slots, the siding, Whistle and Hint, the messages, the train leaving and the
 * "Next sentence" button. A mode says what goes in the slots and on the siding and what Whistle and Hint do, by overriding the methods
 * marked "for a mode"; it must not reach into the page any other way.
 */
export class StationShell extends TrainScene {
  #level = null;
  #entry = null;
  #hintsLeft = 0;
  #wrongWhistles = 0;
  #finished = false;
  #reduced = false;
  /** This sentence's result, handed to the next scene when the train has gone. */
  #pending = null;

  // DOM
  #hud = null;
  #trainEl = null;
  #slotEls = [];
  #sidingEl = null;
  #whistleButton = null;
  #hintButton = null;
  #statusEl = null;
  #noteEl = null;
  #afterEl = null;
  #announcer = null;
  #view = null;

  /** @param {import('./TrainScene.js').Round} round */
  enter(round) {
    const { services } = this;
    this.round = round;
    this.#level = getLevel(round.levelId);
    this.#entry = round.entries[round.index];
    if (!this.#entry) throw new GameError('NO_SENTENCE', `Round has no sentence number ${round.index}`, { index: round.index });
    this.#hintsLeft = round.hintsLeft;
    this.#reduced = prefersReducedMotion();
    this.setUp();

    services.audio.registerSound('whistle', [{ f: 1250, ms: 140, type: 'triangle', volume: 0.12 }, { f: 1600, ms: 360, type: 'triangle', volume: 0.12 }]);
    services.audio.registerSound('chug', [
      { f: 110, ms: 80, type: 'square', volume: 0.06 }, { f: 90, ms: 120, type: 'square', volume: 0.06 },
      { f: 110, ms: 80, type: 'square', volume: 0.06 }, { f: 90, ms: 120, type: 'square', volume: 0.06 },
    ]);
    this.#buildDom();
    this.redraw();
  }

  exit() {
    this.releaseControls();
    this.services.speech.cancel();
    this.#view?.dispose?.();
  }

  // ------------------------------------------------------------------ for a mode

  /** Makes the mode's own state for the sentence (`this.entry`), before the page is built. */
  setUp() {}

  /** @returns {number} How many places the train has. */
  get slotCount() {
    throw new GameError('NOT_IMPLEMENTED', 'A station mode says how many places its train has');
  }

  /** @returns {string} The line above the train that says what to do. */
  get helpText() {
    return '';
  }

  /** @returns {string} Extra class names for the screen's main element, for a mode that is laid out differently. */
  get stationClass() {
    return '';
  }

  /** @returns {string} The siding's name, shown above it. */
  get sidingName() {
    return 'Siding';
  }

  /** @returns {string} How the 3D picture is named to a screen reader. */
  get pictureName() {
    return `3D toy train yard: the engine and a place for each of the ${this.slotCount} words of the sentence. The carriages and the places are also on the page.`;
  }

  /** Draws the slots and the siding from the mode's state, then calls `showPicture` and `showButtons`. */
  redraw() {}

  /** Frees whatever `redraw` wired up (drag handlers). Called when the screen goes. */
  releaseControls() {}

  /** The Whistle button was pressed. */
  whistle() {}

  /** The Hint button was pressed while the sentence is still open. */
  hint() {}

  // ------------------------------------------------------------------ what a mode may use

  /** @returns {import('../logic/sentences.js').SentenceEntry} */
  get entry() {
    return this.#entry;
  }

  /** @returns {Readonly<import('../logic/levels.js').LevelConfig>} */
  get level() {
    return this.#level;
  }

  /** @returns {boolean} The sentence is over; nothing may change any more. */
  get finished() {
    return this.#finished;
  }

  /** @returns {HTMLElement[]} The places on the train, in order. */
  get slotEls() {
    return this.#slotEls;
  }

  /** @returns {HTMLElement} */
  get sidingEl() {
    return this.#sidingEl;
  }

  /** @returns {boolean} No wrong whistle has been blown for this sentence. */
  get firstTry() {
    return this.#wrongWhistles === 0;
  }

  /** Tells a screen reader something that the page shows in another way. @param {string} text */
  announce(text) {
    this.#announcer.textContent = text;
  }

  /** The message under the buttons. @param {string} text */
  say(text) {
    this.#statusEl.textContent = text;
  }

  /**
   * Shows the picture of the track (3D) what is on the train.
   * @param {{ words: readonly (string|null)[], locked: readonly boolean[], wrong: number|readonly number[] }} state
   */
  showPicture(state) {
    this.#view?.show?.(state);
  }

  /** @param {{ full: boolean, note: string }} state `full`: the whistle works; `note` says what is missing. */
  showButtons({ full, note }) {
    setDisabled(this.#whistleButton, !full || this.#finished);
    setDisabled(this.#hintButton, this.#hintsLeft === 0 || this.#finished);
    this.#noteEl.textContent = this.#finished || full ? '' : note;
  }

  /** @returns {boolean} True when a hint may be used: the mode then uses it with `spendHint`. */
  get canHint() {
    return this.#hintsLeft > 0 && !this.#finished;
  }

  /** Takes one of the round's hints, says what it did, and shows it. @param {string} text */
  spendHint(text) {
    this.#hintsLeft -= 1;
    this.#hud.setStat('hints', this.#hintsLeft);
    this.#hintButton.querySelector('span:last-child').textContent = `Hint (${this.#hintsLeft})`;
    this.services.audio.play('ding');
    this.say(text);
    this.announce(text);
    this.redraw();
  }

  /**
   * Counts a wrong whistle.
   * @returns {number} How many tries are left (0 when the answer must now be shown).
   */
  countWrongWhistle() {
    this.#wrongWhistles += 1;
    this.services.audio.play('boop');
    return Math.max(0, MAX_RETRIES - this.#wrongWhistles + 1);
  }

  /**
   * The train leaves the station (right, or after the answer was shown) and the sentence is read out.
   * @param {import('../logic/scoring.js').SentenceStatus} status
   * @param {import('./TrainScene.js').MistakeCounts} mistakes
   */
  finish(status, mistakes) {
    const { services } = this;
    const text = sentenceText(this.#entry);
    this.#finished = true;
    this.redraw();
    this.#pending = { id: this.#entry.id, text, status, mistakes: { ...mistakes } };
    if (status === 'failed') this.say(`Here is the sentence: ${text}`);
    else this.say(text);
    services.audio.play('whistle');
    services.audio.play('chug');
    services.speech.speak(text);
    this.announce(`${status === 'failed' ? 'The answer is' : 'All aboard!'} ${text}`);

    let done = false;
    const afterLeave = () => {
      if (done) return;
      done = true;
      this.#offerNext();
    };
    if (this.#reduced) {
      afterLeave();
      return;
    }
    this.#view?.leave?.();
    this.#trainEl.classList.add('is-leaving');
    this.#trainEl.addEventListener('animationend', afterLeave, { once: true });
    setTimeout(afterLeave, LEAVE_FALLBACK_MS);
  }

  // ------------------------------------------------------------------ the page

  /**
   * Makes the picture of the track that goes with the slots, or nothing. The 3D station overrides this. It is given the page's slot elements (which stay in the
   * page: the carriages are dragged, tapped and moved with the keys there), their container and the picture's name. What it makes may offer
   * `show({ words, locked, wrong })` (told what is in each slot), `leave()` (told the train is leaving), `tick(dt)`, `draw()` and `dispose()`.
   * @param {{ slots: HTMLElement[], train: HTMLElement, name: string }} options
   * @returns {object|null}
   */
  createView(options) {
    return null;
  }

  /**
   * Puts the screen's parts together. The default is the flat station: the picture hint and help, the yard with the train, the siding, the buttons and the notes.
   * The 3D station overrides this to put its picture of the track on top and the rest in a panel.
   * @param {{
   *   top: HTMLElement, yard: HTMLElement, train: HTMLElement, siding: HTMLElement, actions: HTMLElement, note: HTMLElement, status: HTMLElement,
   *   after: HTMLElement, announcer: HTMLElement, view: object|null
   * }} parts
   * @returns {HTMLElement} The `main` element.
   */
  layout({ top, yard, siding, actions, note, status, after, announcer }) {
    return el('div', { class: `station ${this.stationClass}`.trim() }, top, yard, siding, actions, note, status, after, announcer);
  }

  /** @param {number} dt Seconds since the last frame. */
  update(dt) {
    this.#view?.tick?.(dt);
  }

  render() {
    this.#view?.draw?.();
  }

  #buildDom() {
    const { services, round } = this;
    this.#hud = createHud({
      homeHref: services.game.homeHref, title: services.game.title,
      stats: [{ id: 'sentence', label: 'Sentence' }, { id: 'hints', label: 'Hints' }],
      onSettings: () => services.openSettings(),
    });
    this.#hud.setStat('sentence', `${round.index + 1}/${round.entries.length}`);
    this.#hud.setStat('hints', this.#hintsLeft);

    const count = this.slotCount;
    this.#slotEls = Array.from({ length: count }, (_, i) => el('div', { class: 'slot', data: { slot: String(i) }, attrs: { role: 'group', 'aria-label': `Slot ${i + 1} of ${count}` } }));
    const engine = el('div', { class: 'engine', attrs: { role: 'img', 'aria-label': 'The engine' } }, el('span', { text: '🚂', attrs: { 'aria-hidden': 'true' } }));
    this.#trainEl = el('div', { class: 'train' }, engine, ...this.#slotEls);
    this.#sidingEl = el('div', { class: 'siding', attrs: { role: 'group', 'aria-label': `${this.sidingName}: carriages waiting` } });

    this.#whistleButton = createButton({ label: 'Whistle', icon: '📣', variant: 'primary', big: true, onClick: () => { if (!this.#finished) this.whistle(); } });
    this.#hintButton = createButton({ label: `Hint (${this.#hintsLeft})`, icon: '💡', onClick: () => { if (this.canHint) this.hint(); } });
    this.#statusEl = el('p', { class: 'station__status', attrs: { role: 'status' } });
    this.#noteEl = el('p', { class: 'station__note' });
    this.#afterEl = el('div', { class: 'station__after' });
    this.#announcer = el('div', { class: 'sr-only', attrs: { 'aria-live': 'polite' } });

    const picture = this.#entry.emoji
      ? el('div', { class: 'station__picture', attrs: { role: 'img', 'aria-label': 'Picture hint' } }, el('span', { text: this.#entry.emoji, attrs: { 'aria-hidden': 'true' } }))
      : null;
    // The yard holds the train in the flat station; a 3D picture takes the train (the slots over its track) out of it, and gives it back if 3D stops.
    const yard = el('div', { class: 'station__yard' }, this.#trainEl);
    this.#view = this.createView({ slots: this.#slotEls, train: this.#trainEl, name: this.pictureName });
    this.ui.append(this.#hud.el, this.layout({
      top: el('div', { class: 'station__top' }, picture, el('p', { class: 'station__help', text: this.helpText })),
      yard, train: this.#trainEl,
      siding: el('section', { class: 'siding-wrap', attrs: { 'aria-label': this.sidingName } }, el('h2', { class: 'station__heading', text: this.sidingName }), this.#sidingEl),
      actions: el('div', { class: 'station__actions' }, this.#whistleButton, this.#hintButton),
      note: this.#noteEl, status: this.#statusEl, after: this.#afterEl, announcer: this.#announcer, view: this.#view,
    }));
  }

  #offerNext() {
    const last = this.round.index + 1 >= this.round.entries.length;
    const next = createButton({
      label: last ? 'See results' : 'Next sentence', icon: '▶', variant: 'primary', big: true,
      onClick: () => {
        const round = { ...this.round, index: this.round.index + 1, results: [...this.round.results, this.#pending], hintsLeft: this.#hintsLeft };
        if (last) this.routes.results(round);
        else this.routes.play(round);
      },
    });
    this.#afterEl.append(next);
    next.focus();
  }
}
