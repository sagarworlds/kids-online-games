import { GameError } from './errors.js';

/**
 * Helpers for content that changes once a day and is the same for everyone on that day (Number Ninja's today's challenge, Spot the
 * Difference's today's puzzle). Nothing is fetched and nothing leaves the device: "today" is the device's own calendar day, and a seed worked
 * out from the day gives the same round on every device.
 */

const DAY_FORMAT = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Whether `day` is a calendar day written as "YYYY-MM-DD" (2026-02-30 is not one).
 * @param {unknown} day
 * @returns {boolean}
 */
export function isDayKey(day) {
  const found = typeof day === 'string' ? DAY_FORMAT.exec(day) : null;
  if (!found) return false;
  const [, year, month, date] = found.map(Number);
  // Date rolls an impossible day over into the next month, so a real day comes back unchanged.
  const check = new Date(Date.UTC(year, month - 1, date));
  return check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === date;
}

/**
 * The calendar day of `date` on this device, as "YYYY-MM-DD". It is the local day, not the UTC day, so it turns over at the child's midnight.
 * @param {Date} [date] Defaults to now.
 * @returns {string}
 * @throws {GameError} 'BAD_DATE' when `date` is not a valid date.
 */
export function dayKey(date = new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) {
    throw new GameError('BAD_DATE', 'a day needs a valid date', { date: String(date) });
  }
  const two = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/**
 * A 32-bit seed from a piece of text (FNV-1a): the same text gives the same seed everywhere. Put the day in the text, and whatever should get
 * its own round that day (the game, the level).
 * @param {string} text
 * @returns {number} A whole number from 0 to 2^32 - 1.
 */
export function seedFromText(text) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}
