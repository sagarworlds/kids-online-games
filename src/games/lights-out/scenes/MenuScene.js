import { LightsScene } from './LightsScene.js';
import { el, spaced } from '../../../engine/utils/dom.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { createLevelPicker } from '../../../engine/ui/LevelPicker.js';
import { startingLevel } from '../../../engine/utils/recommendLevel.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createViewSwitch } from '../../../engine/three/ViewToggle.js';
import { LEVELS, LEVEL_IDS, PUZZLES_PER_ROUND } from '../logic/levels.js';
import { VARIANTS, VARIANT_IDS, getVariant, starsKey } from '../logic/variants.js';

/** Menu: choose the way to play and the grid size (the level), see your best stars, start a round of five puzzles. */
export class MenuScene extends LightsScene {
  /** @param {{ variantId?: string }} [options] The way of playing the menu opens on: the one just played, say. */
  enter({ variantId = 'out' } = {}) {
    const { services } = this;
    const lock = services.settings.difficultyLock;
    let variant = getVariant(variantId);
    // Each way of playing keeps its own stars, so what the menu points out and shows follows the choice.
    const starsIn = () => {
      const { bestStars } = services.rewards.getSave(services.game.slug);
      return (id) => bestStars[starsKey(id, variant.id)] ?? 0;
    };
    // Open on the level the child is ready for (a grown-up's lock still decides). Changing the way of playing keeps the level chosen and only
    // moves the pointer.
    let levelId = startingLevel({ lock, levels: LEVEL_IDS, starsAt: starsIn() }).level;

    const intro = el('p', { class: 'menu__intro' });
    const pickerHost = el('div');
    const bestHost = el('section', { class: 'menu__best', attrs: { 'aria-label': 'Your best stars' } });
    const render = () => {
      const starsAt = starsIn();
      intro.textContent = variant.intro;
      pickerHost.replaceChildren(createLevelPicker({
        suggested: startingLevel({ lock, levels: LEVEL_IDS, starsAt }).suggested, value: levelId, lock,
        hints: Object.fromEntries(LEVEL_IDS.map((id) => [id, LEVELS[id].blurb])),
        onChange: (level) => { levelId = level; },
      }).el);
      bestHost.replaceChildren(el('h2', { text: variant.id === 'out' ? 'Your best' : `Your best at ${variant.label}` }),
        el('ul', {}, ...LEVEL_IDS.map((id) => {
          const earned = starsAt(id);
          return el('li', { attrs: { 'aria-label': `${LEVELS[id].label}: ${earned} of 3 stars` } },
            el('span', { text: LEVELS[id].label }),
            el('span', { class: 'menu__stars', html: ICONS.star.repeat(earned) + ICONS.starEmpty.repeat(3 - earned) }));
        })));
    };

    const games = el('fieldset', { class: 'segmented menu__games' }, el('legend', { text: 'Play' }), ...VARIANT_IDS.map((id) => el('div', { class: 'segmented__item' },
      el('input', { attrs: { type: 'radio', name: 'game', id: `game-${id}`, value: id, checked: id === variant.id }, on: { change: () => { variant = VARIANTS[id]; render(); } } }),
      el('label', { attrs: { for: `game-${id}` } }, ...spaced(el('span', { text: VARIANTS[id].label }), el('small', { text: VARIANTS[id].hint }))))));

    // Only offered where the device can do 3D. The choice is remembered for next time (see `createViewChoice`).
    const { view } = this.routes;
    const viewEl = createViewSwitch({ view, onChange: () => this.routes.menu({ variantId: variant.id }), notes: { '3d': 'In 3D view the jars stand on a table at night, which you can turn and zoom.', '2d': 'In 2D view the jars are a flat grid.' } });

    render();
    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.ui.append(hud.el, el('div', { class: 'menu' },
      el('h1', { class: 'menu__title', text: 'Lights Out' }),
      intro, games, pickerHost,
      el('p', { class: 'menu__note', text: `${PUZZLES_PER_ROUND} puzzles per round. Fewer taps earn more stars.` }),
      viewEl,
      createButton({ label: 'Start', icon: '▶', variant: 'primary', big: true, onClick: () => {
        services.audio.play('click');
        this.routes.play({ levelId, variantId: variant.id, index: 0, results: [] });
      } }),
      bestHost));
  }
}
