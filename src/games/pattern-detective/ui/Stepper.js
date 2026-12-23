import { el } from '../../../engine/utils/dom.js';
import { createButton, setDisabled } from '../../../engine/ui/Button.js';

/**
 * A number with buttons that take it up and down. The caller owns the value and its limits; the stepper shows them and says which
 * button was pressed. The value is an `output`, so a screen reader hears it after each press.
 *
 * @param {{ label: string, jumps: readonly number[], onStep: (delta: number) => void }} options `jumps` are the button steps, smallest
 *   first on the left, e.g. [-10, -1, 1, 10].
 * @returns {{ el: HTMLElement, show: (value: number, range: { min: number, max: number }) => void }} A button whose step would
 *   leave the range is off.
 */
export function createStepper({ label, jumps, onStep }) {
  const value = el('output', { class: 'stepper__value' });
  const buttons = jumps.map((delta) => {
    const text = delta > 0 ? `+${delta}` : `−${-delta}`;
    return { delta, button: createButton({ label: text, ariaLabel: `${text}, ${label}`, onClick: () => onStep(delta) }) };
  });
  const root = el('div', { class: 'stepper', attrs: { role: 'group', 'aria-label': label } },
    el('span', { class: 'stepper__label', text: label }),
    // The number stays between the buttons that take from it and add to it, however narrow the screen.
    el('div', { class: 'stepper__row' },
      ...buttons.filter(({ delta }) => delta < 0).map(({ button }) => button),
      value,
      ...buttons.filter(({ delta }) => delta > 0).map(({ button }) => button)));

  return {
    el: root,
    show(number, { min, max }) {
      value.textContent = String(number);
      const focused = buttons.find(({ button }) => button === document.activeElement);
      for (const { delta, button } of buttons) setDisabled(button, delta > 0 ? number >= max : number <= min);
      // A button that has just gone off would drop the keyboard focus on the page, so it moves to one that still works.
      if (focused?.button.disabled) buttons.find(({ button }) => !button.disabled)?.button.focus();
    },
  };
}
