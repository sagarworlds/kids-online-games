import { el } from '../../../engine/utils/dom.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { criteriaFor } from '../logic/scoring.js';

/**
 * The stars and the list of what earned them, shared by the results of a level and of a friend's level.
 */

/** @param {number} stars 0 to 3. @returns {HTMLElement} Three stars, the earned ones popping in. */
export function createStarRow(stars) {
  return el('div', { class: 'result__stars', attrs: { role: 'img', 'aria-label': `${stars} out of 3 stars` } },
    ...[1, 2, 3].map((n) => el('span', {
      class: n <= stars ? 'pop-in' : '',
      style: { 'animation-delay': `${n * 0.18}s` },
      html: n <= stars ? ICONS.star : ICONS.starEmpty,
    })));
}

/**
 * @param {import('../logic/scoring.js').RunResult} run
 * @returns {HTMLElement} One line per goal of the level, met or not yet.
 */
export function createChecklist(run) {
  const describe = {
    goal: () => 'Reached the battery',
    par: () => `Used ${run.par} blocks or fewer (you used ${run.blocks})`,
    gems: () => `Collected every gem (${run.collected} of ${run.totalGems})`,
  };
  return el('ul', { class: 'criteria' }, ...criteriaFor(run).filter((c) => c.applicable).map((c) =>
    el('li', { class: c.met ? 'is-met' : 'is-missed' },
      el('span', { class: 'criteria__mark', text: c.met ? '✔' : '✖', attrs: { 'aria-hidden': 'true' } }),
      el('span', { text: `${c.met ? '' : 'Not yet: '}${describe[c.id]()}` }))));
}
