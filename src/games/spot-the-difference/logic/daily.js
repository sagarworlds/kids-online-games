/**
 * Today's puzzle: one round of five pictures (a mix of the places) that is the same for everyone who plays on that day at that level.
 * Only the day's best stars are remembered, in the save's `extra.daily`; nothing leaves the device.
 */
import { GameError } from '../../../engine/utils/errors.js';
import { isDayKey, seedFromText } from '../../../engine/utils/daily.js';
import { LEVEL_IDS } from './levels.js';

/** @typedef {{ day: string|null, stars: Partial<Record<'easy'|'medium'|'hard', 1|2|3>> }} DailyRecord */

const STARS = [1, 2, 3];
const isPlainObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);

function requireDay(day) {
  if (!isDayKey(day)) throw new GameError('BAD_DAY', `"${day}" is not a day written as YYYY-MM-DD`, { day });
}

function requireLevel(levelId) {
  if (!LEVEL_IDS.includes(levelId)) throw new GameError('UNKNOWN_LEVEL', `There is no level "${levelId}"`, { levelId });
}

/**
 * The seed of a day's round at a level. Everyone gets the same one, so everyone gets the same five pictures.
 * @param {string} day "YYYY-MM-DD", from `dayKey`.
 * @param {string} levelId
 * @returns {number}
 * @throws {GameError} 'BAD_DAY' or 'UNKNOWN_LEVEL'.
 */
export function dailyRoundSeed(day, levelId) {
  requireDay(day);
  requireLevel(levelId);
  return seedFromText(`${day}:spot-the-difference:${levelId}`);
}

/**
 * The record of the last day played, read with care: a save is untrusted, so anything not well formed counts as nothing.
 * @param {unknown} extra The save's `extra`.
 * @returns {DailyRecord}
 */
export function readDaily(extra) {
  const record = extra?.daily;
  if (!isDayKey(record?.day) || !isPlainObject(record.stars)) return { day: null, stars: {} };
  const stars = {};
  for (const id of LEVEL_IDS) {
    if (Object.hasOwn(record.stars, id) && STARS.includes(record.stars[id])) stars[id] = record.stars[id];
  }
  return { day: record.day, stars };
}

/**
 * @param {unknown} extra
 * @param {string} day
 * @param {string} levelId
 * @returns {number} The best stars got on that day's puzzle at that level, or 0 if it has not been finished.
 */
export function dailyStarsOn(extra, day, levelId) {
  const record = readDaily(extra);
  return record.day === day && Object.hasOwn(record.stars, levelId) ? record.stars[levelId] : 0;
}

/**
 * Adds a finished round of a day's puzzle to the save. Only the best stars of each level are kept, and a new day starts again.
 * @param {unknown} extra
 * @param {string} day The day of the puzzle that was played.
 * @param {string} levelId
 * @param {number} stars
 * @returns {Record<string, unknown>} A new `extra` with the rest of it unchanged.
 * @throws {GameError} 'BAD_DAY', 'UNKNOWN_LEVEL' or 'BAD_STARS'.
 */
export function withDailyStars(extra, day, levelId, stars) {
  requireDay(day);
  requireLevel(levelId);
  if (!STARS.includes(stars)) throw new GameError('BAD_STARS', `stars must be 1, 2 or 3 (got ${stars})`, { day, levelId, stars });
  const base = isPlainObject(extra) ? extra : {};
  const record = readDaily(base);
  const kept = record.day === day ? record.stars : {};
  return { ...base, daily: { day, stars: { ...kept, [levelId]: Math.max(kept[levelId] ?? 0, stars) } } };
}
