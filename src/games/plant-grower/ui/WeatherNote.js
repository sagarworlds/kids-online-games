import { el } from '../../../engine/utils/dom.js';
import { DAYS, WEATHER } from '../logic/weather.js';
import { effectiveInputs } from '../logic/simulation.js';

/**
 * Fills a morning's weather note. It comes first, before the sliders are touched, so the child can plan for it.
 *
 * @param {HTMLElement} banner
 * @param {number} day 1 to 7.
 * @param {import('../logic/weather.js').Weather} kind
 */
export function fillWeatherBanner(banner, day, kind) {
  const weather = WEATHER[kind];
  banner.className = `weatherbar weatherbar--${kind}`;
  banner.replaceChildren(
    el('span', { class: 'weatherbar__icon', text: weather.icon, attrs: { 'aria-hidden': 'true' } }),
    el('span', {}, el('strong', { text: `Day ${day} of ${DAYS}: ${weather.label}.` }), ` ${weather.effect}`));
}

/**
 * The line under the sliders: what a plant will really get once the weather has had its say.
 *
 * @param {import('../logic/simulation.js').Inputs} inputs
 * @param {import('../logic/weather.js').Weather} kind
 * @param {string} [who] e.g. "your cactus".
 * @returns {string} Empty on a sunny day, when the plant gets just what was set.
 */
export function weatherEffect(inputs, kind, who = 'your plant') {
  if (kind === 'sunny') return '';
  const e = effectiveInputs(inputs, kind);
  return `Because ${WEATHER[kind].because}, ${who} will get: water ${e.water}, sunlight ${e.sun}, fertiliser ${e.food}.`;
}
