/**
 * The bonus after a habitat, "Close the loop": one of its food chains, then the animal at its end dies, decomposers break down what is
 * left, the goodness goes back into the ground and new plants grow from it. The child taps the steps in order. Pure rules and
 * sentences, no DOM.
 */
import { invalidData } from '../../../engine/utils/errors.js';

const FILE = 'cleanup.json';
const isText = (v) => typeof v === 'string' && v.trim() !== '';
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);
/** "a fox", "an eagle". Every name in the game follows the simple rule. */
const withArticle = (name) => `${/^[aeiou]/i.test(name) ? 'an' : 'a'} ${name}`;

/**
 * @typedef {{ id: string, plural: string, icon: string, fact: string }} Cleaner
 * @typedef {{ cleaners: Map<string, Cleaner>, places: Record<string, { ground: string, icon: string, crew: string[] }> }} Cleanup
 * @typedef {{ id: string, icon: string, text: string, question: string }} Step  `question` is asked after a wrong tap when this step
 *   is the one that comes next.
 * @typedef {{ steps: Step[], closing: string, cleaners: Cleaner[] }} Loop
 */

/**
 * @param {any} data
 * @param {readonly { id: string }[]} places The game's places: each needs a clean-up crew.
 * @returns {Cleanup}
 * @throws {import('../../../engine/utils/errors.js').GameError} 'INVALID_DATA'
 */
export function validateCleanup(data, places) {
  if (!Array.isArray(data?.cleaners) || data.cleaners.length === 0) invalidData(FILE, 'cleaners', 'must be a non-empty array');
  const cleaners = new Map();
  data.cleaners.forEach((cleaner, i) => {
    const at = `cleaners[${i}]`;
    for (const field of ['id', 'plural', 'icon', 'fact']) if (!isText(cleaner?.[field])) invalidData(FILE, `${at}.${field}`, 'must be a non-empty string');
    if (cleaners.has(cleaner.id)) invalidData(FILE, `${at}.id`, `"${cleaner.id}" appears twice`);
    cleaners.set(cleaner.id, cleaner);
  });
  const used = new Set();
  for (const { id } of places) {
    const at = `places.${id}`;
    const place = data.places?.[id];
    for (const field of ['ground', 'icon']) if (!isText(place?.[field])) invalidData(FILE, `${at}.${field}`, 'must be a non-empty string');
    if (!Array.isArray(place.crew) || place.crew.length !== 2 || place.crew[0] === place.crew[1]) invalidData(FILE, `${at}.crew`, 'must name two different cleaners');
    for (const cleaner of place.crew) {
      if (!cleaners.has(cleaner)) invalidData(FILE, `${at}.crew`, `"${cleaner}" is not one of the cleaners`);
      used.add(cleaner);
    }
  }
  for (const id of cleaners.keys()) if (!used.has(id)) invalidData(FILE, 'cleaners', `"${id}" is in no place's crew`);
  return { cleaners, places: data.places };
}

/** Every way up the required links from a plant to an animal that nothing eats. The data has no loops, so this ends. */
function chainsFrom(id, links) {
  const eaters = links.filter((link) => link.from === id);
  if (eaters.length === 0) return [[id]];
  return eaters.flatMap((link) => chainsFrom(link.to, links).map((rest) => [id, ...rest]));
}

/**
 * The chain the loop is built from: the shortest one with a plant and at least two animals, which is easy to follow; if the
 * habitat has none, its longest. Ties go to the first in the data, so a habitat always gives the same loop.
 * @param {import('./habitats.js').Habitat} habitat
 * @param {Map<string, import('./organisms.js').Organism>} lookup
 * @returns {string[]} Organism ids, the plant first.
 */
export function pickChain(habitat, lookup) {
  const chains = habitat.organisms.filter((id) => lookup.get(id).role === 'producer').flatMap((id) => chainsFrom(id, habitat.required));
  const long = chains.filter((chain) => chain.length >= 3).sort((a, b) => a.length - b.length);
  return long[0] ?? [...chains].sort((a, b) => b.length - a.length)[0];
}

/**
 * @param {import('./habitats.js').Habitat} habitat
 * @param {Map<string, import('./organisms.js').Organism>} lookup
 * @param {Cleanup} cleanup
 * @returns {Loop} The steps in their right order (the first is the plant) and the sentence that closes the loop.
 */
export function buildLoop(habitat, lookup, cleanup) {
  const [plant, ...animals] = pickChain(habitat, lookup).map((id) => lookup.get(id));
  const top = animals.at(-1);
  const place = cleanup.places[habitat.place];
  const [first, second] = place.crew.map((id) => cleanup.cleaners.get(id));

  const steps = [
    { id: 'plant', icon: plant.icon, text: `It all starts with ${plant.plural} growing in the sunshine.`, question: 'Where does the chain start?' },
    ...animals.map((animal, i) => {
      const food = i === 0 ? plant : animals[i - 1];
      return { id: `eats-${animal.id}`, icon: animal.icon, text: `${capital(animal.plural)} eat ${food.plural}.`, question: `Who eats ${food.plural}?` };
    }),
    { id: 'death', icon: '🍂', text: `One day ${withArticle(top.name.toLowerCase())} dies.`, question: `What happens to ${withArticle(top.name.toLowerCase())} in the end?` },
    {
      id: 'crew', icon: first.icon === second.icon ? first.icon : `${first.icon}${second.icon}`,
      text: `${capital(first.plural)} and ${second.plural} break down what is left. They are decomposers.`, question: 'Who cleans up what is left?',
    },
    { id: 'ground', icon: place.icon, text: `The goodness goes back into the ${place.ground}.`, question: 'Where does the goodness go?' },
  ];
  return { steps, closing: `And that goodness helps new ${plant.plural} grow. The loop is closed!`, cleaners: [first, second] };
}

/**
 * One tap on a step.
 * @param {Loop} loop
 * @param {number} placed How many steps are already in place (at least 1: the plant).
 * @param {string} stepId The step that was tapped.
 * @returns {{ right: boolean, placed: number, done: boolean, message: string }} A wrong tap changes nothing and gives the question
 *   that leads to the right one.
 */
export function tryStep(loop, placed, stepId) {
  const next = loop.steps[placed];
  if (!next || stepId !== next.id) return { right: false, placed, done: !next, message: next ? `Not yet. ${next.question}` : loop.closing };
  const done = placed + 1 === loop.steps.length;
  return { right: true, placed: placed + 1, done, message: done ? `${next.text} ${loop.closing}` : `Yes! ${next.text}` };
}
