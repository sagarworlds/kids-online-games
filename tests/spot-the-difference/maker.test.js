import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import { GameError } from '../../src/engine/utils/errors.js';
import { createRng } from '../../src/engine/utils/random.js';
import { SCENE_WIDTH, SCENE_HEIGHT } from '../../src/games/spot-the-difference/logic/levels.js';
import { validateTemplates, validateTheme } from '../../src/games/spot-the-difference/logic/templates.js';
import { objectBox, boxCentre, boxInBounds, boxesOverlap } from '../../src/games/spot-the-difference/logic/geometry.js';
import { hitArea } from '../../src/games/spot-the-difference/logic/hitTest.js';
import { diffScenes } from '../../src/games/spot-the-difference/logic/puzzle.js';
import {
  ADD_KIND, CHANGE_KINDS, MAKER_OBJECTS, MAX_CHANGES, allowedChanges, canAdd, changeOf, choosable, createDraft,
  levelForChanges, madePuzzle, makeChange, objectAt, rightObjects, undoChange,
} from '../../src/games/spot-the-difference/logic/maker.js';

const GAME = new URL('../../src/games/spot-the-difference/', import.meta.url);
const readJson = (path) => JSON.parse(readFileSync(new URL(path, GAME), 'utf8'));
const THEME_IDS = ['park', 'kitchen', 'beach', 'classroom', 'space'];
const templates = validateTemplates(readJson('data/objects.json'));
const themes = new Map(THEME_IDS.map((id) => [id, validateTheme(readJson(`data/themes/${id}.json`), templates, `themes/${id}.json`)]));
const BOUNDS = { w: SCENE_WIDTH, h: SCENE_HEIGHT };

const draftOf = (themeId = 'park', seed = 7) => createDraft({ themeId, seed, themes, templates });
const data = (seed = 1) => ({ themes, templates, rng: createRng(seed) });

/** The first thing (in reading order) that a given change can be made to, with the draft after it. */
function firstChange(draft, kind, context = data()) {
  for (const { objectId } of choosable(draft)) {
    const result = makeChange(draft, { kind, objectId }, context);
    if (result.ok) return result;
  }
  return null;
}

test('a new picture has its things, nothing changed, and is the same for the same theme and seed', () => {
  const draft = draftOf();
  assert.equal(draft.left.length, MAKER_OBJECTS);
  assert.deepEqual(draft.changes, []);
  assert.deepEqual(rightObjects(draft), draft.left);
  assert.deepEqual(draftOf(), draft);
  assert.notDeepEqual(draftOf('park', 8).left, draft.left);
});

test('an unknown theme is an error that says which', () => {
  assert.throws(() => createDraft({ themeId: 'moon', seed: 1, themes, templates }), (error) => error instanceof GameError && error.code === 'UNKNOWN_THEME');
});

for (const kind of CHANGE_KINDS) {
  test(`${kind}: the change shows in the second picture only, and is found by comparing the pictures`, () => {
    const draft = draftOf();
    const result = firstChange(draft, kind);
    assert.ok(result, `no thing could be changed with ${kind}`);
    assert.equal(draft.changes.length, 0, 'the draft that was passed in is not changed');
    const found = diffScenes(draft.left, rightObjects(result.draft));
    assert.deepEqual(found.map((f) => [f.id, f.kinds]), [[result.change.objectId, [result.change.type]]]);
    assert.match(result.change.label, /^The .+/);
  });
}

test('adding puts a new kind of thing in the second picture, where nothing is in either', () => {
  const draft = draftOf();
  const result = makeChange(draft, { kind: ADD_KIND }, data());
  assert.ok(result.ok);
  const added = rightObjects(result.draft).find((object) => object.id === result.change.objectId);
  assert.ok(!draft.left.some((object) => object.template === added.template));
  assert.match(result.change.label, / was added$/);
  assert.deepEqual(diffScenes(draft.left, rightObjects(result.draft)).map((f) => f.kinds), [['add']]);
});

test('a new change for a thing replaces its old one, so it is one difference, not two', () => {
  const draft = draftOf();
  const first = firstChange(draft, 'recolor');
  const second = makeChange(first.draft, { kind: 'remove', objectId: first.change.objectId }, data(2));
  assert.ok(second.ok);
  assert.equal(second.draft.changes.length, 1);
  assert.equal(changeOf(second.draft, first.change.objectId).type, 'remove');
});

