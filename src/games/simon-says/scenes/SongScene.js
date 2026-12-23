import { SimonScene } from './SimonScene.js';
import { el } from '../../../engine/utils/dom.js';
import { sleep } from '../../../engine/utils/timer.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { getLevel } from '../logic/levels.js';
import { playbackTimings } from '../logic/timings.js';
import { playSequence } from '../logic/sequencePlayer.js';
import { SONG_PADS, TWINKLE } from '../logic/song.js';
import { SongLesson } from '../logic/songLesson.js';

/** A pad the child taps stays lit this long. */
const TAP_FLASH_SECONDS = 0.25;
/** A moment before a line plays, and a breath between two lines when the whole song plays. */
const READY_MS = 600;
const LINE_GAP_MS = 300;

const HELP_NOTES = {
  glow: 'The pad with the ring plays the next note. Keys 1-6 work too.',
  cards: 'Follow the note cards. Keys 1-6 work too.',
  memory: 'Play it from memory. A wrong note shows you the right pad. Keys 1-6 work too.',
};

/**
 * Learn a song: "Twinkle, Twinkle", one line at a time. Each line is played for the child, then the child plays it. The level decides how much help they
 * get (`songHelp` in the levels). A wrong note costs nothing, there is no clock and no score: this is practice.
 */
export class SongScene extends SimonScene {
  #level = null;
  #lesson = new SongLesson(TWINKLE);
  #pads = null;
  #countEl = null;
  #wordsEl = null;
  #statusEl = null;
  #cardsEl = null;
  #listenButton = null;
  #nextButton = null;
  /** Cancels whatever is playing. */
  #abort = new AbortController();
  /** @type {'line'|'song'|null} What the game is playing now; taps are ignored meanwhile. */
  #playing = null;
  /** The line shown while the whole song plays (null: the line being learned). */
  #songLine = null;
  /** The card whose note is sounding. */
  #sounding = null;
  /** The child played a wrong pad and not yet the right one: the ring shows which that is. */
  #stumbled = false;
  #flash = new Map();
  #offs = [];
  #left = false;

