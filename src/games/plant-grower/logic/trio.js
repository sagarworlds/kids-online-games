import { LEVEL_IDS, roundKey } from './levels.js';
import { plantsFor } from './plants.js';
import { createPlant, isFinished, nextDay, roundScore, starsForHealth } from './simulation.js';

/**
 * The garden of three: three pots under one sky. Each plant keeps its own settings and health, and the week's weather falls on all
 * of them alike, so a rainy day helps one plant and drowns another. Pure, like the single plant's rules it is built on.
 *
 * @typedef {{ plant: import('./plants.js').PlantType, state: import('./simulation.js').PlantState }} Pot
 */

export const TRIO_SIZE = 3;

/**
 * The plants of the garden at a level: the three newest seeds the level offers, so Medium is sunflower, tomato and cactus and Hard
 * swaps the sunflower for rice. Empty at a level with fewer than three seeds.
 *
 * @param {readonly import('./plants.js').PlantType[]} plants
 * @param {import('./levels.js').LevelId} levelId
 * @returns {import('./plants.js').PlantType[]}
 */
export function trioPlants(plants, levelId) {
  const open = [...plantsFor(plants, levelId)].sort((a, b) => LEVEL_IDS.indexOf(a.unlock) - LEVEL_IDS.indexOf(b.unlock));
  return open.length >= TRIO_SIZE ? open.slice(-TRIO_SIZE) : [];
}

/** @param {readonly import('./plants.js').PlantType[]} plants @returns {Pot[]} A new seed in each pot. */
export const createPots = (plants) => plants.map((plant) => ({ plant, state: createPlant() }));

/**
 * One day in every pot, under the same weather.
 *
 * @param {readonly Pot[]} pots
 * @param {Record<string, import('./simulation.js').Inputs>} inputs Each pot's sliders, by plant id.
 * @param {import('./weather.js').Weather} weather
 * @returns {{ pots: Pot[], logs: import('./simulation.js').DayLog[] }} In the pots' order; the old pots are not changed.
 * @throws {import('../../../engine/utils/errors.js').GameError} As `nextDay`: a pot without settings, bad weather or a finished week.
 */
export function liveTrioDay(pots, inputs, weather) {
  const days = pots.map(({ plant, state }) => nextDay(state, inputs[plant.id], plant, weather));
  return { pots: pots.map(({ plant }, i) => ({ plant, state: days[i].state })), logs: days.map((day) => day.log) };
}

/** The weakest plant's stars: a garden is only as well looked after as that one. @param {readonly Pot[]} pots @returns {1|2|3} */
export const trioStars = (pots) => Math.min(...pots.map(({ state }) => starsForHealth(state.health)));

/** The average of the plants' scores, so it compares with a single plant's. @param {readonly Pot[]} pots */
export const trioScore = (pots) => Math.round(pots.reduce((sum, { state }) => sum + roundScore(state), 0) / pots.length);

/** @param {readonly Pot[]} pots @returns {boolean} True after the seventh day. */
export const isTrioFinished = (pots) => pots.every(({ state }) => isFinished(state));

/** Where the garden's stars are saved, apart from the single plants'. @param {import('./levels.js').LevelId} levelId */
export const trioKey = (levelId) => roundKey('garden', levelId);
