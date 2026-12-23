import { el } from '../../../engine/utils/dom.js';

/**
 * The buttons that cut the pizza in cut-it-yourself: one for each number of slices, the chosen one pressed. They are buttons rather than radios so
 * that arrowing past a choice does not cut the pizza, and clear its toppings, by accident.
 *
 * @param {{ choices: readonly number[], label?: string, onChoose: (count: number) => void }} options `onChoose` is told only about a cut that
 *   differs from the one the pizza already has. `label` names the group for a screen reader.
 * @returns {{ el: HTMLElement, lock: () => void }} `lock` stops any more cutting once the customer is done.
 */
export function createCutPicker({ choices, label = 'Cut the pizza into', onChoose }) {
  let chosen = null;
  const buttons = choices.map((count) => el('button', {
    class: 'cut__choice', attrs: { type: 'button', 'aria-pressed': 'false' },
    on: {
      click: () => {
        if (count === chosen) return;
        chosen = count;
        buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(choices[i] === chosen)));
        onChoose(count);
      },
    },
  },
  // Only the number shows, so that every cut fits in one row on a small phone; a screen reader hears "4 slices".
  String(count), el('span', { class: 'sr-only', text: ' slices' })));
  return {
    el: el('div', { class: 'cut', attrs: { role: 'group', 'aria-label': label } },
      el('span', { class: 'cut__title', text: '✂ Cut into', attrs: { 'aria-hidden': 'true' } }), ...buttons),
    lock() {
      for (const button of buttons) button.disabled = true;
    },
  };
}
