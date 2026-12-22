import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { buildDeck } from '../../src/games/hindi-english-match/logic/deck.js';
import { LEVELS, LEVEL_IDS, MIXED, hintFor } from '../../src/games/hindi-english-match/logic/levels.js';
import { MIN_PICTURES_PER_TOPIC, pairsForTopic, validatePairs } from '../../src/games/hindi-english-match/logic/pairs.js';
import {
  PARTNER_IDS, PICTURES, canFill, faceOf, getPartner, isPictures, levelKey, readPartner, voiceOf, withPartner,
} from '../../src/games/hindi-english-match/logic/partners.js';
import { createRng } from '../../src/engine/utils/random.js';

const RAW = JSON.parse(readFileSync(new URL('../../src/games/hindi-english-match/data/pairs.json', import.meta.url), 'utf8'));
const { topics, pairs } = validatePairs(RAW);
const byId = new Map(pairs.map((p) => [p.pairId, p]));

test('English can be matched with Hindi, Marathi or pictures, in that order', () => {
  assert.deepEqual(PARTNER_IDS, ['hi', 'mr', 'pic']);
  assert.equal(getPartner('pic'), PICTURES);
  assert.equal(getPartner('pic').choice, 'Pictures');
  assert.deepEqual(PARTNER_IDS.filter(isPictures), ['pic']);
  for (const id of ['xx', '', 'constructor', '__proto__', 'toString']) assert.throws(() => getPartner(id), { code: 'UNKNOWN_PARTNER' }, id);
});

test('a picture card speaks English; a word card speaks its own language', () => {
  assert.equal(voiceOf('en'), 'en-IN');
  assert.equal(voiceOf('pic'), 'en-IN');
  assert.equal(voiceOf('hi'), 'hi-IN');
  assert.equal(voiceOf('mr'), 'mr-IN');
  assert.throws(() => voiceOf('xx'), { code: 'UNKNOWN_PARTNER' });
});

test('a pair shows its word in a language, or its picture, or nothing', () => {
  const apple = byId.get('Fruits-apple');
  assert.equal(faceOf(apple, 'hi'), 'सेब');
  assert.equal(faceOf(apple, 'pic'), '🍎');
  assert.equal(faceOf({ hi: 'अनार' }, 'pic'), null, 'a pair with no picture has none');
  assert.equal(faceOf({ image: '' }, 'pic'), null);
  assert.equal(faceOf({ image: 7 }, 'pic'), null);
  assert.equal(faceOf({ hi: 'सेब' }, 'mr'), null);
});

test('Hindi keeps the plain level id for its stars, so saves made before there was a choice still count; the others have their own', () => {
  assert.equal(levelKey('hi', 'easy'), 'easy');
  assert.equal(levelKey('mr', 'easy'), 'mr-easy');
  assert.equal(levelKey('pic', 'easy'), 'pic-easy');
  assert.equal(levelKey('pic', 'hard'), 'pic-hard');
});

test('the saved choice is read safely: anything that is not a known one means Hindi', () => {
  for (const id of PARTNER_IDS) assert.equal(readPartner({ language: id }), id);
  for (const extra of [undefined, null, {}, [], 'mr', 5, { language: 'xx' }, { language: 7 }, { language: null }, { language: 'constructor' }, { language: ['pic'] }]) {
    assert.equal(readPartner(extra), 'hi', JSON.stringify(extra));
  }
});

test('remembering the choice keeps the rest of the save, and refuses one that does not exist', () => {
  assert.deepEqual(withPartner({ learned: ['a'] }, 'pic'), { learned: ['a'], language: 'pic' });
  assert.deepEqual(withPartner(undefined, 'mr'), { language: 'mr' });
  assert.deepEqual(withPartner('not an object', 'hi'), { language: 'hi' });
  const before = { language: 'hi' };
  assert.deepEqual(withPartner(before, 'pic'), { language: 'pic' });
  assert.deepEqual(before, { language: 'hi' }, 'the old save is not changed');
  assert.throws(() => withPartner({}, 'xx'), { code: 'UNKNOWN_PARTNER' });
});

// ---- a deck with pictures --------------------------------------------------

