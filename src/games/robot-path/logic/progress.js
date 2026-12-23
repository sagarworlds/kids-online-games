import { levelKey } from './levels.js';

/**
 * The grown-up difficulty lock (easy/medium/hard) maps onto the worlds. "Hard" covers both of the hardest ones: Space
 * (functions and gems) and Cave (conditions).
 * @param {'easy'|'medium'|'hard'|null} lock
 * @returns {readonly number[]|null} Ids of the worlds that may be played, or null when nothing is locked.
 */
export function worldsForLock(lock) {
  return { easy: [1], medium: [2], hard: [3, 4] }[lock] ?? null;
}

/**
 * Whether a level can be opened. Unlocking is derived from saved stars, so
 * progress persists with no extra data: a level opens once the one before it
 * has at least one star. With a difficulty lock, only the allowed worlds are
 * playable, and the first allowed level is always open so the child is never stuck.
 *
 * @param {{ id: number, world: number }[]} levels All levels, in order.
 * @param {number} levelId
 * @param {Record<string, number>} bestStars Saved stars by level key.
 * @param {readonly number[]|null} [allowedWorlds] From {@link worldsForLock}.
 * @returns {'open'|'locked'|'grown-up-locked'}
 */
export function levelStatus(levels, levelId, bestStars, allowedWorlds = null) {
  const level = levels.find((l) => l.id === levelId);
  if (!level) return 'locked';
  if (allowedWorlds !== null && !allowedWorlds.includes(level.world)) return 'grown-up-locked';

  const index = levels.indexOf(level);
  const previous = levels[index - 1];
  const firstAllowed = allowedWorlds !== null && (!previous || !allowedWorlds.includes(previous.world));
  if (!previous || firstAllowed) return 'open';
  return (bestStars[levelKey(previous.id)] ?? 0) >= 1 ? 'open' : 'locked';
}

/**
 * The level after this one, if the child is allowed to play it.
 * @param {{ id: number, world: number }[]} levels
 * @param {number} levelId
 * @param {readonly number[]|null} [allowedWorlds] From {@link worldsForLock}.
 * @returns {number|null} Id of the next level, or null at the end of the game / the allowed worlds.
 */
export function nextLevelId(levels, levelId, allowedWorlds = null) {
  const index = levels.findIndex((l) => l.id === levelId);
  const next = levels[index + 1];
  if (!next) return null;
  if (allowedWorlds !== null && !allowedWorlds.includes(next.world)) return null;
  return next.id;
}

/**
 * Counts for the level map header.
 * @param {{ id: number }[]} levels
 * @param {Record<string, number>} bestStars
 * @returns {{ stars: number, maxStars: number, completed: number }}
 */
export function summarise(levels, bestStars) {
  const earned = levels.map((l) => bestStars[levelKey(l.id)] ?? 0);
  return {
    stars: earned.reduce((a, b) => a + b, 0),
    maxStars: levels.length * 3,
    completed: earned.filter((s) => s > 0).length,
  };
}
