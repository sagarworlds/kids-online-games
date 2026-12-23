import { el } from '../../../engine/utils/dom.js';
import { WEATHER } from '../logic/weather.js';
import { explainDay, NEED_LABELS } from '../logic/messages.js';
import { NEEDS } from '../logic/plants.js';
import { createPlantArt, moodFor } from './PlantArt.js';

/**
 * The plant journal: one entry for each day, with a drawing of the plant that evening, what was set and why it did what it did.
 *
 * @param {import('../logic/plants.js').PlantType} plant
 * @param {readonly import('../logic/simulation.js').DayLog[]} history
 * @returns {HTMLOListElement}
 */
export function createJournalList(plant, history) {
  return el('ol', { class: 'journal__list' }, ...history.map((log) => {
    const picture = createPlantArt(plant, { size: 80 });
    picture.update({ stage: log.stage, mood: moodFor(log) }, { animate: false });
    const change = log.healthChange;
    const sign = change > 0 ? `▲ +${change}` : change < 0 ? `▼ ${change}` : '＝ 0';
    return el('li', { class: 'entry' },
      el('div', { class: 'entry__art' }, picture.el),
      el('div', { class: 'entry__text' },
        el('h3', { class: 'entry__title', text: `Day ${log.day} · ${WEATHER[log.weather].icon} ${WEATHER[log.weather].label}` }),
        el('p', { class: 'entry__inputs', text: `You set: ${NEEDS.map((n) => `${NEED_LABELS[n].toLowerCase()} ${log.inputs[n]}`).join(', ')}` }),
        el('p', { class: 'entry__change', text: `Health ${sign} to ${log.health}. ${plant.stages[log.stage]}${log.advanced ? ' (it grew)' : ''}.` }),
        el('ul', { class: 'entry__why' }, ...explainDay(log, plant).map((line) => el('li', { text: line })))));
  }));
}
