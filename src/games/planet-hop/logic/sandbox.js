/**
 * Build your own solar system: one orbit for each real planet, at its real distance. Any planet may go in any orbit, more than
 * once. How long a year lasts depends on the orbit, not on the planet (farther from the Sun is slower), so an orbit's year is
 * that of the planet really found there. Pure rules and sentences, no DOM.
 */
import { GameError } from '../../../engine/utils/errors.js';

/** Days in a year of ours, used to say long years in years. */
export const DAYS_PER_YEAR = 365.25;
/** Distances (in Earth-to-Sun distances) that split the zones a child is told about. */
const HOT_INSIDE_AU = 0.9;
const JUST_RIGHT_INSIDE_AU = 1.2;
const COLD_INSIDE_AU = 2;

const ZONE_SENTENCES = Object.freeze({
  hot: 'This close to the Sun it would be very hot.',
  right: 'Here water could stay liquid: just right for life as we know it.',
  cold: 'Here it is cold: water would mostly be frozen.',
  frozen: 'This far out, everything is freezing cold.',
});
/** Giant planets close to their star are really found around other stars, so putting one there is not silly. */
const HOT_GIANTS = new Set(['jupiter', 'saturn']);

/** @typedef {(string|null)[]} System The planet id in each orbit, from the Sun outwards; null for an empty orbit. */

/** @param {readonly object[]} planets @returns {System} All orbits empty, one for each real planet. */
export const emptySystem = (planets) => planets.map(() => null);

/** @param {readonly { id: string }[]} planets In orbit order. @returns {System} The real solar system. */
export const realSystem = (planets) => planets.map((planet) => planet.id);

/**
 * @param {System} system
 * @param {number} orbit From 0, the one nearest the Sun.
 * @param {string|null} planetId The planet to put there; null takes away what is there.
 * @returns {System} A new system.
 * @throws {GameError} 'BAD_ORBIT' for an orbit that does not exist.
 */
export function placePlanet(system, orbit, planetId) {
  if (!Number.isInteger(orbit) || orbit < 0 || orbit >= system.length) {
    throw new GameError('BAD_ORBIT', `There is no orbit ${orbit}`, { orbit, orbits: system.length });
  }
  return system.map((id, i) => (i === orbit ? planetId : id));
}

/** @param {number} days @returns {string} "88 days", "1.9 years", "165 years". */
export function formatYear(days) {
  if (days < DAYS_PER_YEAR - 1) return `${days} days`;
  const years = days / DAYS_PER_YEAR;
  if (years < 1.05) return '1 year';
  return `${years < 10 ? years.toFixed(1) : Math.round(years)} years`;
}

/** @param {{ distanceAU: number }} orbit The planet really found at that distance. @returns {'hot'|'right'|'cold'|'frozen'} */
export function zoneAt({ distanceAU }) {
  if (distanceAU < HOT_INSIDE_AU) return 'hot';
  if (distanceAU < JUST_RIGHT_INSIDE_AU) return 'right';
  return distanceAU < COLD_INSIDE_AU ? 'cold' : 'frozen';
}

/**
 * What to say about a planet that has just been put in an orbit.
 * @param {readonly { id: string, name: string, distanceAU: number, yearDays: number }[]} planets In orbit order.
 * @param {number} orbit From 0.
 * @param {string} planetId
 * @returns {string} e.g. "Earth in orbit 3: a year takes 1 year. That is where it really is. ..."
 * @throws {GameError} 'UNKNOWN_PLANET' or 'BAD_ORBIT'.
 */
export function describePlacement(planets, orbit, planetId) {
  const planet = planets.find((p) => p.id === planetId);
  if (!planet) throw new GameError('UNKNOWN_PLANET', `There is no planet "${planetId}"`, { planetId });
  const place = planets[orbit];
  if (!place) throw new GameError('BAD_ORBIT', `There is no orbit ${orbit}`, { orbit, orbits: planets.length });
  const zone = zoneAt(place);
  const parts = [`${planet.name} in orbit ${orbit + 1}: a year here lasts ${formatYear(place.yearDays)}.`];
  if (place.id === planet.id) parts.push('That is where it really is.');
  parts.push(ZONE_SENTENCES[zone]);
  if (zone === 'hot' && HOT_GIANTS.has(planet.id)) parts.push('Giant planets like this have been found close to other stars: they are called "hot Jupiters".');
  return parts.join(' ');
}

/**
 * Where a planet is on its ring after `days`, as an angle in radians from the right of the Sun, going round anticlockwise as the
 * real planets do seen from above the north. Each orbit starts a little further round, so a new system is not in a line.
 * @param {number} orbit From 0.
 * @param {number} yearDays The year of that orbit.
 * @param {number} days Since the start.
 * @returns {number}
 */
export const angleAt = (orbit, yearDays, days) => orbit * 0.8 + (2 * Math.PI * days) / yearDays;
