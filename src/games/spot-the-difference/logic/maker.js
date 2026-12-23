import { GameError } from '../../../engine/utils/errors.js';
import { createRng } from '../../../engine/utils/random.js';
import { LEVELS, SCENE_WIDTH, SCENE_HEIGHT } from './levels.js';
import { buildScene } from './sceneBuilder.js';
import { keptApart } from './differenceMaker.js';
import { MUTATIONS } from './mutations/index.js';
import { objectBox, boxCentre, boxContains } from './geometry.js';
import { hitArea, MIN_TAP_PX } from './hitTest.js';

/**
 * A puzzle a child makes by hand: they change things in a copy of a picture, and a friend finds the changes. It uses the
 * same changes as the generated puzzles and the same spacing rule, so a friend's puzzle is just as fair.
 *
 * Everything here is pure: a change returns a new draft and leaves the old one alone, and the random part (which colour,
 * how far) comes from the `rng` that is passed in.
 */

/** The most changes in one puzzle: as many as a Hard picture has. */
export const MAX_CHANGES = 7;
/** The fewest, so that there is something to find. */
export const MIN_CHANGES = 1;
/** The maker's picture is as roomy as an Easy one, so there is space to move things and to add them. */
export const MAKER_OBJECTS = LEVELS.easy.objects;
/** The changes offered for a thing that is chosen (adding a thing needs no choice, so it is not one of these). */
export const CHANGE_KINDS = Object.freeze(['recolor', 'remove', 'resize', 'flip', 'move', 'rotate']);
export const ADD_KIND = 'add';

/** A change picks its colour, distance and so on at random, so a few tries may be needed to find one that fits. */
const CHANGE_TRIES = 30;
const BOUNDS = Object.freeze({ w: SCENE_WIDTH, h: SCENE_HEIGHT });

/**
 * @typedef {{
 *   objectId: string, type: string, mutation: string, box: import('./geometry.js').Box, label: string,
 *   after: import('./geometry.js').SceneObject|null, added: boolean
 * }} Change
 * `after` is the thing as it is in the friend's second picture (null if it was taken away).
 *
 * @typedef {{
 *   themeId: string, seed: number, left: import('./geometry.js').SceneObject[],
 *   changes: Change[], nextNumber: number
 * }} Draft
 *
 * @typedef {{
 *   themes: ReadonlyMap<string, import('./templates.js').Theme>,
 *   templates: ReadonlyMap<string, import('./templates.js').Template>, rng: () => number
 * }} MakerData
 */

/**
 * A new picture to change, with nothing changed yet. The same theme and seed give the same picture.
 *
 * @param {{ themeId: string, seed: number, themes: MakerData['themes'], templates: MakerData['templates'] }} options
 * @returns {Draft}
 * @throws {GameError} 'UNKNOWN_THEME'; 'SCENE_CROWDED' if no place was found for a thing.
 */
export function createDraft({ themeId, seed, themes, templates }) {
  const theme = themes.get(themeId);
  if (!theme) throw new GameError('UNKNOWN_THEME', `There is no theme "${themeId}"`, { themeId });
  const left = buildScene({ theme, templates, count: MAKER_OBJECTS, rng: createRng(seed >>> 0), bounds: BOUNDS });
  return { themeId, seed, left, changes: [], nextNumber: left.length };
}

/** @param {Draft} draft @param {string} objectId @returns {Change|undefined} */
export const changeOf = (draft, objectId) => draft.changes.find((change) => change.objectId === objectId);

/** The second picture: the first with the changes made. @param {Draft} draft */
export function rightObjects(draft) {
  const kept = draft.left.flatMap((object) => {
    const change = changeOf(draft, object.id);
    if (!change) return [object];
    return change.after ? [change.after] : [];
  });
  return [...kept, ...draft.changes.filter((change) => change.added).map((change) => change.after)];
}

/**
 * The things that can be chosen: every thing of the first picture (even one taken away, so it can be put back) and every
 * thing added, in reading order (top to bottom, then left to right), which is the order the arrow keys go.
 *
 * @param {Draft} draft
 * @returns {{ objectId: string, object: import('./geometry.js').SceneObject }[]}
 */
export function choosable(draft) {
  const things = [
    ...draft.left.map((object) => ({ objectId: object.id, object: changeOf(draft, object.id)?.after ?? object })),
    ...draft.changes.filter((change) => change.added).map((change) => ({ objectId: change.objectId, object: change.after })),
  ];
  return things.sort((a, b) => a.object.y - b.object.y || a.object.x - b.object.x);
}

/**
 * Which thing is at a point of the picture? A thing that was moved can be found at its old and its new place, and one that
 * was taken away where it used to be. When two tap areas hold the point, the nearest centre wins.
 *
 * @param {Draft} draft
 * @param {{ x: number, y: number }} point In picture units.
 * @param {MakerData['templates']} templates
 * @param {number} [minSize] Smallest tap area, in picture units (48 screen pixels divided by the picture's scale).
 * @returns {string|null}
 */
