import { PADS } from './pads.js';
import { GameError } from '../../../engine/utils/errors.js';

/**
 * The song "Learn a song" teaches, and the pads it is played on. The tune is an old French folk tune and the words are Jane Taylor's (1806), so both are free
 * to use.
 */

/** The notes the tune needs, low to high (in hertz, from middle C). */
const SCALE_HZ = Object.freeze({ C: 261.63, D: 293.66, E: 329.63, F: 349.23, G: 392.0, A: 440.0 });

/**
 * The six pads as a little scale: pad 1 is the lowest note. Each keeps the classic pads' colour, shape and number, so only its note is new to the child.
 * @type {readonly (import('./pads.js').Pad & { note: string })[]}
 */
export const SONG_PADS = Object.freeze(Object.entries(SCALE_HZ).map(([note, freqHz], i) => Object.freeze({ ...PADS[i], note, freqHz })));

/**
 * @typedef {{ words: string, pads: readonly number[], beats: readonly number[] }} SongLine
 * `pads` are the pad ids to play, in order; `beats[i]` is how long note `i` lasts.
 */

/**
 * @param {string} words
 * @param {string} notes Note letters separated by spaces.
 * @returns {Readonly<SongLine>}
 * @throws {GameError} 'UNKNOWN_NOTE' for a note no pad plays.
 */
function line(words, notes) {
  const pads = notes.split(' ').map((note) => {
    const pad = SONG_PADS.find((p) => p.note === note);
    if (!pad) throw new GameError('UNKNOWN_NOTE', `No pad plays the note "${note}"`, { note });
    return pad.id;
  });
  // The last note of every line is held twice as long, which is what makes the tune sound like itself.
  const beats = pads.map((_, i) => (i === pads.length - 1 ? 2 : 1));
  return Object.freeze({ words, pads: Object.freeze(pads), beats: Object.freeze(beats) });
}

/** "Twinkle, Twinkle, Little Star", one line at a time. @type {readonly SongLine[]} */
export const TWINKLE = Object.freeze([
  line('Twinkle, twinkle, little star,', 'C C G G A A G'),
  line('How I wonder what you are!', 'F F E E D D C'),
  line('Up above the world so high,', 'G G F F E E D'),
  line('Like a diamond in the sky.', 'G G F F E E D'),
  line('Twinkle, twinkle, little star,', 'C C G G A A G'),
  line('How I wonder what you are!', 'F F E E D D C'),
]);
