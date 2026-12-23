import { GameError } from '../../../engine/utils/errors.js';

/** @typedef {'ok'|'lineDone'|'wrong'|'ignored'} SongPress */

/**
 * Where a child is in a song lesson: which line, and how many of its notes they have played. A line is learned once they have played it through; then they
 * can move on, or play it again. A wrong note costs nothing: the same note is still next. No sound, DOM or timers here (the scene does those).
 */
export class SongLesson {
  #lines;
  #index = 0;
  #played = 0;
  #learned = false;

  /**
   * @param {readonly import('./song.js').SongLine[]} lines
   * @throws {GameError} 'BAD_SONG' for a song with no lines, or a line with no notes.
   */
  constructor(lines) {
    if (!lines.length || lines.some((l) => !l.pads.length)) throw new GameError('BAD_SONG', 'A song needs at least one line, and every line at least one note');
    this.#lines = lines;
  }

  get lineIndex() { return this.#index; }
  get lineCount() { return this.#lines.length; }
  /** @returns {Readonly<import('./song.js').SongLine>} */
  get line() { return this.#lines[this.#index]; }
  /** @returns {number} Notes of this line played in this go. */
  get played() { return this.#played; }
  /** @returns {boolean} This line has been played through at least once. */
  get learned() { return this.#learned; }
  /** @returns {boolean} Every line has been learned. */
  get finished() { return this.#learned && this.#index === this.#lines.length - 1; }
  /** @returns {number|null} The pad that plays the next note, or null when the line is complete. */
  get expected() { return this.line.pads[this.#played] ?? null; }

  /**
   * The child plays a pad. After the line is complete, taps are only music ('ignored').
   * @param {number} padId
   * @returns {SongPress}
   */
  press(padId) {
    if (this.expected === null) return 'ignored';
    if (padId !== this.expected) return 'wrong';
    this.#played += 1;
    if (this.expected !== null) return 'ok';
    this.#learned = true;
    return 'lineDone';
  }

  /** Starts this line over, to practise it again. It stays learned. */
  again() {
    this.#played = 0;
  }

  /**
   * Goes on to the next line, once this one is learned.
   * @returns {boolean} False if it did not move (not learned yet, or this is the last line).
   */
  nextLine() {
    if (!this.#learned || this.#index === this.#lines.length - 1) return false;
    this.#index += 1;
    this.#played = 0;
    this.#learned = false;
    return true;
  }

  /** Back to the first line, with nothing learned. */
  restart() {
    this.#index = 0;
    this.#played = 0;
    this.#learned = false;
  }
}
