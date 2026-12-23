/**
 * The paint the child's own car can wear. Red is theirs from the start; the others are won with stars, the best stars of Easy, Medium and Hard
 * added up, so nine at most. The ghost is always grey, so none of these is.
 *
 * @typedef {{ id: string, label: string, hex: string, stars: number }} CarColour  `stars` is how many unlock it.
 */

/** @type {readonly Readonly<CarColour>[]} In the order they unlock. */
export const CAR_COLOURS = Object.freeze([
  Object.freeze({ id: 'red', label: 'Red', hex: '#e63946', stars: 0 }),
  Object.freeze({ id: 'blue', label: 'Blue', hex: '#2563c9', stars: 2 }),
  Object.freeze({ id: 'green', label: 'Green', hex: '#1f8a4c', stars: 4 }),
  Object.freeze({ id: 'purple', label: 'Purple', hex: '#8e44ad', stars: 6 }),
  Object.freeze({ id: 'gold', label: 'Gold', hex: '#f2a900', stars: 9 }),
]);

/**
 * @param {unknown} savedId What the save says was chosen (untrusted).
 * @param {number} stars How many stars have been won.
 * @returns {Readonly<CarColour>} That colour if it exists and has been won, otherwise the first one (red).
 */
export function chosenCar(savedId, stars) {
  return CAR_COLOURS.find((car) => car.id === savedId && car.stars <= stars) ?? CAR_COLOURS[0];
}

/**
 * @param {number} before Stars before a race.
 * @param {number} after Stars after it.
 * @returns {Readonly<CarColour>[]} The colours the race won.
 */
export function unlockedBetween(before, after) {
  return CAR_COLOURS.filter((car) => car.stars > before && car.stars <= after);
}

/**
 * The second player's car in a two-player race: blue, or red when the first player's car is blue, so the two never look alike. Stars do
 * not come into it, as it is not the child's own car.
 * @param {Readonly<CarColour>} first The first player's car.
 * @returns {Readonly<CarColour>}
 */
export function rivalCar(first) {
  return CAR_COLOURS.find((car) => car.id === (first.id === 'blue' ? 'red' : 'blue'));
}