export function objectAt(draft, point, templates, minSize = MIN_TAP_PX) {
  const places = [
    ...draft.left.map((object) => ({ objectId: object.id, object })),
    ...draft.changes.filter((change) => change.after).map((change) => ({ objectId: change.objectId, object: change.after })),
  ];
  let best = null;
  let bestDistance = Infinity;
  for (const { objectId, object } of places) {
    const area = hitArea(objectBox(object, templates.get(object.template)), minSize, 0);
    if (!boxContains(area, point)) continue;
    const centre = boxCentre(area);
    const distance = Math.hypot(centre.x - point.x, centre.y - point.y);
    if (distance < bestDistance) {
      best = objectId;
      bestDistance = distance;
    }
  }
  return best;
}

/**
 * The changes that can be offered for a thing. A thing that was added can only be taken back, and when the puzzle is full
 * only a thing that already has a change can get another one (which replaces it).
 *
 * @param {Draft} draft
 * @param {string} objectId
 * @param {MakerData['templates']} templates
 * @returns {string[]} Ids from CHANGE_KINDS.
 */
export function allowedChanges(draft, objectId, templates) {
  const object = draft.left.find((candidate) => candidate.id === objectId);
  const current = changeOf(draft, objectId);
  if (!object || (!current && draft.changes.length >= MAX_CHANGES)) return [];
  return CHANGE_KINDS.filter((kind) => MUTATIONS[kind].canApply(object, { templates }));
}

/** @returns {boolean} True if another thing can still be added. @param {Draft} draft */
export const canAdd = (draft) => draft.changes.length < MAX_CHANGES;

/** Takes a change back (nothing happens if the thing has none). @param {Draft} draft @param {string} objectId @returns {Draft} */
export const undoChange = (draft, objectId) => ({ ...draft, changes: draft.changes.filter((change) => change.objectId !== objectId) });

/**
 * Makes one change. A thing has one change at most, so a new one replaces the old one (choosing "new colour" again gives
 * another colour).
 *
 * @param {Draft} draft
 * @param {{ kind: string, objectId?: string }} request `objectId` is not needed for ADD_KIND.
 * @param {MakerData} data
 * @returns {{ ok: true, draft: Draft, change: Change } | { ok: false, draft: Draft, problem: 'FULL'|'NOT_ALLOWED'|'NO_ROOM'|'TOO_CLOSE' }}
 *   'TOO_CLOSE' means it can be done, but a tap could then be either this change or another one. 'NO_ROOM' means there
 *   is nowhere for it to fit. In both cases the draft is as it was.
 */
export function makeChange(draft, { kind, objectId }, { themes, templates, rng }) {
  const adding = kind === ADD_KIND;
  if (adding && !canAdd(draft)) return { ok: false, draft, problem: 'FULL' };
  if (!adding && !allowedChanges(draft, objectId, templates).includes(kind)) return { ok: false, draft, problem: 'NOT_ALLOWED' };

  const base = adding ? draft : undoChange(draft, objectId);
  const right = rightObjects(base);
  const target = adding ? null : right.find((object) => object.id === objectId);
  const nextNumber = adding ? draft.nextNumber + 1 : draft.nextNumber;
  const context = {
    rng, templates, bounds: BOUNDS, theme: themes.get(draft.themeId),
    others: right.filter((object) => object !== target),
    usedTemplates: new Set([...draft.left, ...right].map((object) => object.template)),
    nextId: () => `o${nextNumber}`,
  };
  const mutation = MUTATIONS[kind];
  if (!mutation.canApply(target, context)) return { ok: false, draft, problem: 'NO_ROOM' };

  let tooClose = false;
  for (let i = 0; i < CHANGE_TRIES; i++) {
    const result = mutation.apply(target, context);
    if (!result) continue;
    if (!keptApart(result.box, base.changes)) {
      tooClose = true;
      continue;
    }
    const change = {
      objectId: adding ? result.add.id : objectId, type: mutation.type, mutation: mutation.id,
      box: result.box, label: result.label, after: result.add ?? result.replace, added: adding,
    };
    return { ok: true, draft: { ...base, nextNumber, changes: [...base.changes, change] }, change };
  }
  return { ok: false, draft, problem: tooClose ? 'TOO_CLOSE' : 'NO_ROOM' };
}

/** How hard a hand-made puzzle counts as, by the number of changes: it decides the target time for the friend's stars. */
export const levelForChanges = (count) => (count <= LEVELS.easy.differences ? 'easy' : count <= LEVELS.medium.differences ? 'medium' : 'hard');

/**
 * The finished puzzle, in the same shape as a generated one, so the friend plays it with the same game.
 *
 * @param {Draft} draft
 * @returns {import('./puzzle.js').Puzzle}
 * @throws {GameError} 'TOO_FEW_CHANGES' if nothing has been changed.
 */
export function madePuzzle(draft) {
  if (draft.changes.length < MIN_CHANGES) throw new GameError('TOO_FEW_CHANGES', 'A puzzle needs at least one change', { themeId: draft.themeId });
  return {
    seed: draft.seed, themeId: draft.themeId, levelId: levelForChanges(draft.changes.length), bounds: { ...BOUNDS },
    left: draft.left, right: rightObjects(draft),
    differences: draft.changes.map(({ objectId, type, mutation, box, label }) => ({ objectId, type, mutation, box, label })),
  };
}
