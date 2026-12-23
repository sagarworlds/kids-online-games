import { test } from 'node:test';
import assert from 'node:assert/strict';

import { SONG_PADS, TWINKLE } from '../../src/games/simon-says/logic/song.js';
import { SongLesson } from '../../src/games/simon-says/logic/songLesson.js';
import { playSequence } from '../../src/games/simon-says/logic/sequencePlayer.js';
import { LEVELS, LEVEL_IDS } from '../../src/games/simon-says/logic/levels.js';
import { PADS } from '../../src/games/simon-says/logic/pads.js';

const letters = (line) => line.pads.map((id) => SONG_PADS[id].note).join(' ');
/** Plays the rest of the current line and returns the last result. */
const playLine = (lesson) => {
  let result;
  while (lesson.expected !== null) result = lesson.press(lesson.expected);
  return result;
};
const wrong = (lesson) => (lesson.expected + 1) % SONG_PADS.length;

test('the song pads are a little scale on the classic pads: same colour, shape and number, with a note each', () => {
  assert.deepEqual(SONG_PADS.map((p) => p.note), ['C', 'D', 'E', 'F', 'G', 'A']);
  SONG_PADS.forEach((pad, i) => {
    assert.equal(pad.id, i, 'the pad id is its place');
    assert.deepEqual([pad.name, pad.color, pad.shape, pad.key], [PADS[i].name, PADS[i].color, PADS[i].shape, PADS[i].key]);
  });
  const pitches = SONG_PADS.map((p) => p.freqHz);
  assert.deepEqual(pitches, [...pitches].sort((a, b) => a - b), 'low to high');
  assert.ok(Math.abs(SONG_PADS[5].freqHz - 440) < 0.01, 'A is concert pitch');
});

test('"Twinkle, Twinkle" is six lines of seven notes, with the last note of each held twice as long', () => {
  assert.deepEqual(TWINKLE.map(letters), [
    'C C G G A A G', 'F F E E D D C', 'G G F F E E D', 'G G F F E E D', 'C C G G A A G', 'F F E E D D C',
  ]);
  for (const line of TWINKLE) assert.deepEqual(line.beats, [1, 1, 1, 1, 1, 1, 2]);
  assert.match(TWINKLE[0].words, /Twinkle, twinkle, little star/);
});

test('a line is learned by playing it through; a wrong note costs nothing and the same note is still next', () => {
  const lesson = new SongLesson(TWINKLE);
  assert.equal(lesson.expected, 0, 'C first');
  assert.equal(lesson.press(wrong(lesson)), 'wrong');
  assert.equal(lesson.played, 0);
  assert.equal(lesson.expected, 0);
  for (let i = 0; i < 6; i++) assert.equal(lesson.press(lesson.expected), 'ok');
  assert.equal(lesson.learned, false);
  assert.equal(lesson.press(lesson.expected), 'lineDone');
  assert.equal(lesson.learned, true);
  assert.equal(lesson.expected, null);
  assert.equal(lesson.press(0), 'ignored', 'the line is done: taps are just music');
});

test('the next line opens only once this one is learned; practising again keeps it learned', () => {
  const lesson = new SongLesson(TWINKLE);
  assert.equal(lesson.nextLine(), false, 'not learned yet');
  playLine(lesson);
  lesson.again();
  assert.equal(lesson.played, 0);
  assert.equal(lesson.learned, true, 'still learned');
  assert.equal(lesson.nextLine(), true);
  assert.equal(lesson.lineIndex, 1);
  assert.equal(lesson.learned, false);
  assert.equal(lesson.played, 0);
});

test('the song is finished after the last line, stays there, and can be started over', () => {
  const lesson = new SongLesson(TWINKLE);
  for (let line = 0; line < TWINKLE.length; line++) {
    assert.equal(lesson.finished, false, `line ${line + 1} not learned yet`);
    assert.equal(playLine(lesson), 'lineDone');
    if (line < TWINKLE.length - 1) assert.equal(lesson.nextLine(), true);
  }
  assert.equal(lesson.finished, true);
  assert.equal(lesson.nextLine(), false, 'there is no line after the last');
  assert.equal(lesson.lineIndex, TWINKLE.length - 1);
  lesson.restart();
  assert.deepEqual([lesson.lineIndex, lesson.played, lesson.learned, lesson.finished], [0, 0, false, false]);
});

test('a song must have lines, and lines must have notes', () => {
  assert.throws(() => new SongLesson([]), { code: 'BAD_SONG' });
  assert.throws(() => new SongLesson([{ words: '', pads: [], beats: [] }]), { code: 'BAD_SONG' });
});

test('playing a line holds each note for its beats', async () => {
  const heard = [];
  const slept = [];
  await playSequence({
    sequence: [0, 4, 4], beats: [1, 1, 2], noteMs: 300, gapMs: 100,
    light: () => {}, tone: (id, ms) => heard.push([id, ms]), sleep: async (ms) => { slept.push(ms); },
  });
  assert.deepEqual(heard, [[0, 300], [4, 300], [4, 600]]);
  assert.deepEqual(slept, [300, 100, 300, 100, 600, 100]);
});

test('the level sets how much help a lesson gives', () => {
  assert.deepEqual(LEVEL_IDS.map((id) => LEVELS[id].songHelp), ['glow', 'cards', 'memory']);
});