test('choosing "new colour" again gives the thing another colour', () => {
  const rng = createRng(3);
  const first = firstChange(draftOf(), 'recolor', { themes, templates, rng });
  const colours = new Set([first.change.after.color]);
  let draft = first.draft;
  for (let i = 0; i < 6; i++) {
    const next = makeChange(draft, { kind: 'recolor', objectId: first.change.objectId }, { themes, templates, rng });
    colours.add(next.change.after.color);
    draft = next.draft;
  }
  assert.ok(colours.size > 1);
});

test('taking a change back restores the thing; a thing with no change is left as it was', () => {
  const draft = draftOf();
  const changed = firstChange(draft, 'remove');
  assert.deepEqual(rightObjects(undoChange(changed.draft, changed.change.objectId)), draft.left);
  assert.deepEqual(undoChange(draft, 'o1'), draft);
});

test('two changes are never so close that a tap could be either', () => {
  for (let seed = 0; seed < 40; seed++) {
    const rng = createRng(seed);
    let draft = draftOf(THEME_IDS[seed % THEME_IDS.length], seed);
    for (let i = 0; i < 40; i++) {
      const things = choosable(draft);
      const kind = i % 7 === 6 ? ADD_KIND : CHANGE_KINDS[Math.floor(rng() * CHANGE_KINDS.length)];
      const objectId = things[Math.floor(rng() * things.length)].objectId;
      draft = makeChange(draft, { kind, objectId }, { themes, templates, rng }).draft;
      if (i % 9 === 8 && draft.changes.length) draft = undoChange(draft, draft.changes[0].objectId);
    }
    assert.ok(draft.changes.length <= MAX_CHANGES, `seed ${seed}`);

    const areas = draft.changes.map((change) => hitArea(change.box));
    areas.forEach((area, i) => areas.slice(i + 1).forEach((other) => assert.ok(!boxesOverlap(area, other), `seed ${seed}: two changes too close`)));

    const right = rightObjects(draft);
    const boxes = right.map((object) => objectBox(object, templates.get(object.template)));
    boxes.forEach((box, i) => {
      assert.ok(boxInBounds(box, BOUNDS), `seed ${seed}: a thing left the picture`);
      boxes.slice(i + 1).forEach((other) => assert.ok(!boxesOverlap(box, other), `seed ${seed}: two things overlap`));
    });
    // Exactly the changes made, and nothing else, differ between the pictures.
    assert.deepEqual(diffScenes(draft.left, right).map((f) => f.id).sort(), draft.changes.map((c) => c.objectId).sort(), `seed ${seed}`);
  }
});

test('at seven changes only a changed thing can be changed again, and nothing can be added', () => {
  const rng = createRng(5);
  let draft = draftOf('space', 11);
  for (const { objectId } of choosable(draft)) {
    if (draft.changes.length === MAX_CHANGES) break;
    draft = makeChange(draft, { kind: 'recolor', objectId }, { themes, templates, rng }).draft;
  }
  assert.equal(draft.changes.length, MAX_CHANGES);
  const untouched = choosable(draft).find(({ objectId }) => !changeOf(draft, objectId)).objectId;
  assert.deepEqual(allowedChanges(draft, untouched, templates), []);
  assert.equal(canAdd(draft), false);
  assert.deepEqual(makeChange(draft, { kind: ADD_KIND }, data()), { ok: false, draft, problem: 'FULL' });
  assert.equal(makeChange(draft, { kind: 'remove', objectId: untouched }, data()).problem, 'NOT_ALLOWED');
  const replaced = makeChange(draft, { kind: 'remove', objectId: draft.changes[0].objectId }, data());
  assert.ok(replaced.ok);
  assert.equal(replaced.draft.changes.length, MAX_CHANGES);
});

test('a change that cannot be made to fit leaves the draft as it was and says so', () => {
  // One thing blown up to cover the whole picture leaves nowhere to add anything.
  const draft = draftOf();
  const crowded = { ...draft, left: draft.left.map((o, i) => (i === 0 ? { ...o, scale: 30, x: 400, y: 250 } : o)) };
  assert.deepEqual(makeChange(crowded, { kind: ADD_KIND }, data()), { ok: false, draft: crowded, problem: 'NO_ROOM' });
  assert.deepEqual(makeChange(crowded, { kind: 'move', objectId: 'o2' }, data()), { ok: false, draft: crowded, problem: 'NO_ROOM' });
});

