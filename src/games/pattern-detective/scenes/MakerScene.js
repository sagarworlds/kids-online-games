import { DetectiveScene } from './DetectiveScene.js';
import { el } from '../../../engine/utils/dom.js';
import { createButton, setDisabled } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { newDraft, tidy, draftItems, draftProblem, gapOf, gapRange, placesIn } from '../logic/custom.js';
import { createPatternRow } from '../ui/PatternRow.js';
import { createShapePanel } from '../ui/ShapePanel.js';
import { createNumberPanel } from '../ui/NumberPanel.js';

const KINDS = [{ id: 'shapes', label: 'Shapes' }, { id: 'numbers', label: 'Numbers' }];

/** Make a pattern for a friend: a repeating part of shapes, or numbers that follow a rule, with one place hidden. */
export class MakerScene extends DetectiveScene {
  #drafts = { shapes: newDraft('shapes'), numbers: newDraft('numbers') };
  #kind = 'shapes';
  #kindButtons = [];
  #panels = {};
  #rows = {};
  #status = null;
  #give = null;

  /** @param {{ draft?: import('../logic/custom.js').Draft }} [params] A pattern to carry on with. */
  enter({ draft } = {}) {
    const { services } = this;
    if (draft) {
      this.#kind = draft.kind;
      this.#drafts = { ...this.#drafts, [draft.kind]: draft };
    }
    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });

    this.#kindButtons = KINDS.map(({ id, label }) => ({
      id,
      button: el('button', { class: 'chip', text: label, attrs: { type: 'button' }, on: { click: () => { this.#kind = id; this.#show(); } } }),
    }));
    this.#panels = {
      shapes: createShapePanel({ onChange: (unit) => this.#change({ unit }) }),
      numbers: createNumberPanel({ onChange: (changes) => this.#change(changes) }),
    };
    this.#rows = Object.fromEntries(KINDS.map(({ id }) => [id, createPatternRow({
      places: placesIn(this.#drafts[id]), onHide: (gap) => this.#change({ gap }),
    })]));
    this.#status = el('p', { class: 'maker__status', attrs: { role: 'status' } });
    this.#give = createButton({ label: 'Give it to a friend', icon: '🤝', variant: 'primary', big: true, onClick: () => this.#handOver() });

    this.ui.append(hud.el, el('div', { class: 'maker' },
      el('h1', { text: 'Make a pattern' }),
      el('p', { class: 'maker__intro', text: 'Build a pattern, hide one place, and let a friend work it out.' }),
      el('div', { class: 'chips', attrs: { role: 'group', 'aria-label': 'What kind of pattern?' } }, ...this.#kindButtons.map(({ button }) => button)),
      this.#panels.shapes.el,
      this.#panels.numbers.el,
      el('h2', { text: 'Press a place to hide it' }),
      this.#rows.shapes.el,
      this.#rows.numbers.el,
      this.#status,
      this.#give,
      createButton({ label: 'Back to the menu', onClick: () => this.routes.menu() })));
    this.#show();
  }

  get #draft() {
    return this.#drafts[this.#kind];
  }

  #change(changes) {
    this.services.audio.play('click');
    this.#drafts[this.#kind] = tidy({ ...this.#draft, ...changes });
    this.#show();
  }

  /** Brings the whole screen in line with the choices made so far. */
  #show() {
    const draft = this.#draft;
    for (const { id, button } of this.#kindButtons) button.setAttribute('aria-pressed', String(id === this.#kind));
    for (const { id } of KINDS) {
      this.#panels[id].el.hidden = id !== this.#kind;
      this.#rows[id].el.hidden = id !== this.#kind;
    }
    this.#panels[this.#kind].show(draft.kind === 'shapes' ? draft.unit : draft);
    this.#rows[this.#kind].show(draftItems(draft), { index: gapOf(draft), min: gapRange(draft).min });

    const problem = draftProblem(draft);
    this.#status.textContent = problem ?? 'Ready! Your friend will see a "?" in the hidden place.';
    setDisabled(this.#give, problem !== null);
  }

  #handOver() {
    this.services.audio.play('click');
    this.routes.handover(this.#draft);
  }
}
