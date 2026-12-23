/**
 * Keyboard play without typing: the arrow keys move a ring from bubble to bubble, in the order they appeared, so every bubble can be
 * reached however they drift.
 *
 * @param {readonly import('./bubbleFactory.js').Bubble[]} bubbles
 * @param {number|null} currentId The ringed bubble, or the one just popped; null for none yet.
 * @param {1|-1} step Forwards or back.
 * @returns {number|null} The id to ring next, or null when there are no bubbles.
 */
export function nextSelection(bubbles, currentId, step) {
  if (bubbles.length === 0) return null;
  const ids = bubbles.map((bubble) => bubble.id).sort((a, b) => a - b);
  const forwards = step > 0 ? ids : ids.reverse();
  const after = currentId === null ? forwards[0] : forwards.find((id) => (id - currentId) * step > 0);
  return after ?? forwards[0];
}

/**
 * The bubble carrying a letter or akshar that is nearest to a point (the slot that is being filled), so with repeated
 * letters the one closest to where it is going goes first.
 *
 * @param {readonly import('./bubbleFactory.js').Bubble[]} bubbles
 * @param {string} unit
 * @param {{ x: number, y: number }} from
 * @returns {import('./bubbleFactory.js').Bubble|null} null when no bubble carries it.
 */
export function nearestWithUnit(bubbles, unit, from) {
  let best = null;
  let bestDistance = Infinity;
  for (const bubble of bubbles) {
    if (bubble.letter !== unit) continue;
    const d = Math.hypot(bubble.x - from.x, bubble.y - from.y);
    if (d < bestDistance) {
      best = bubble;
      bestDistance = d;
    }
  }
  return best;
}

/**
 * Keyboard play in English: typing a letter pops the nearest bubble with that letter.
 *
 * @param {readonly import('./bubbleFactory.js').Bubble[]} bubbles
 * @param {string} key What was typed (any case).
 * @param {{ x: number, y: number }} from
 * @returns {import('./bubbleFactory.js').Bubble|null} null if the key is not a letter or no bubble has it.
 */
export function nearestWithLetter(bubbles, key, from) {
  if (typeof key !== 'string' || !/^[a-zA-Z]$/.test(key)) return null;
  return nearestWithUnit(bubbles, key.toLowerCase(), from);
}
