import { el } from '../../../engine/utils/dom.js';
import { createButton, setDisabled } from '../../../engine/ui/Button.js';
import { COLOR_IDS, SHAPES, describeToken } from '../logic/generators/helpers.js';
import { UNIT_MAX } from '../logic/custom.js';
import { createTokenSvg } from './TokenView.js';

/**
 * Where the repeating part of a shape pattern is made: pick a colour, tap shapes to add them, take the last one back.
 *
 * @param {{ onChange: (unit: import('../logic/equality.js').Token[]) => void }} options Told the whole part after each change.
 * @returns {{ el: HTMLElement, show: (unit: readonly import('../logic/equality.js').Token[]) => void }}
 */
export function createShapePanel({ onChange }) {
  let color = 'red';
  let unit = [];

  const swatches = COLOR_IDS.map((id) => ({
    id,
    button: el('button', { class: 'swatch', attrs: { type: 'button', 'aria-label': id }, on: { click: () => chooseColor(id) } }),
  }));
  for (const { id, button } of swatches) button.append(createTokenSvg({ shape: 'circle', color: id }));

  const shapeButtons = SHAPES.map((shape) => ({
    shape,
    button: el('button', { class: 'shapebtn', attrs: { type: 'button' }, on: { click: () => onChange([...unit, { shape, color }]) } }),
  }));

  const part = el('ol', { class: 'maker__unit', attrs: { 'aria-label': 'Your repeating part' } });
  const removeLast = createButton({ label: 'Take the last one back', icon: '⌫', onClick: () => onChange(unit.slice(0, -1)) });

  const root = el('div', { class: 'maker__panel' },
    el('h2', { text: 'Pick a colour' }),
    el('div', { class: 'swatches', attrs: { role: 'group', 'aria-label': 'Colour' } }, ...swatches.map(({ button }) => button)),
    el('h2', { text: `Tap shapes to make a part (up to ${UNIT_MAX})` }),
    el('div', { class: 'shapebtns', attrs: { role: 'group', 'aria-label': 'Shape' } }, ...shapeButtons.map(({ button }) => button)),
    part,
    removeLast);

  function chooseColor(id) {
    color = id;
    drawChoices();
  }

  function drawChoices() {
    for (const { id, button } of swatches) button.setAttribute('aria-pressed', String(id === color));
    for (const { shape, button } of shapeButtons) {
      const name = describeToken({ shape, color });
      button.setAttribute('aria-label', `Add ${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`);
      button.replaceChildren(createTokenSvg({ shape, color }));
      button.disabled = unit.length >= UNIT_MAX;
    }
  }

  return {
    el: root,
    show(next) {
      const hadFocus = root.contains(document.activeElement);
      unit = [...next];
      drawChoices();
      part.replaceChildren(...unit.map((token) => el('li', { attrs: { 'aria-label': describeToken(token) } }, createTokenSvg(token))));
      part.hidden = unit.length === 0;
      setDisabled(removeLast, unit.length === 0);
      // A button that has just gone off (the part is full, or empty again) must not leave the keyboard nowhere.
      if (hadFocus && document.activeElement?.disabled) (unit.length ? removeLast : shapeButtons[0].button).focus();
    },
  };
}
