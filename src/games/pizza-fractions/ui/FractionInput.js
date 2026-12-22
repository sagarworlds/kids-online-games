import { el } from '../../../engine/utils/dom.js';
import { createButton } from '../../../engine/ui/Button.js';

/**
 * Two boxes, one above the other with a line between, where the child types a fraction. Enter or the Check button sends what was typed.
 *
 * `focus` starts in the top box with a mouse or keyboard. On a touch screen it takes the whole question instead, so that the on-screen
 * keyboard does not cover what the child is about to count until they tap a box.
 *
 * @param {{ question: string, onSubmit: (top: string, bottom: string) => void }} options
 * @returns {{ el: HTMLElement, focus: () => void, lock: () => void }}
 */
export function createFractionInput({ question, onSubmit }) {
  const box = (label) => el('input', { class: 'answer__box', attrs: { type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 3, 'aria-label': label } });
  const top = box('Top number');
  const bottom = box('Bottom number');
  const check = createButton({ label: 'Check', icon: '✔', variant: 'primary', onClick: () => send() });
  const send = () => onSubmit(top.value, bottom.value);
  for (const input of [top, bottom]) {
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        send();
      }
    });
  }
  const root = el('fieldset', { class: 'answer', attrs: { tabindex: '-1' } },
    el('legend', { text: question }),
    // Check sits beside the fraction rather than under it, so that the whole answer fits a small phone under the plates.
    el('div', { class: 'answer__row' },
      el('div', { class: 'answer__fraction' }, top, el('span', { class: 'answer__bar', attrs: { 'aria-hidden': 'true' } }), bottom),
      check));
  return {
    el: root,
    focus: () => (window.matchMedia('(pointer: coarse)').matches ? root : top).focus({ preventScroll: true }),
    lock() {
      for (const control of [top, bottom, check]) control.disabled = true;
    },
  };
}