test('a picture deck has one picture and one English card for each pair, and the picture card says the English word', () => {
  const deck = buildDeck(pairsForTopic(pairs, 'Animals', MIXED, 'pic'), 8, createRng(3), { partner: 'pic' });
  assert.equal(deck.length, 16);
  for (const card of deck) {
    const pair = byId.get(card.pairId);
    assert.equal(card.text, card.lang === 'en' ? pair.en : pair.image);
    assert.equal(card.spoken, pair.en, 'what a tap says is the English word, whichever card');
    assert.equal(card.image, '', 'no small picture under a word, which would give the answer away');
  }
  assert.equal(deck.filter((c) => c.lang === 'pic').length, 8);
  assert.equal(deck.filter((c) => c.lang === 'en').length, 8);
});

test('no picture round ever deals two cards with the same picture, however the cards are dealt', () => {
  // 🌸 is both Pink and Flower, and ⭐ both Golden and Star, so a mixed round could otherwise deal twins.
  const twins = ['Colours-pink', 'Nature-flower', 'Colours-golden', 'Nature-star'].map((id) => byId.get(id));
  assert.equal(faceOf(twins[0], 'pic'), faceOf(twins[1], 'pic'));
  assert.equal(faceOf(twins[2], 'pic'), faceOf(twins[3], 'pic'));
  for (let seed = 1; seed <= 200; seed++) {
    const deck = buildDeck(pairsForTopic(pairs, MIXED, MIXED, 'pic'), 10, createRng(seed), { partner: 'pic', preferSimilar: seed % 2 === 0 });
    const pictures = deck.filter((c) => c.lang === 'pic').map((c) => c.text);
    assert.equal(new Set(pictures).size, 10, `seed ${seed}: ${pictures.join(' ')}`);
  }
});

test('a round that would need more different pictures than there are is refused, saying how many there are', () => {
  const food = pairsForTopic(pairs, 'Food', MIXED, 'pic');
  assert.equal(food.length, 6);
  assert.throws(() => buildDeck(food, 8, createRng(1), { partner: 'pic' }), (e) => e.code === 'NOT_ENOUGH_PAIRS' && e.context.available === 6 && e.context.partner === 'pic');
  const twins = [byId.get('Colours-pink'), byId.get('Nature-flower')];
  assert.throws(() => buildDeck(twins, 2, createRng(1), { partner: 'pic' }), (e) => e.context.available === 1, 'the same picture counts once');
});

test('topics fill a level with pictures only when they have enough different ones: all of them fill Easy', () => {
  const filled = (pairCount) => topics.filter((topic) => canFill(pairsForTopic(pairs, topic, MIXED, 'pic'), 'pic', pairCount));
  assert.deepEqual(filled(LEVELS.easy.pairs), topics);
  assert.equal(canFill([byId.get('Colours-pink'), byId.get('Nature-flower')], 'pic', 2), false, 'two words with one picture fill one place, not two');
  assert.deepEqual(topics.filter((t) => !filled(LEVELS.medium.pairs).includes(t)), ['Food', 'Home']);
  assert.deepEqual(filled(LEVELS.hard.pairs), ['Fruits', 'Animals', 'Colours', 'Numbers', 'Nature']);
  for (const topic of topics) {
    for (const partner of ['hi', 'mr']) assert.ok(canFill(pairsForTopic(pairs, topic, MIXED, partner), partner, LEVELS.hard.pairs), `${topic} in ${partner}`);
  }
});

test('validatePairs refuses a topic with too few different pictures to be played with pictures', () => {
  const data = structuredClone(RAW);
  const food = data.pairs.filter((p) => p.topic === 'Food' && p.image);
  assert.equal(food.length, MIN_PICTURES_PER_TOPIC);
  food[0].image = food[1].image;
  assert.throws(() => validatePairs(data), (e) => e.code === 'INVALID_DATA' && e.context.field === 'topics["Food"]' && /at least 6 different pictures/.test(e.message));
});

test('the line under each level says what it gives: with pictures, just the pairs, and two colours on Easy', () => {
  assert.deepEqual(LEVEL_IDS.map((id) => hintFor(id, 'hi')), LEVEL_IDS.map((id) => LEVELS[id].blurb));
  assert.deepEqual(LEVEL_IDS.map((id) => hintFor(id, 'mr')), LEVEL_IDS.map((id) => LEVELS[id].blurb));
  assert.deepEqual(LEVEL_IDS.map((id) => hintFor(id, 'pic')), ['6 pairs, two colours', '8 pairs', '10 pairs']);
  assert.throws(() => hintFor('x', 'pic'), { code: 'UNKNOWN_LEVEL' });
});
