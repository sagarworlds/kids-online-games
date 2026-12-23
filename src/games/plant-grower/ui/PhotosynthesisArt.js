import { svgEl } from '../../../engine/utils/dom.js';

const path = (d, attrs = {}) => svgEl('path', { d, ...attrs });
const circle = (cx, cy, r, attrs = {}) => svgEl('circle', { cx, cy, r, ...attrs });
const words = (x, y, text) => svgEl('text', { x, y, class: 'ps-label', 'text-anchor': 'middle' }, text);
const drop = (x, y) => path(`M ${x} ${y} q 7 11 0 16 q -7 -5 0 -16 z`, { fill: '#29b6f6', stroke: '#01579b', 'stroke-width': 1 });
const bubble = (x, y, label, fill) => svgEl('g', {},
  circle(x, y, 13, { fill, stroke: '#1f2544', 'stroke-width': 1.5 }),
  svgEl('text', { x, y: y + 4, class: 'ps-bubbletext', 'text-anchor': 'middle' }, label));
const sugar = (x, y) => path(`M ${x - 7} ${y} l 3.5 -6 h 7 l 3.5 6 l -3.5 6 h -7 z`, { fill: '#fff', stroke: '#8d6e63', 'stroke-width': 1.8 });
const arrow = (d) => path(d, { class: 'ps-arrow' });

/** The fixed picture: sky, sun, soil, and a plant with its roots showing. */
function scenery() {
  return [
    svgEl('rect', { x: 0, y: 0, width: 320, height: 232, fill: '#dff3ff' }),
    svgEl('rect', { x: 0, y: 232, width: 320, height: 68, fill: '#a1887f' }),
    circle(44, 44, 22, { fill: '#ffd23f', stroke: '#f9a825', 'stroke-width': 3 }),
    path('M 165 232 L 165 78', { stroke: '#4c9a2a', 'stroke-width': 9, 'stroke-linecap': 'round' }),
    path('M 165 232 q -6 22 -34 34 M 165 232 q 2 28 -6 52 M 165 232 q 10 24 36 36', { fill: 'none', stroke: '#f5e6c8', 'stroke-width': 4, 'stroke-linecap': 'round' }),
    path('M 163 160 C 130 120 100 122 88 148 C 104 176 140 176 163 160 z', { fill: '#66bb44', stroke: '#33691e', 'stroke-width': 2 }),
    path('M 167 140 C 196 100 228 102 242 126 C 228 156 192 156 167 140 z', { fill: '#66bb44', stroke: '#33691e', 'stroke-width': 2 }),
    ...Array.from({ length: 10 }, (_, i) => svgEl('ellipse', { cx: 165, cy: 52, rx: 7, ry: 15, fill: '#ffd23f', transform: `rotate(${36 * i} 165 70)` })),
    circle(165, 70, 14, { fill: '#7a4a21' }),
  ];
}

/** Each step's part of the picture: what moves (`ps-move`) and a label, so every part is named without the moving. */
const PARTS = Object.freeze({
  water: () => [
    svgEl('g', { class: 'ps-move' }, drop(141, 252), drop(178, 262), drop(159, 186)),
    words(68, 262, 'water'),
  ],
  air: () => [
    svgEl('g', { class: 'ps-move' }, bubble(276, 148, 'CO₂', '#e0e0e0'), bubble(258, 182, 'CO₂', '#e0e0e0')),
    arrow('M 262 162 q -10 -14 -24 -22'),
    words(250, 208, 'carbon dioxide'),
  ],
  light: () => [
    svgEl('g', { class: 'ps-move' }, path('M 62 62 L 98 128 M 72 52 L 176 104 M 46 72 L 62 132', { class: 'ps-ray' })),
    words(46, 90, 'sunlight'),
  ],
  sugar: () => [
    svgEl('g', { class: 'ps-move' }, sugar(130, 148), sugar(204, 126), sugar(166, 108)),
    words(214, 176, 'sugar'),
  ],
  oxygen: () => [
    svgEl('g', { class: 'ps-move' }, bubble(216, 66, 'O₂', '#b3e5fc'), bubble(246, 42, 'O₂', '#b3e5fc')),
    arrow('M 206 104 q 0 -14 6 -22'),
    words(272, 76, 'oxygen'),
  ],
});

/**
 * The explainer's picture. `show` reveals the parts of the steps so far and sets the latest one moving; with less motion asked for,
 * nothing moves (the style sheet does that) and every part is still named. It is hidden from screen readers: the step's words say it.
 *
 * @returns {{ el: SVGSVGElement, show: (ids: string[]) => void }} `ids` are the steps so far, the latest last.
 */
export function createPhotosynthesisArt() {
  const parts = Object.fromEntries(Object.entries(PARTS).map(([id, draw]) => [id, svgEl('g', { class: `ps-part ps-part--${id}` }, ...draw())]));
  const el = svgEl('svg', { class: 'explain__art', viewBox: '0 0 320 300', 'aria-hidden': 'true', focusable: 'false' }, ...scenery(), ...Object.values(parts));
  return {
    el,
    show(ids) {
      for (const [id, group] of Object.entries(parts)) {
        group.classList.toggle('is-shown', ids.includes(id));
        group.classList.toggle('is-active', id === ids.at(-1));
      }
    },
  };
}
