import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  FIX_MISTAKES, MARKS, answerFor, checkFix, fixHelp, hintFix, isCapital, makePuzzle, placeMark, setCapital, solveFix, toggleCapital,
} from '../../src/games/sentence-train/logic/fix.js';
import { validateSentences, sentenceText } from '../../src/games/sentence-train/logic/sentences.js';
import { LEVEL_IDS, starsKey } from '../../src/games/sentence-train/logic/levels.js';
import { mistakeTotals } from '../../src/games/sentence-train/logic/scoring.js';
import { createRng } from '../../src/engine/utils/random.js';

const data = validateSentences(JSON.parse(readFileSync(new URL('../../src/games/sentence-train/data/sentences.json', import.meta.url), 'utf8')));
const entry = (words) => ({ id: 'x', level: 'easy', words: words.split(' ') });
const MIA = entry('Mia and I ride bikes.');

test('the answer is the sentence with its end mark taken off', () => {
  assert.deepEqual(answerFor(MIA), { words: ['Mia', 'and', 'I', 'ride', 'bikes'], mark: '.' });
  assert.equal(answerFor(entry('Where is my hat?')).mark, '?');
});

test('a capital or small first letter', () => {
  assert.equal(setCapital('mia', true), 'Mia');
  assert.equal(setCapital('I', false), 'i');
  assert.ok(isCapital('Wow,'));
  assert.ok(!isCapital('cake'));
});

for (const levelId of LEVEL_IDS) {
  test(`${levelId}: every sentence becomes a puzzle that is wrong, and putting it right gives the sentence back`, () => {
    for (const sentence of data.sentences.filter((s) => s.level === levelId)) {
      const answer = answerFor(sentence);
      for (let seed = 1; seed <= 10; seed++) {
        const board = makePuzzle(sentence, levelId, createRng(seed));
        assert.equal(board.mark, null, 'no end mark yet');
        assert.equal(board.words.length, answer.words.length);
        assert.deepEqual(board.words.map((w) => w.toLowerCase()), answer.words.map((w) => w.toLowerCase()), 'the same words in the same order');
        assert.ok(!isCapital(board.words[0]), 'the first word starts small, so there is always something to fix');
        const extra = board.words.filter((w, i) => isCapital(w) && !isCapital(answer.words[i]));
        assert.equal(extra.length, levelId === 'hard' ? 1 : 0, `${sentenceText(sentence)}: ${board.words}`);
        const solved = solveFix(board, sentence);
        assert.deepEqual(checkFix(solved, sentence), { ok: true });
        assert.equal(`${solved.words.join(' ')}${solved.mark}`, sentenceText(sentence));
      }
    }
  });
}

test('names and "I" in the middle are made small, to be fixed', () => {
  assert.deepEqual(makePuzzle(MIA, 'easy', createRng(1)).words, ['mia', 'and', 'i', 'ride', 'bikes']);
});

test('tapping a word changes its first letter and leaves the old board as it was', () => {
  const board = makePuzzle(MIA, 'easy', createRng(1));
  const next = toggleCapital(board, 0);
  assert.equal(next.words[0], 'Mia');
  assert.equal(board.words[0], 'mia', 'the old board is untouched');
  assert.equal(toggleCapital(next, 0).words[0], 'mia');
  assert.equal(toggleCapital(board, 9), board);
  assert.equal(toggleCapital(board, -1), board);
});

test('the end mark is chosen, changed and taken off', () => {
  const board = makePuzzle(MIA, 'easy', createRng(1));
  const dot = placeMark(board, '.');
  assert.equal(dot.mark, '.');
  assert.equal(placeMark(dot, '.'), dot, 'the same mark again changes nothing');
  assert.equal(placeMark(dot, '?').mark, '?');
  assert.equal(placeMark(dot, null).mark, null);
  assert.deepEqual([...MARKS], ['.', '?', '!']);
});

test('the whistle is wrong until every capital and the mark are right', () => {
  let board = makePuzzle(MIA, 'easy', createRng(1));
  assert.deepEqual(checkFix(board, MIA), { ok: false, reason: 'incomplete' });
  board = placeMark(board, '?');
  assert.deepEqual(checkFix(board, MIA), { ok: false, reason: 'wrong', wrongWords: [0, 2], wrongMark: true });
  board = toggleCapital(toggleCapital(placeMark(board, '.'), 0), 2);
  assert.deepEqual(checkFix(board, MIA), { ok: true });
  assert.deepEqual(checkFix(toggleCapital(board, 3), MIA), { ok: false, reason: 'wrong', wrongWords: [3], wrongMark: false });
});

test('the help says what to look at without giving away the mark', () => {
  assert.match(fixHelp({ wrongWords: [0, 2], wrongMark: false }, MIA), /^A sentence starts with a capital letter\.$/);
  assert.equal(fixHelp({ wrongWords: [2], wrongMark: false }, MIA), 'The word "I" is always a capital letter.');
  assert.equal(fixHelp({ wrongWords: [2], wrongMark: false }, entry('We see Ben ride.')), 'A name starts with a capital letter.');
  assert.equal(fixHelp({ wrongWords: [3], wrongMark: false }, MIA), 'Only the first word, names and "I" start with a capital letter.');
  const mark = fixHelp({ wrongWords: [], wrongMark: true }, entry('Is it big?'));
  assert.match(mark, /Choose the end mark/);
  assert.doesNotMatch(mark, /question mark/);
});

test('a hint puts the first wrong thing right and locks it, words before the mark', () => {
  let board = makePuzzle(MIA, 'easy', createRng(1));
  let hint = hintFix(board, MIA);
  assert.equal(hint.word, 0);
  board = hint.board;
  assert.equal(board.words[0], 'Mia');
  assert.equal(toggleCapital(board, 0), board, 'a locked word cannot be changed');
  hint = hintFix(board, MIA);
  assert.equal(hint.word, 2);
  board = hint.board;
  hint = hintFix(board, MIA);
  assert.equal(hint.mark, '.');
  board = hint.board;
  assert.equal(placeMark(board, '?'), board, 'a locked mark cannot be changed');
  assert.deepEqual(checkFix(board, MIA), { ok: true });
  assert.equal(hintFix(board, MIA), null);
});

test('the stars and the mistakes of fixing are kept apart from building', () => {
  assert.equal(starsKey('build', 'easy'), 'easy');
  assert.equal(starsKey('fix', 'easy'), 'fix-easy');
  assert.deepEqual(mistakeTotals([{ mistakes: { capital: 1, mark: 0 } }, { mistakes: { capital: 2, mark: 1 } }], FIX_MISTAKES), { capital: 3, mark: 1 });
});
