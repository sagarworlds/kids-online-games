import { PizzaScene } from './PizzaScene.js';
import { el } from '../../../engine/utils/dom.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { createLevelPicker } from '../../../engine/ui/LevelPicker.js';
import { startingLevel, starsByLevel } from '../../../engine/utils/recommendLevel.js';
import { createButton } from '../../../engine/ui/Button.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { createViewSwitch } from '../../../engine/three/ViewToggle.js';
import { LEVELS, LEVEL_IDS, CUSTOMERS_PER_ROUND } from '../logic/levels.js';
import { generateRound } from '../logic/orderGenerator.js';
import { starsKey } from '../logic/scoring.js';

const INTRO = 'Customers order a fraction of a pizza, like 3/8 pepperoni. Pick a topping and tap slices to cover exactly that much!';
const CUT_INTRO = 'The pizza arrives whole. Cut it so the slices can make the fraction that is ordered, then add the toppings!';

/** Menu: choose a level, and whether to cut the pizzas yourself, see your best stars, open the shop for a round of eight customers. */
export class MenuScene extends PizzaScene {
  /** @param {{ cut?: boolean }} [options] `cut` opens the menu with cut-it-yourself already chosen. */
  enter({ cut = false } = {}) {
    const { services } = this;
    const lock = services.settings.difficultyLock;
    let cutting = cut;

    // Cut-it-yourself keeps its own stars (`starsKey`), so what the menu points out and shows follows the choice.
    const starsIn = () => {
      const { bestStars } = services.rewards.getSave(services.game.slug);
      return (id) => bestStars[starsKey(id, cutting)] ?? 0;
    };
    // Open on the level the child is ready for (a grown-up's lock still decides). Switching the cutting on keeps the level the child has chosen
    // and only moves the pointer.
    let levelId = startingLevel({ lock, levels: LEVEL_IDS, starsAt: starsIn() }).level;

    const intro = el('p', { class: 'menu__intro' });
    const pickerHost = el('div');
    const bestHost = el('section', { class: 'menu__best', attrs: { 'aria-label': 'Your best stars' } });

    const renderChoice = () => {
      const starsAt = starsIn();
      intro.textContent = cutting ? CUT_INTRO : INTRO;
      pickerHost.replaceChildren(createLevelPicker({
        suggested: startingLevel({ lock, levels: LEVEL_IDS, starsAt }).suggested, value: levelId, lock,
        hints: Object.fromEntries(LEVEL_IDS.map((id) => [id, LEVELS[id].blurb])),
        onChange: (level) => { levelId = level; },
      }).el);
      bestHost.replaceChildren(el('h2', { text: cutting ? 'Your best when cutting' : 'Your best' }), el('ul', {}, ...LEVEL_IDS.map((id) => {
        const earned = starsAt(id);
        return el('li', { attrs: { 'aria-label': `${LEVELS[id].label}: ${earned} of 3 stars` } },
          el('span', { text: LEVELS[id].label }),
          el('span', { class: 'menu__stars', html: ICONS.star.repeat(earned) + ICONS.starEmpty.repeat(3 - earned) }));
      })));
    };
    renderChoice();

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    const cutInput = el('input', { attrs: { type: 'checkbox', id: 'cut-yourself' }, on: { change: () => { cutting = cutInput.checked; renderChoice(); } } });
    cutInput.checked = cutting;

    // Only offered where the device can do 3D. The choice is remembered for next time (see `createViewChoice`).
    const { view } = this.routes;
    const viewEl = createViewSwitch({ view, onChange: () => this.routes.menu({ cut: cutting }), notes: { '3d': 'In 3D view the pizza is round on a plate: turn it, and tapped slices lift up.', '2d': 'In 2D view the pizza is a flat picture.' } });

    this.ui.append(hud.el, el('div', { class: 'menu' },
      el('h1', { class: 'menu__title', text: 'Pizza Fractions' }),
      intro,
      pickerHost,
      el('label', { class: 'toggle menu__cut', attrs: { for: 'cut-yourself' } }, cutInput, el('span', { text: 'Cut it yourself: you choose the slices' })),
      el('p', { class: 'menu__note', text: `${CUSTOMERS_PER_ROUND} customers per round. Get it right the first time to earn the most coins.` }),
      viewEl,
      createButton({ label: 'Open the shop', icon: '🍕', variant: 'primary', big: true, onClick: () => {
        services.audio.play('click');
        this.routes.play({ levelId, cut: cutting, orders: generateRound(levelId, CUSTOMERS_PER_ROUND, services.rng), index: 0, results: [] });
      } }),
      bestHost));
  }
}
