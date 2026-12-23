import { SpotBase } from './SpotBase.js';
import { el, svgEl } from '../../../engine/utils/dom.js';
import { createButton, setDisabled } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { SCENE_WIDTH, SCENE_HEIGHT } from '../logic/levels.js';
import {
  ADD_KIND, CHANGE_KINDS, MAX_CHANGES, MIN_CHANGES,
  allowedChanges, canAdd, changeOf, choosable, createDraft, makeChange, objectAt, rightObjects, undoChange,
} from '../logic/maker.js';
import { objectBox } from '../logic/geometry.js';
import { MIN_TAP_PX } from '../logic/hitTest.js';
import { DIFFERENCE_TYPES } from '../logic/labels.js';
import { createPicture, ringAround } from '../ui/Picture.js';

const TOOL_LABELS = { recolor: 'New colour', remove: 'Take away', resize: 'Change size', flip: 'Flip it', move: 'Move it', rotate: 'Turn it' };
const NEXT_KEYS = ['ArrowRight', 'ArrowDown'];
const PREVIOUS_KEYS = ['ArrowLeft', 'ArrowUp'];
const PROBLEMS = {
  TOO_CLOSE: 'That is too close to another change. Try a thing farther away.',
  NO_ROOM: 'There is no room to do that. Try another thing or another change.',
  FULL: `That is ${MAX_CHANGES} changes, the most. Take one back to make another.`,
  NOT_ALLOWED: 'That change cannot be made to this thing.',
};

/**
 * Make a puzzle for a friend: choose a thing in a picture and change it, then hand the device over. This scene only
 * draws and listens; what can be changed and how far apart the changes must be is in `logic/maker.js`.
 */
export class MakerScene extends SpotBase {
  /** One draft for each place, so looking at another place loses nothing. */
  #drafts = new Map();
  #themeId = '';
  #selected = null;
  #picture = null;

  #themeButtons = [];
  #toolButtons = new Map();
  #frame = null;
  #note = null;
  #putBack = null;
  #addButton = null;
  #list = null;
  #give = null;

  /** @param {{ draft?: import('../logic/maker.js').Draft }} [params] A puzzle to carry on with. */
  enter({ draft } = {}) {
    this.#themeId = draft?.themeId ?? this.data.themes.keys().next().value;
    if (draft) this.#drafts.set(draft.themeId, draft);
    this.#build();
    this.#show();
    this.#say('Tap a thing to change it, or add a thing.');
  }

  get #draft() {
    if (!this.#drafts.has(this.#themeId)) this.#drafts.set(this.#themeId, this.#newDraft());
    return this.#drafts.get(this.#themeId);
  }

