import { el, spaced } from '../../../engine/utils/dom.js';
import { formatMoney } from '../logic/currency.js';

/** Radio buttons with the same name are one group across the whole page, so each shelf has names of its own. */
let shelfCount = 0;

/**
 * The shop's shelves: for each thing on the list, the price tags to choose between. Native radio buttons, so arrow keys, focus and screen
 * readers work without extra code, and each thing is a named group.
 *
 * @param {{
 *   trip: import('../logic/shopping.js').Trip,
 *   currency: import('../logic/currency.js').Currency,
 *   onChange?: () => void
 * }} options
 * @returns {{
 *   el: HTMLElement,
 *   picks: () => import('../logic/shopping.js').Picks,
 *   select: (picks: number[]) => void,
 *   lock: () => void
 * }} `select` chooses tags for the child (the cheapest basket, when it is shown); `lock` stops any more changes once it is paid for.
 */
export function createShelf({ trip, currency, onChange }) {
  const shelf = `shelf-${shelfCount++}`;
  const tags = trip.lines.map((line, i) => line.prices.map((price, j) => el('input', {
    attrs: { type: 'radio', name: `${shelf}-${i}`, id: `${shelf}-${i}-${j}`, value: j },
    on: { change: () => onChange?.() },
  })));

  const groups = trip.lines.map((line, i) => el('fieldset', { class: 'shelf__group' },
    el('legend', { text: line.quantity > 1 ? `${line.name} × ${line.quantity}` : line.name }),
    el('div', { class: 'shelf__tags' }, ...line.prices.map((price, j) => el('div', { class: 'tag' }, tags[i][j],
      el('label', { attrs: { for: tags[i][j].id } },
        el('span', { class: 'tag__icon', text: line.icon, attrs: { 'aria-hidden': 'true' } }),
        // "each" sits under the price, so a tag stays one shape whatever it costs.
        el('span', { class: 'tag__price' }, ...spaced(el('span', { text: formatMoney(price, currency) }), line.quantity > 1 ? el('small', { text: 'each' }) : null))))))));

  return {
    el: el('section', { class: 'shelf', attrs: { 'aria-label': 'The shelf' } }, el('h2', { class: 'shop__heading', text: 'On the shelf' }), ...groups),
    picks: () => tags.map((group) => {
      const chosen = group.findIndex((input) => input.checked);
      return chosen === -1 ? null : chosen;
    }),
    select: (picks) => picks.forEach((j, i) => { tags[i][j].checked = true; }),
    lock: () => tags.flat().forEach((input) => { input.disabled = true; }),
  };
}
