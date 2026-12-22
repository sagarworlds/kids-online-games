import { el } from '../../../engine/utils/dom.js';
import { ICONS } from '../../../engine/ui/icons.js';

const NOTES = Object.freeze({ first: 'first try', retry: 'after a retry', failed: 'not right' });

/**
 * The cell of a results table that says how one customer, or one shopping trip, went: a tick or a cross, and the words.
 *
 * @param {import('../logic/scoring.js').SaleStatus} status
 * @returns {HTMLElement}
 */
export function createStatusCell(status) {
  return el('td', { class: 'results__mark' },
    el('span', { html: status === 'failed' ? ICONS.cross : ICONS.check, attrs: { 'aria-hidden': 'true' } }),
    el('span', { text: ` ${NOTES[status]}` }));
}
