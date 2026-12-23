/**
 * The jump on the place the rocket is at, for the flat weigh-in: an astronaut jumps with the same push everywhere, so it is high and
 * slow where gravity is weak and a little hop where it is strong. Two marks, labelled with their heights, show how high it goes on
 * Earth and here; the sentence says the same in words and is the one the 3D view shows (`logic/gravityJump.js`).
 */
import { el, svgEl } from '../../../engine/utils/dom.js';
import { prefersReducedMotion } from '../../../engine/utils/motion.js';
import { createButton } from '../../../engine/ui/Button.js';
import { EARTH_JUMP_CM, jumpNote, jumpRatio, jumpSeconds, jumpsFor, formatHeight, jumpCentimetres } from '../logic/gravityJump.js';

/** How high the astronaut goes on Earth, in pixels; the Moon's jump (about six times this) still fits the stage. */
const EARTH_LIFT_PX = 18;

const astronaut = () => svgEl('svg', { viewBox: '0 0 24 36', width: 24, height: 36, focusable: 'false' },
  svgEl('rect', { x: 5, y: 14, width: 14, height: 13, rx: 5, fill: '#fff', stroke: '#1d2444', 'stroke-width': 2 }),
  svgEl('circle', { cx: 12, cy: 9, r: 8, fill: '#fff', stroke: '#1d2444', 'stroke-width': 2 }),
  svgEl('rect', { x: 7.5, y: 6, width: 9, height: 6, rx: 3, fill: '#56b4e9' }),
  svgEl('path', { d: 'M9 26 V34 M15 26 V34 M5 17 L1.5 23 M19 17 L22.5 23', stroke: '#1d2444', 'stroke-width': 3, 'stroke-linecap': 'round', fill: 'none' }));

/**
 * @returns {{ el: HTMLElement, show: (body: { name: string, gravity: number }, options: { jump: boolean }) => void }} `show`
 *   redraws the marks for `body`; with `jump` the astronaut jumps at once (with less motion asked for, it is held at the top).
 */
export function createJumpView() {
  const jumper = el('span', { class: 'jumper' }, astronaut());
  const earthMark = el('span', { class: 'jumpmark jumpmark--earth' }, el('span', { text: `Earth ${formatHeight(EARTH_JUMP_CM)}` }));
  const hereMark = el('span', { class: 'jumpmark jumpmark--here' }, el('span', { class: 'jumpmark__height' }));
  const stage = el('div', { class: 'jumpstage', attrs: { 'aria-hidden': 'true' } }, earthMark, hereMark, jumper, el('span', { class: 'jumpstage__ground' }));
  const note = el('p', { class: 'weigh__jumpnote', attrs: { role: 'status' } });
  let current = null;

  /** Restarts the jump from the ground (the class is taken off and the layout read, or the same animation would not run again). */
  function jump() {
    jumper.classList.remove('is-jumping', 'is-held');
    void jumper.offsetWidth;
    jumper.classList.add(prefersReducedMotion() ? 'is-held' : 'is-jumping');
  }

  const root = el('section', { class: 'weigh__jump', attrs: { 'aria-label': 'Jumping here' } },
    stage, note, createButton({ label: 'Jump again', icon: '🦘', onClick: () => { if (current) jump(); } }));

  return {
    el: root,
    show(body, { jump: now }) {
      current = body;
      const lift = EARTH_LIFT_PX * jumpRatio(body.gravity);
      stage.style.setProperty('--lift', `${lift.toFixed(1)}px`);
      stage.style.setProperty('--earth-lift', `${EARTH_LIFT_PX}px`);
      stage.style.setProperty('--seconds', `${jumpSeconds(body.gravity).toFixed(2)}s`);
      stage.style.setProperty('--jumps', String(jumpsFor(body.gravity)));
      // On Earth the two marks are the same line, so only one is drawn.
      hereMark.hidden = jumpRatio(body.gravity) === 1;
      hereMark.firstChild.textContent = formatHeight(jumpCentimetres(body.gravity));
      note.textContent = jumpNote(body);
      jumper.classList.remove('is-jumping', 'is-held');
      if (now) jump();
    },
  };
}
