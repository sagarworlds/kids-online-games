/**
 * A rupee amount as a child types it: up to six digits, with spaces around allowed. Anything else is not a number, which is a slip and not a
 * wrong answer, so the caller can ask again without using up a try.
 *
 * @param {unknown} typed
 * @returns {number|null} The amount, or null when what was typed is not one.
 */
export function parseAmount(typed) {
  const text = String(typed).trim();
  return /^\d{1,6}$/.test(text) ? Number(text) : null;
}