  #newDraft() {
    const { data, services } = this;
    return createDraft({ themeId: this.#themeId, seed: Math.floor(services.rng() * 2 ** 32), themes: data.themes, templates: data.templates });
  }

  #build() {
    const { services, data } = this;
    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.#themeButtons = [...data.themes.values()].map((theme) => ({
      id: theme.id,
      button: el('button', { class: 'chip', attrs: { type: 'button' }, on: { click: () => this.#pickTheme(theme.id) } },
        el('span', { text: theme.icon, attrs: { 'aria-hidden': 'true' } }), el('span', { class: 'maker__place-name', text: theme.name })),
    }));
    this.#frame = el('div', {
      class: 'picture maker__picture',
      attrs: { tabindex: 0, role: 'group', 'aria-label': 'Your picture. Press the arrow keys to choose a thing.' },
      on: { click: (event) => this.#onClick(event), keydown: (event) => this.#onKeyDown(event) },
    });
    this.#note = el('p', { class: 'spot__note', attrs: { role: 'status' } });

    for (const kind of CHANGE_KINDS) {
      this.#toolButtons.set(kind, createButton({ label: TOOL_LABELS[kind], icon: DIFFERENCE_TYPES[kind].icon, onClick: () => this.#change(kind) }));
    }
    this.#putBack = createButton({ label: 'Put it back', icon: '↩️', onClick: () => this.#undo(this.#selected) });
    this.#addButton = createButton({ label: 'Add a thing', icon: DIFFERENCE_TYPES.add.icon, onClick: () => this.#change(ADD_KIND) });
    this.#list = el('ol', { class: 'maker__changes', attrs: { 'aria-label': 'Your changes' } });
    this.#give = createButton({ label: 'Give it to a friend', icon: '🤝', variant: 'primary', big: true, onClick: () => this.#handOver() });

    this.ui.append(hud.el, el('div', { class: 'maker' },
      el('h1', { text: 'Make a puzzle' }),
      el('p', { class: 'maker__intro', text: 'Tap a thing, then change it. Your friend has to find what you changed.' }),
      // Two parts so a phone on its side can put the picture and the controls next to each other.
      el('div', { class: 'maker__board' },
        el('div', { class: 'chips maker__places', attrs: { role: 'group', 'aria-label': 'Which place?' } }, ...this.#themeButtons.map(({ button }) => button)),
        this.#frame),
      el('div', { class: 'maker__side' },
        this.#note,
        el('div', { class: 'maker__tools', attrs: { role: 'group', 'aria-label': 'Change the chosen thing' } },
          ...this.#toolButtons.values(), this.#putBack, this.#addButton),
        this.#list,
        el('div', { class: 'maker__actions' },
          this.#give,
          createButton({ label: 'New picture', icon: '🔀', onClick: () => this.#newPicture() }),
          createButton({ label: 'Menu', onClick: () => this.routes.menu() })))));
  }

  // ---------------------------------------------------------------- drawing

  /** Brings the whole screen in line with the draft and the chosen thing. */
  #show() {
    for (const { id, button } of this.#themeButtons) button.setAttribute('aria-pressed', String(id === this.#themeId));
    this.#drawPicture();
    this.#syncTools();
    this.#drawList();
    setDisabled(this.#give, this.#draft.changes.length < MIN_CHANGES);
  }

  /** Like `#show`, and keeps the keyboard focus somewhere useful if the button just used stopped working or went away. */
  #refresh() {
    const focused = document.activeElement;
    const inside = this.ui.contains(focused);
    this.#show();
    if (inside && (focused.disabled || !focused.isConnected)) this.#frame.focus({ preventScroll: true });
  }

  #drawPicture() {
    const { data } = this;
    const draft = this.#draft;
    const theme = data.themes.get(this.#themeId);
    this.#picture = createPicture({ theme, templates: data.templates, objects: rightObjects(draft), label: `Your picture of the ${theme.name.toLowerCase()}` });
    // Rings above the picture: where something changed, and which thing is chosen.
    this.#picture.el.append(svgEl('g', { class: 'maker__rings' },
      ...draft.changes.map((change) => svgEl('ellipse', { class: 'mark mark--changed', ...ringAround(change.box) })),
      ...this.#selectionRings(draft)));
    this.#frame.replaceChildren(this.#picture.el);
  }

  /** A dashed ring round the chosen thing (round its old place if it was taken away). */
  #selectionRings(draft) {
    const thing = choosable(draft).find((candidate) => candidate.objectId === this.#selected);
    if (!thing) return [];
    const ring = ringAround(objectBox(thing.object, this.data.templates.get(thing.object.template)));
    return [svgEl('ellipse', { class: 'mark mark--chosen-halo', ...ring }), svgEl('ellipse', { class: 'mark mark--chosen', ...ring })];
  }

  #syncTools() {
    const draft = this.#draft;
    const allowed = this.#selected ? allowedChanges(draft, this.#selected, this.data.templates) : [];
    for (const [kind, button] of this.#toolButtons) setDisabled(button, !allowed.includes(kind));
    setDisabled(this.#putBack, !(this.#selected && changeOf(draft, this.#selected)));
    setDisabled(this.#addButton, !canAdd(draft));
  }

  #drawList() {
    this.#list.replaceChildren(...this.#draft.changes.map((change) => el('li', {},
      el('span', { text: change.label }),
      createButton({ label: 'Take back', ariaLabel: `Take back: ${change.label}`, onClick: () => this.#undo(change.objectId) }))));
  }

  #say(text, tone = 'info') {
    this.#note.className = `spot__note spot__note--${tone}`;
    this.#note.textContent = text;
  }

  /** The everyday name of a thing, such as "tree". */
  #nameOf(objectId) {
    const thing = choosable(this.#draft).find((candidate) => candidate.objectId === objectId);
    return this.data.templates.get(thing.object.template).name;
  }

  // ---------------------------------------------------------------- input

  #onClick(event) {
    const rect = this.#picture.el.getBoundingClientRect();
    if (rect.width === 0) return;
    const scale = rect.width / SCENE_WIDTH;
    const point = { x: (event.clientX - rect.left) / scale, y: (event.clientY - rect.top) / scale };
    // A click made by a screen reader or a script has no real position; the arrow keys choose for them.
    if (point.x < 0 || point.y < 0 || point.x > SCENE_WIDTH || point.y > SCENE_HEIGHT) return;
    this.#choose(objectAt(this.#draft, point, this.data.templates, MIN_TAP_PX / scale));
  }

  #onKeyDown(event) {
    const step = NEXT_KEYS.includes(event.key) ? 1 : PREVIOUS_KEYS.includes(event.key) ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const things = choosable(this.#draft);
    const index = things.findIndex((thing) => thing.objectId === this.#selected);
    const next = index === -1 ? (step > 0 ? 0 : things.length - 1) : (index + step + things.length) % things.length;
    this.#choose(things[next].objectId);
  }

  #choose(objectId) {
    this.#selected = objectId;
    this.#drawPicture();
    this.#syncTools();
    if (!objectId) {
      this.#say('Nothing there. Tap a thing.');
      return;
    }
    const change = changeOf(this.#draft, objectId);
    this.#say(change ? `${change.label}. Pick another change, or put it back.` : `You chose the ${this.#nameOf(objectId)}. Pick a change.`);
  }

  // ---------------------------------------------------------------- actions

  #change(kind) {
    const { data, services } = this;
    const result = makeChange(this.#draft, { kind, objectId: this.#selected }, { themes: data.themes, templates: data.templates, rng: services.rng });
    if (!result.ok) {
      services.audio.play('boop');
      this.#say(PROBLEMS[result.problem], 'bad');
      return;
    }
    this.#drafts.set(this.#themeId, result.draft);
    this.#selected = result.change.objectId;
    services.audio.play('pop');
    this.#say(`${result.change.label}. ${result.draft.changes.length} of ${MAX_CHANGES} changes.`, 'good');
    this.#refresh();
  }

  #undo(objectId) {
    const change = changeOf(this.#draft, objectId);
    if (!change) return;
    this.#drafts.set(this.#themeId, undoChange(this.#draft, objectId));
    // An added thing is gone altogether, so it cannot stay chosen.
    if (change.added && this.#selected === objectId) this.#selected = null;
    this.services.audio.play('click');
    this.#say('Change taken back.');
    this.#refresh();
  }

  #pickTheme(themeId) {
    if (themeId === this.#themeId) return;
    this.#themeId = themeId;
    this.#selected = null;
    this.services.audio.play('click');
    this.#say('Tap a thing to change it, or add a thing.');
    this.#refresh();
  }

  #newPicture() {
    this.#drafts.set(this.#themeId, this.#newDraft());
    this.#selected = null;
    this.services.audio.play('click');
    this.#say('A new picture. Tap a thing to change it.');
    this.#refresh();
  }

  #handOver() {
    if (this.#draft.changes.length < MIN_CHANGES) return;
    this.services.audio.play('click');
    this.routes.handover(this.#draft);
  }
}