  /** @param {{ levelId: 'easy'|'medium'|'hard' }} params */
  enter({ levelId }) {
    const { services } = this;
    this.#level = getLevel(levelId);
    const hud = createHud({ homeHref: services.game.homeHref, title: 'Learn a song', onSettings: () => services.openSettings() });
    this.#pads = this.createPads({ pads: SONG_PADS, onPress: (id) => this.#press(id) });
    this.#countEl = el('p', { class: 'song__count' });
    this.#wordsEl = el('p', { class: 'song__words' });
    this.#statusEl = el('p', { class: 'simon__status', attrs: { role: 'status' } });
    this.#cardsEl = el('ol', { class: 'song__notes', attrs: { 'aria-label': 'Notes of this line' } });
    this.#listenButton = createButton({ label: 'Listen', icon: '▶', onClick: () => this.#listen() });
    this.#nextButton = createButton({ label: 'Next line', icon: '➡', variant: 'primary', onClick: () => this.#next() });

    this.ui.append(hud.el, this.layout({
      display: el('div', { class: 'simon__display' }, this.#countEl, this.#wordsEl, this.#statusEl),
      cards: this.#cardsEl,
      pads: this.#pads,
      controls: el('div', { class: 'simon__controls song__controls' }, this.#listenButton, this.#nextButton, createButton({ label: 'Menu', onClick: () => this.routes.menu() })),
      note: el('p', { class: 'simon__note', text: HELP_NOTES[this.#level.songHelp] }),
    }));

    this.#offs.push(
      services.input.on('key', (event) => {
        const pad = SONG_PADS.find((p) => p.key === event.key);
        if (pad) this.#press(pad.id);
      }),
      // A hidden tab would play to nobody: stop, and the child can ask to hear it again.
      services.input.on('visibility', ({ hidden }) => {
        if (!hidden || !this.#playing) return;
        this.#silence();
        this.#say('Stopped. Tap Listen to hear it again.');
        this.#refresh();
      }),
    );
    this.#demo();
  }

  exit() {
    this.#left = true;
    this.#abort.abort();
    for (const off of this.#offs) off();
    this.#offs = [];
    this.#pads?.dispose?.();
  }

  /**
   * Puts the screen's parts together. The 3D game overrides this to put the picture of the pads on top and everything else in a panel.
   * @param {{ display: HTMLElement, cards: HTMLElement, pads: { el: HTMLElement }, controls: HTMLElement, note: HTMLElement }} parts
   * @returns {HTMLElement} The `main` element.
   */
  layout({ display, cards, pads, controls, note }) {
    return el('div', { class: 'simon song' }, display, cards, pads.el, controls, note);
  }

  update(dt) {
    this.#pads.tick?.(dt);
    for (const [padId, left] of this.#flash) {
      if (left - dt <= 0) { this.#flash.delete(padId); this.#pads.light(padId, false); } else this.#flash.set(padId, left - dt);
    }
  }

  render() {
    this.#pads?.draw?.();
  }

  // ------------------------------------------------------------ playing

  /** The Listen button: the line again (to play it again too), or the whole song once it is learned. */
  async #listen() {
    if (this.#playing) return;
    if (this.#lesson.finished) {
      if (await this.#play('song', TWINKLE)) this.#say('That was your song. Well done!');
      return;
    }
    this.#lesson.again();
    this.#stumbled = false;
    await this.#demo();
  }

  /** The Next line button; once the song is learned it starts the lesson over. */
  async #next() {
    if (this.#lesson.finished) this.#lesson.restart();
    else if (this.#playing || !this.#lesson.nextLine()) return;
    this.#stumbled = false;
    await this.#demo();
  }

  /** Plays the line being learned, then it is the child's turn. */
  async #demo() {
    this.#say('Watch and listen…');
    if (await this.#play('line', [this.#lesson.line])) {
      this.#say(this.#turnMessage());
    }
  }

  /**
   * Plays lines one after another, lighting the pads and marking each note's card.
   * @param {'line'|'song'} kind
   * @param {readonly import('../logic/song.js').SongLine[]} lines
   * @returns {Promise<boolean>} False if it was cut short (something else started, or the child left or hid the tab).
   */
  async #play(kind, lines) {
    this.#silence();
    const abort = new AbortController();
    this.#abort = abort;
    this.#playing = kind;
    const { noteMs, gapMs } = playbackTimings(this.#level.noteMs, 0);
    if (kind === 'song') this.#say('Here is your song!');
    this.#refresh();
    try {
      await sleep(READY_MS, abort.signal);
      for (const [n, line] of lines.entries()) {
        if (kind === 'song') {
          if (n > 0) await sleep(LINE_GAP_MS, abort.signal);
          this.#songLine = n;
          this.#refresh();
        }
        let index = -1;
        const played = await playSequence({
          sequence: line.pads, beats: line.beats, noteMs, gapMs, signal: abort.signal, sleep,
          light: (id, on) => {
            // A cancelled line must not touch the pads: `#silence` has put them out, and something else may be playing already.
            if (abort.signal.aborted) return;
            this.#pads.light(id, on);
            if (on) index += 1;
            this.#markSounding(on ? index : null);
          },
          tone: (id, ms) => this.services.audio.playTone(SONG_PADS[id].freqHz, ms),
        });
        if (!played) return false;
      }
      return true;
    } catch (error) {
      if (error?.code === 'ABORTED') return false;
      throw error;
    } finally {
      // Only if this is still the current playback: a newer one has its own state to keep.
      if (this.#abort === abort && !this.#left) {
        this.#playing = null;
        this.#songLine = null;
        this.#sounding = null;
        this.#refresh();
      }
    }
  }

  /** Stops whatever is playing and puts every pad out. */
  #silence() {
    this.#abort.abort();
    this.#playing = null;
    this.#songLine = null;
    this.#sounding = null;
    for (const pad of SONG_PADS) this.#pads.light(pad.id, false);
  }

  // -------------------------------------------------------------- input

  #press(padId) {
    if (this.#playing) return; // taps are ignored while the game plays, not queued
    const pad = SONG_PADS[padId];
    this.services.audio.playTone(pad.freqHz, 300);
    this.#pads.light(padId, true);
    this.#flash.set(padId, TAP_FLASH_SECONDS);

    const wanted = this.#lesson.expected;
    const result = this.#lesson.press(padId);
    if (result === 'ignored') return; // the line is played: the pads are just for music now
    this.#stumbled = result === 'wrong';
    if (result === 'wrong') this.#say(`That was ${pad.note}. Try ${SONG_PADS[wanted].note}: the pad with the ring.`);
    else if (result === 'ok') this.#say(this.#turnMessage());
    else if (this.#lesson.finished) this.#say('You learned the whole song! Tap Play the song.');
    else this.#say(`You played line ${this.#lesson.lineIndex + 1}! Tap Next line.`);
    this.#refresh();
  }

  // ------------------------------------------------------------ display

  /** What to tell the child when it is their turn. @returns {string} */
  #turnMessage() {
    if (this.#level.songHelp === 'glow') {
      const next = SONG_PADS[this.#lesson.expected];
      return `Your turn. Next: ${next.note}, the ${next.name.toLowerCase()} pad.`;
    }
    return this.#level.songHelp === 'memory' ? 'Your turn: play it from memory.' : 'Your turn: follow the note cards.';
  }

  /** Sets the status line (only when it changes, so it is not read out again and again). */
  #say(text) {
    if (this.#statusEl.textContent !== text) this.#statusEl.textContent = text;
  }

  #markSounding(index) {
    this.#sounding = index;
    [...this.#cardsEl.children].forEach((card, i) => card.classList.toggle('is-sounding', i === index));
  }

  #refresh() {
    const lesson = this.#lesson;
    this.#pads.setEnabled(!this.#playing);
    const index = this.#songLine ?? lesson.lineIndex;
    const line = TWINKLE[index];
    this.#countEl.textContent = `Line ${index + 1} of ${lesson.lineCount}`;
    this.#wordsEl.textContent = line.words;
    this.#renderCards(line);

    const ring = !this.#playing && (this.#level.songHelp === 'glow' || this.#stumbled);
    this.#pads.hint(ring ? lesson.expected : null);

    this.#relabel(this.#listenButton, '▶', lesson.finished ? 'Play the song' : 'Listen');
    this.#listenButton.setAttribute('aria-disabled', String(Boolean(this.#playing)));
    this.#relabel(this.#nextButton, lesson.finished ? '↺' : '➡', lesson.finished ? 'Start again' : 'Next line');
    // "Start again" also stops the song that is playing, so it stays usable.
    this.#nextButton.setAttribute('aria-disabled', String(!lesson.finished && (!lesson.learned || Boolean(this.#playing))));
  }

  #renderCards(line) {
    // While the whole song plays every card is shown; otherwise only the notes played so far are filled in.
    const played = this.#songLine === null ? this.#lesson.played : line.pads.length;
    this.#cardsEl.replaceChildren(...line.pads.map((padId, i) => {
      const pad = SONG_PADS[padId];
      const done = i < played;
      const hidden = this.#level.songHelp === 'memory' && !done;
      const next = !done && !this.#playing && i === played;
      const classes = ['song__note', done && 'is-played', next && 'is-next', this.#sounding === i && 'is-sounding'].filter(Boolean).join(' ');
      return el('li', {
        class: classes,
        style: hidden ? {} : { '--pad': pad.color },
        attrs: { 'aria-label': `Note ${i + 1}: ${hidden ? 'hidden' : `${pad.note}, ${pad.name} pad`}${done ? ', played' : ''}` },
      },
      el('span', { class: 'song__letter', text: hidden ? '?' : pad.note, attrs: { 'aria-hidden': 'true' } }),
      el('span', { class: 'song__num', text: hidden ? '' : pad.key, attrs: { 'aria-hidden': 'true' } }));
    }));
  }

  /** Changes a button made by `createButton` with an icon and a label. */
  #relabel(button, icon, label) {
    button.firstElementChild.textContent = icon;
    button.lastElementChild.textContent = label;
  }
}
