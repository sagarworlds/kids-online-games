import { WOBBLE_MS } from './levels.js';

/** How quickly a car catches up with its target spot (larger is snappier). */
const EASE_PER_SECOND = 5;
/** How long the push after a right answer shows. */
const BOOST_SECONDS = 0.5;

/**
 * One car as it is drawn: it glides to where it should be and only ever forwards, with a push that fades after a right answer and a
 * wobble that fades after a wrong one.
 */
export function createCarMotion() {
  let shown = 0;
  let boost = 0;
  let wobble = 0;
  return {
    get shown() { return shown; },
    get boost() { return boost; },
    get wobble() { return wobble; },
    kick() { boost = 1; },
    shake() { wobble = 1; },
    /**
     * @param {number} dt Seconds.
     * @param {number} target How far along the car should be, 0 to 1.
     * @returns {number} How far it moved this time (never negative).
     */
    move(dt, target) {
      boost = Math.max(0, boost - dt / BOOST_SECONDS);
      wobble = Math.max(0, wobble - dt / (WOBBLE_MS / 1000));
      const next = shown + (target - shown) * (1 - Math.exp(-EASE_PER_SECOND * dt));
      const moved = Math.max(0, next - shown);
      shown = Math.max(shown, next);
      return moved;
    },
  };
}

/**
 * The scenery and wheels, which go faster the faster a car is moving. They stay still for children who ask for less motion.
 * @param {boolean} reduced
 */
export function createScenery(reduced) {
  let scroll = 0;
  let wheel = 0;
  return {
    get scroll() { return scroll; },
    get wheel() { return wheel; },
    /**
     * @param {number} dt Seconds.
     * @param {number} moved How far the fastest car moved in that time, in track lengths.
     */
    advance(dt, moved) {
      if (reduced) return;
      const speed = dt > 0 ? moved / dt : 0;
      scroll += (20 + speed * 2600) * dt;
      wheel += (3 + speed * 220) * dt;
    },
  };
}
