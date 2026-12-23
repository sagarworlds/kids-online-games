import { el } from '../../../engine/utils/dom.js';
import { createItemView, describeItem } from './ItemView.js';

/**
 * The pattern being made, one button per place. Pressing a place hides it from the friend. Places too early to hide (the rule
 * could not be worked out) are off.
 *
 * @param {{ places: number, onHide: (index: number) => void }} options
 * @returns {{ el: HTMLElement, show: (items: readonly import('../logic/equality.js').Item[], gap: { index: number, min: number }) => void }}
 *   `items` may be empty (nothing chosen yet), which leaves every place blank.
 */
export function createPatternRow({ places, onHide }) {
  const buttons = Array.from({ length: places }, (_, i) => el('button', { class: 'place', attrs: { type: 'button' }, on: { click: () => onHide(i) } }));
  const row = el('ol', { class: 'maker__row', attrs: { 'aria-label': 'Your pattern. Press a place to hide it from your friend.' } },
    ...buttons.map((button) => el('li', {}, button)));

  return {
    el: row,
    show(items, { index, min }) {
      buttons.forEach((button, i) => {
        const item = items[i];
        const hidden = item !== undefined && i === index;
        button.disabled = item === undefined || i < min;
        button.setAttribute('aria-pressed', String(hidden));
        const what = item === undefined ? 'empty' : describeItem(item);
        button.setAttribute('aria-label', `Place ${i + 1}: ${what}${hidden ? ', hidden from your friend' : ''}`);
        button.replaceChildren(item === undefined ? el('span', { class: 'item item--blank', attrs: { 'aria-hidden': 'true' } }) : createItemView(item),
          ...(hidden ? [el('span', { class: 'place__badge', text: '?', attrs: { 'aria-hidden': 'true' } })] : []));
      });
    },
  };
}
