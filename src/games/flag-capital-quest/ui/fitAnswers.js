import { fitTexts } from '../../../engine/ui/fitText.js';

/** The class that gives each answer a row of its own (see `style.css`). */
const ONE_PER_ROW = 'trip__options--stacked';

const FIT = { text: '.option__label', box: '.option', source: 'flag-capital-quest:fit-answers' };

/**
 * Keeps every word of the answers whole, so no child reads "Botswan" and "a". A name that is a little too wide for its button is drawn
 * smaller; if one is still too wide at the smallest readable size ("Thiruvananthapuram" on a small phone), every answer gets a row of its own
 * instead, where it has the whole width. Call it when the answers are drawn, shown, or their width changes.
 *
 * @param {HTMLElement} options The element holding the answer buttons.
 * @returns {void}
 */
export function fitAnswers(options) {
  // Start side by side again: the question, or the screen, may have changed since the last time.
  options.classList.remove(ONE_PER_ROW);
  if (fitTexts(options, FIT).length === 0) return;
  options.classList.add(ONE_PER_ROW);
  fitTexts(options, FIT);
}
