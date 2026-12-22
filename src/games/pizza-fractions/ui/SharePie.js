import { svgEl } from '../../../engine/utils/dom.js';
import { CHEESE_RADIUS, CRUST_RADIUS, VIEW_BOX, slicePath } from './pizzaArt.js';

/** The pictures of the sharing table. All are decorative: the words beside them say the same. */

const onPlate = (...food) => svgEl('svg', { viewBox: VIEW_BOX, class: 'share-pie', 'aria-hidden': 'true', focusable: 'false' },
  svgEl('circle', { r: CRUST_RADIUS, class: 'share-pie__plate' }), ...food);

/** @returns {SVGElement} A plate with nothing on it. */
export const createEmptyPlate = () => onPlate();

/** @returns {SVGElement} A pizza not cut yet: one round of cheese. */
export const createWholePie = () => onPlate(svgEl('circle', { r: CHEESE_RADIUS, class: 'pizza__cheese' }));

/**
 * A pizza of `slices` equal slices with only those from `from` up to (not including) `to` still there. The others are drawn as empty places,
 * so the fraction can be counted.
 *
 * @param {{ slices: number, from?: number, to: number }} options
 * @returns {SVGElement}
 */
export function createSharePie({ slices, from = 0, to }) {
  return onPlate(...Array.from({ length: slices }, (_, i) => svgEl('path', {
    d: slicePath(i, slices), class: i >= from && i < to ? 'pizza__cheese' : 'share-pie__gone',
  })));
}
