/**
 * Today's challenge: a round whose sums are fixed by the day and the level, so trying again is a fair race against your own best score.
 * Nothing leaves the device; "today" is the device's own date.
 */

/** @typedef {{ day: string, best: Partial<Record<'easy'|'medium'|'hard', number>> }} DailyRecord */

const two = (n) => String(n).padStart(2, '0');

/**
 * @param {Date} date
 * @returns {string} The date as the child's device sees it, e.g. "2026-12-22".
 */
export function dayKey(date) {
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/**
 * A seed for the day's sums (FNV-1a over the day and level), so each level has its own challenge each day.
 * @param {string} day From {@link dayKey}.
 * @param {string} levelId
 * @returns {number} A whole number from 0 to 2^32 - 1.
 */
export function dailySeed(day, levelId) {
  let hash = 0x811c9dc5;
  for (const char of `${day}:${levelId}`) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/**
 * @param {unknown} saved Whatever was saved (untrusted).
 * @param {string} day
 * @param {string} levelId
 * @returns {number|null} The best score on that day's challenge at that level, or null if it has not been played.
 */
export function bestOn(saved, day, levelId) {
  const score = saved?.day === day ? saved.best?.[levelId] : undefined;
  return Number.isInteger(score) && score >= 0 ? score : null;
}

/**
 * @param {unknown} saved
 * @param {string} day
 * @param {string} levelId
 * @param {number} score
 * @returns {{ record: DailyRecord, improved: boolean }} The record to save (only today's scores are kept) and whether this score is a new
 *   best for today.
 */
export function withScore(saved, day, levelId, score) {
  const before = bestOn(saved, day, levelId);
  const best = {};
  for (const id of ['easy', 'medium', 'hard']) {
    const earlier = bestOn(saved, day, id);
    if (earlier !== null) best[id] = earlier;
  }
  const improved = before === null || score > before;
  if (improved) best[levelId] = score;
  return { record: { day, best }, improved };
}
