import { DetectiveScene } from './DetectiveScene.js';
import { el } from '../../../engine/utils/dom.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { createLevelPicker } from '../../../engine/ui/LevelPicker.js';
import { startingLevel, starsByLevel } from '../../../engine/utils/recommendLevel.js';
import { createButton } from '../../../engine/ui/Button.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { createViewSwitch } from '../../../engine/three/ViewToggle.js';
import { LEVELS, LEVEL_IDS, CASES_PER_ROUND } from '../logic/levels.js';
import { generateRound } from '../logic/generatorRegistry.js';

/** Menu: choose a level, see your best stars, and open a round of ten cases. */
export class MenuScene extends DetectiveScene {
  enter() {
    const { services } = this;
    const lock = services.settings.difficultyLock;
    // Open on the level the child is ready for (a grown-up's lock still decides); the picker points it out.
    const start = startingLevel({ lock, levels: LEVEL_IDS, starsAt: starsByLevel(services.rewards.getSave(services.game.slug).bestStars) });
    let levelId = start.level;

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    const picker = createLevelPicker({
      suggested: start.suggested,
      value: levelId, lock,
      hints: Object.fromEntries(LEVEL_IDS.map((id) => [id, LEVELS[id].blurb])),
      onChange: (level) => { levelId = level; },
    });

    const { bestStars } = services.rewards.getSave(services.game.slug);
    const best = el('ul', {}, ...LEVEL_IDS.map((id) => {
      const earned = bestStars[id] ?? 0;
      return el('li', { attrs: { 'aria-label': `${LEVELS[id].label}: ${earned} of 3 stars` } },
        el('span', { text: LEVELS[id].label }),
        el('span', { class: 'menu__stars', html: ICONS.star.repeat(earned) + ICONS.starEmpty.repeat(3 - earned) }));
    }));

    // Only offered where the device can do 3D. The choice is remembered for next time (see `createViewChoice`).
    const { view } = this.routes;
    const viewEl = createViewSwitch({ view, onChange: () => this.routes.menu(), notes: { '3d': 'In 3D view the pattern is a row or a grid of solids on pedestals: turn them, and tap one to hear its name.', '2d': 'In 2D view the pattern is a flat picture.' } });

    this.ui.append(hud.el, el('div', { class: 'menu' },
      el('h1', { class: 'menu__title', text: 'Pattern Detective' }),
      el('p', { class: 'menu__intro', text: `Every case is a pattern with a piece missing. Work out the rule and pick what comes next! ${CASES_PER_ROUND} cases per round.` }),
      picker.el,
      viewEl,
      createButton({ label: 'Open the case files', icon: '🔍', variant: 'primary', big: true, onClick: () => {
        services.audio.play('click');
        this.routes.play({ levelId, puzzles: generateRound(levelId, CASES_PER_ROUND, services.rng), index: 0, results: [] });
      } }),
      createButton({ label: 'Make a pattern for a friend', icon: '✏️', onClick: () => {
        services.audio.play('click');
        this.routes.make();
      } }),
      el('section', { class: 'menu__best', attrs: { 'aria-label': 'Your best stars' } }, el('h2', { text: 'Your best' }), best)));
  }
}
