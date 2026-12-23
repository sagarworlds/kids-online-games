/**
 * Today's challenge: a round whose sums are fixed by the day and the level, so trying again is a fair race against your own best score.
 * Nothing leaves the device; "today" is the device's own date.
 */

import { seedFromText } from '../../../engine/utils/daily.js';

export { dayKey } from '../../../engine/utils/daily.js';

/** @typedef {{ day: string, best: Partial<Record<'easy'|'medium'|'hard', number>> }} DailyRecord */

/**
 * A seed for the day's sums, so each level has its own challenge each day.
 * @param {string} day From `dayKey`.
 * @param {string} levelId
 * @returns {number} A whole number from 0 to 2^32 - 1.
 */
export function dailySeed(day, levelId) {
  return seedFromText(`${day}:${levelId}`);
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
