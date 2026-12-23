import { HopScene } from './HopScene.js';
import { el, spaced } from '../../../engine/utils/dom.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { createLevelPicker } from '../../../engine/ui/LevelPicker.js';
import { startingLevel } from '../../../engine/utils/recommendLevel.js';
import { createViewSwitch } from '../../../engine/three/ViewToggle.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { LEVELS, LEVEL_IDS, MODES, MODE_IDS, levelKey, starsAtLevel } from '../logic/levels.js';
import { rankFor } from '../logic/scoring.js';

/** Menu: your rank, a level, the three ways to play (with the stars you have for each at this level) and the solar system builder. */
export class MenuScene extends HopScene {
  enter() {
    const { services } = this;
    const lock = services.settings.difficultyLock;
    // Open on the level the child is ready for (a grown-up's lock still decides); the picker points it out.
    const start = startingLevel({ lock, levels: LEVEL_IDS, starsAt: (id) => starsAtLevel(services.rewards.getSave(services.game.slug).bestStars, id) });
    let levelId = start.level;

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    const modesEl = el('div', { class: 'modes' });
    const drawModes = () => {
      const { bestStars } = services.rewards.getSave(services.game.slug);
      modesEl.replaceChildren(...MODE_IDS.map((mode) => {
        const earned = bestStars[levelKey(mode, levelId)] ?? 0;
        return el('button', {
          class: 'mode', attrs: { type: 'button', 'aria-label': `${MODES[mode].label}. ${MODES[mode].blurb}. ${earned} of 3 stars at ${LEVELS[levelId].label}.` },
          on: { click: () => { services.audio.play('click'); this.routes.play({ mode, levelId }); } },
        },
        ...spaced(
          el('span', { class: 'mode__icon', text: MODES[mode].icon, attrs: { 'aria-hidden': 'true' } }),
          el('span', { class: 'mode__label', text: MODES[mode].label }),
          el('span', { class: 'mode__blurb', text: MODES[mode].blurb }),
          el('span', { class: 'menu__stars', html: ICONS.star.repeat(earned) + ICONS.starEmpty.repeat(3 - earned), attrs: { 'aria-hidden': 'true' } })));
      }));
    };
    const picker = createLevelPicker({
      suggested: start.suggested,
      value: levelId, lock,
      hints: Object.fromEntries(LEVEL_IDS.map((id) => [id, LEVELS[id].blurb])),
      onChange: (level) => { levelId = level; drawModes(); },
    });
    drawModes();

    // Only offered where the device can do 3D. Choosing is remembered for next time (see `createViewChoice`).
    const { view } = this.routes;
    const viewEl = createViewSwitch({ view, onChange: () => this.routes.menu(), notes: { '3d': 'In 3D view: Line them up and Weigh-in. The quiz and the builder stay flat.', '2d': 'In 2D view: everything is flat.' } });

    const total = services.rewards.starsFor(services.game.slug);
    const { rank, next, starsToNext } = rankFor(total);
    this.ui.append(hud.el, el('div', { class: 'menu' },
      el('h1', { class: 'menu__title', text: 'Planet Hop' }),
      el('p', { class: 'menu__intro', text: 'Put the planets in order, find out how heavy you would feel on each one, and test what you know!' }),
      el('p', { class: 'menu__rank' }, el('strong', { text: `Rank: ${rank.label}` }), next ? ` (${starsToNext} more ${starsToNext === 1 ? 'star' : 'stars'} to ${next.label})` : ' (the top rank!)'),
      picker.el, modesEl,
      // Free play, not one of the modes: it has no level and earns no stars.
      createButton({ label: 'Build your own solar system', icon: '🛠️', onClick: () => { services.audio.play('click'); this.routes.build(); } }),
      viewEl));
  }
}
