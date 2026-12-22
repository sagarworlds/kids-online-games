import { el } from '../../../engine/utils/dom.js';
import { createButton } from '../../../engine/ui/Button.js';

/**
 * The "Paused" layer over a race. It starts hidden; Resume is the way back.
 * @param {() => void} onResume
 * @returns {{ el: HTMLElement, resume: HTMLButtonElement }} `resume` is given the focus when the layer is shown.
 */
export function createPauseOverlay(onResume) {
  const resume = createButton({ label: 'Resume', icon: '▶', variant: 'primary', big: true, onClick: onResume });
  const root = el('div', { class: 'race__pause', attrs: { role: 'dialog', 'aria-label': 'Race paused' } },
    el('h2', { text: 'Paused' }), el('p', { text: 'The clock has stopped.' }), resume);
  root.hidden = true;
  return { el: root, resume };
}
