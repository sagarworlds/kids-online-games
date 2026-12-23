/**
 * What surrounds a case: the counters in the header, the heading on the file, and the ways on once it is solved. A case from the
 * case files and one made by a friend differ only here, so `CaseScene` (and its 3D subclass) treat them the same way.
 */
import { createButton } from '../../../engine/ui/Button.js';
import { CASES_PER_ROUND } from '../logic/levels.js';

/**
 * @typedef {{
 *   stats: { id: string, label: string, value: string|number }[], heading: string,
 *   actions: (result: import('./DetectiveScene.js').CaseResult) => HTMLElement[]
 * }} CaseFrame `actions` makes the buttons shown once the case is solved; the first is the usual way on.
 */

/** @returns {CaseFrame} For case `round.index` of the case files. */
function caseFilesFrame(round, routes) {
  const last = round.index + 1 >= round.puzzles.length;
  return {
    stats: [
      { id: 'case', label: 'Case', value: `${round.index + 1}/${CASES_PER_ROUND}` },
      { id: 'clean', label: 'First try', value: round.results.filter((r) => r.firstTry).length },
    ],
    heading: `Case file #${round.index + 1}`,
    actions: (result) => [createButton({
      label: last ? 'See results' : 'Next case', icon: '▶', variant: 'primary', big: true,
      onClick: () => {
        const next = { ...round, index: round.index + 1, results: [...round.results, result] };
        if (last) routes.results(next);
        else routes.play(next);
      },
    })],
  };
}

/** @returns {CaseFrame} For a case a friend made: nothing is counted or saved. */
function madeCaseFrame(routes) {
  return {
    stats: [],
    heading: 'A case from your friend',
    actions: () => [
      createButton({ label: 'Make one back', icon: '✏️', variant: 'primary', big: true, onClick: () => routes.make() }),
      createButton({ label: 'Menu', onClick: () => routes.menu() }),
    ],
  };
}

/**
 * @param {import('./DetectiveScene.js').Round} round
 * @param {import('./DetectiveScene.js').Routes} routes
 * @returns {CaseFrame}
 */
export const caseFrame = (round, routes) => (round.made ? madeCaseFrame(routes) : caseFilesFrame(round, routes));
