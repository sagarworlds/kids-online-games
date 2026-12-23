import { el } from '../../../engine/utils/dom.js';
import { NUMBER_RULES, MAX_STEP, startRange } from '../logic/custom.js';
import { createStepper } from './Stepper.js';

/**
 * Where a number pattern is made: the rule, the first number and the size of the jump.
 *
 * @param {{ onChange: (changes: Partial<import('../logic/custom.js').NumberDraft>) => void }} options Told what the child changed; the
 *   caller keeps the draft and its limits (see `tidy`).
 * @returns {{ el: HTMLElement, show: (draft: import('../logic/custom.js').NumberDraft) => void }}
 */
export function createNumberPanel({ onChange }) {
  let draft = null;
  const rules = Object.values(NUMBER_RULES).map(({ id, label }) => ({
    id,
    button: el('button', { class: 'chip', text: label, attrs: { type: 'button' }, on: { click: () => onChange({ rule: id }) } }),
  }));
  const start = createStepper({ label: 'First number', jumps: [-10, -1, 1, 10], onStep: (delta) => onChange({ start: draft.start + delta }) });
  const step = createStepper({ label: 'Size of the jump', jumps: [-1, 1], onStep: (delta) => onChange({ step: draft.step + delta }) });

  const root = el('div', { class: 'maker__panel' },
    el('h2', { text: 'The rule' }),
    el('div', { class: 'chips', attrs: { role: 'group', 'aria-label': 'Rule' } }, ...rules.map(({ button }) => button)),
    start.el,
    step.el);

  return {
    el: root,
    show(next) {
      draft = next;
      for (const { id, button } of rules) button.setAttribute('aria-pressed', String(id === draft.rule));
      step.el.hidden = !NUMBER_RULES[draft.rule].hasStep;
      start.show(draft.start, startRange(draft.rule, draft.step));
      step.show(draft.step, { min: 1, max: MAX_STEP });
    },
  };
}