test('a change next to another one is refused as too close, so a tap can only mean one of them', () => {
  const draft = draftOf();
  const [first, second] = draft.left;
  const box = objectBox(first, templates.get(first.template));
  const half = objectBox(second, templates.get(second.template)).w / 2;
  // The second thing sits just clear of the first: far enough not to touch, too near for two places to tap.
  const near = { ...draft, left: [first, { ...second, x: box.x + box.w + 13 + half, y: first.y }] };
  const changed = makeChange(near, { kind: 'recolor', objectId: first.id }, data());
  assert.ok(changed.ok);
  assert.deepEqual(makeChange(changed.draft, { kind: 'recolor', objectId: second.id }, data()), { ok: false, draft: changed.draft, problem: 'TOO_CLOSE' });
});

test('a thing that looks the same when mirrored or turned is not offered that change', () => {
  const draft = draftOf();
  for (const { objectId, object } of choosable(draft)) {
    const template = templates.get(object.template);
    const kinds = allowedChanges(draft, objectId, templates);
    assert.equal(kinds.includes('flip'), template.asymmetric === true, template.id);
    assert.equal(kinds.includes('rotate'), template.noRotate !== true, template.id);
  }
});

test('a thing that was added offers no change (it can only be taken back)', () => {
  const added = makeChange(draftOf(), { kind: ADD_KIND }, data());
  assert.deepEqual(allowedChanges(added.draft, added.change.objectId, templates), []);
  assert.deepEqual(rightObjects(undoChange(added.draft, added.change.objectId)), added.draft.left);
});

test('the arrow keys go through every thing in reading order, taken away and added ones included', () => {
  let draft = firstChange(draftOf(), 'remove').draft;
  draft = makeChange(draft, { kind: ADD_KIND }, data()).draft;
  const things = choosable(draft);
  assert.equal(things.length, MAKER_OBJECTS + 1);
  assert.equal(new Set(things.map((t) => t.objectId)).size, things.length);
  things.slice(1).forEach(({ object }, i) => assert.ok(object.y >= things[i].object.y));
});

test('a tap finds the thing under it: at its old or new place, or where it used to be', () => {
  const draft = draftOf();
  const centre = (object) => boxCentre(objectBox(object, templates.get(object.template)));
  for (const object of draft.left) assert.equal(objectAt(draft, centre(object), templates), object.id);

  const moved = firstChange(draft, 'move');
  const before = draft.left.find((object) => object.id === moved.change.objectId);
  assert.equal(objectAt(moved.draft, centre(before), templates), before.id);
  assert.equal(objectAt(moved.draft, centre(moved.change.after), templates), before.id);

  const gone = firstChange(draft, 'remove');
  const removed = draft.left.find((object) => object.id === gone.change.objectId);
  assert.equal(objectAt(gone.draft, centre(removed), templates), removed.id);
  assert.equal(objectAt(draft, { x: 1, y: 1 }, templates), null);
});

test('where two tap areas overlap, the nearer thing is picked, whatever order they are in', () => {
  const draft = draftOf();
  const [first] = draft.left;
  // A second thing just beside the first, so that each one's middle is inside the other's tap area.
  const beside = { ...first, id: 'beside', x: first.x + 20 };
  const centre = (object) => boxCentre(objectBox(object, templates.get(object.template)));
  for (const left of [[first, beside], [beside, first]]) {
    const crowded = { ...draft, left };
    assert.equal(objectAt(crowded, centre(first), templates), first.id);
    assert.equal(objectAt(crowded, centre(beside), templates), 'beside');
  }
});

test('the friend gets a puzzle shaped like a generated one, and its level follows the number of changes', () => {
  assert.deepEqual([1, 3, 4, 5, 6, 7].map(levelForChanges), ['easy', 'easy', 'medium', 'medium', 'hard', 'hard']);
  const draft = draftOf();
  assert.throws(() => madePuzzle(draft), (error) => error instanceof GameError && error.code === 'TOO_FEW_CHANGES');
  const changed = firstChange(draft, 'recolor').draft;
  const puzzle = madePuzzle(changed);
  assert.deepEqual(
    { themeId: puzzle.themeId, levelId: puzzle.levelId, bounds: puzzle.bounds, differences: puzzle.differences.length },
    { themeId: 'park', levelId: 'easy', bounds: BOUNDS, differences: 1 },
  );
  assert.deepEqual(puzzle.left, draft.left);
  assert.deepEqual(puzzle.right, rightObjects(changed));
  assert.deepEqual(Object.keys(puzzle.differences[0]), ['objectId', 'type', 'mutation', 'box', 'label']);
});
