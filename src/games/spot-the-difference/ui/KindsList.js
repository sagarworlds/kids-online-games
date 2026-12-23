import { el } from '../../../engine/utils/dom.js';
import { countTypes } from '../logic/labels.js';

/**
 * The "What you spotted" panel of a results screen: each kind of difference found, with how many.
 * @param {readonly string[]} types One entry for each difference found.
 * @returns {HTMLElement}
 */
export function createKindsList(types) {
  return el('section', { class: 'found', attrs: { 'aria-label': 'Kinds of difference you found' } },
    el('h2', { text: 'What you spotted' }),
    el('ul', { class: 'found__list' }, ...countTypes(types).map((k) => el('li', { class: 'kind' },
      el('span', { class: 'kind__icon', text: k.icon, attrs: { 'aria-hidden': 'true' } }),
      el('span', { class: 'kind__name', text: k.name }),
      el('span', { class: 'kind__count', text: `× ${k.count}` })))));
}
