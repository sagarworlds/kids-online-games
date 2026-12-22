import { el } from '../../../engine/utils/dom.js';
import { shareOut } from '../logic/sharing.js';
import { createEmptyPlate, createSharePie, createWholePie } from './SharePie.js';

/**
 * The pizzas to share and the friends' plates. `show` cuts every pizza and hands the slices round, one each in turn: each friend's plate then
 * holds their slices (more than one pizza's worth makes a second pie), and whatever could not be handed round stays with the pizzas.
 *
 * @param {{ problem: import('../logic/sharing.js').Problem, names: readonly string[] }} options `names` has one name for each friend.
 * @returns {{ pizzas: HTMLElement, plates: HTMLElement, show: (cut: number) => void }} `cut` 0 is the start: whole pizzas, empty plates.
 */
export function createShareBoard({ problem, names }) {
  const pizzas = el('div', { class: 'share__pizzas', attrs: { role: 'img' } });
  const plates = el('ul', { class: 'share__plates', attrs: { 'aria-label': 'Plates' } });

  function show(cut) {
    const { each, left } = cut ? shareOut(problem, cut) : { each: 0, left: 0 };
    const taken = each * problem.friends;
    pizzas.setAttribute('aria-label', describePizzas(problem.pizzas, cut, left));
    pizzas.replaceChildren(...Array.from({ length: problem.pizzas }, (_, p) =>
      // The slices handed round are taken from the first pizza on, so the left-overs sit on the last.
      (cut ? createSharePie({ slices: cut, from: Math.max(0, taken - p * cut), to: cut }) : createWholePie())));
    plates.replaceChildren(...names.map((name) => plate(name, each, cut)));
  }

  show(0);
  return { pizzas, plates, show };
}

function plate(name, slices, cut) {
  const pies = slices
    ? Array.from({ length: Math.ceil(slices / cut) }, (_, p) => createSharePie({ slices: cut, to: slices - p * cut }))
    : [createEmptyPlate()];
  return el('li', { class: 'plate' },
    el('div', { class: 'plate__pies' }, ...pies),
    el('span', { class: 'plate__name', text: name }),
    el('span', { class: 'plate__count', text: `${slices} ${slices === 1 ? 'slice' : 'slices'}` }));
}

/** What a screen reader hears for the row of pizzas. */
function describePizzas(count, cut, left) {
  const many = `${count} ${count === 1 ? 'pizza' : 'pizzas'}`;
  if (cut === 0) return `${many}, not cut yet`;
  const rest = left === 0 ? 'every slice handed round' : `${left} ${left === 1 ? 'slice' : 'slices'} left over`;
  return `${many}, cut into ${cut}, ${rest}`;
}
