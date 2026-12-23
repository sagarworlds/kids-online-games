import { PizzaScene } from './PizzaScene.js';
import { el, spaced } from '../../../engine/utils/dom.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { createLevelPicker } from '../../../engine/ui/LevelPicker.js';
import { startingLevel } from '../../../engine/utils/recommendLevel.js';
import { createButton } from '../../../engine/ui/Button.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { createViewSwitch } from '../../../engine/three/ViewToggle.js';
import { LEVELS, LEVEL_IDS, CUSTOMERS_PER_ROUND } from '../logic/levels.js';
import { generateRound } from '../logic/orderGenerator.js';
import { starsKey } from '../logic/scoring.js';
import { SHARING_LEVELS, PROBLEMS_PER_ROUND, generateProblems, sharingStarsKey } from '../logic/sharing.js';

const INTRO = 'Customers order a fraction of a pizza, like 3/8 pepperoni. Pick a topping and tap slices to cover exactly that much!';
const CUT_INTRO = 'The pizza arrives whole. Cut it so the slices can make the fraction that is ordered, then add the toppings!';
const SHARING_INTRO = 'Friends are round for pizza! Cut the pizzas so everyone gets the same, then say what fraction of a pizza each friend gets.';

/** What can be played: filling the shop's orders (the game as it began) or sharing pizzas between friends. */
const GAMES = Object.freeze({
  shop: Object.freeze({ label: 'Pizza shop', hint: 'Fill orders' }),
  sharing: Object.freeze({ label: 'Sharing', hint: 'Share fairly' }),
});

/** Menu: the shop or sharing, a level, and in the shop whether to cut the pizzas yourself and which view; your best stars, and a start button. */
export class MenuScene extends PizzaScene {
  /** @param {{ cut?: boolean, sharing?: boolean }} [options] Opens the menu with cut-it-yourself or sharing already chosen. */
  enter({ cut = false, sharing = false } = {}) {
    const { services } = this;
    const lock = services.settings.difficultyLock;
    let cutting = cut;
    let game = sharing ? 'sharing' : 'shop';

    // What the two games do differently; the menu only shows the chosen one.
    const modes = {
      shop: {
        intro: () => (cutting ? CUT_INTRO : INTRO),
        hint: (id) => LEVELS[id].blurb,
        // Cut-it-yourself keeps its own stars (`starsKey`), and sharing its own apart from both.
        key: (id) => starsKey(id, cutting),
        bestHeading: () => (cutting ? 'Your best when cutting' : 'Your best'),
        note: `${CUSTOMERS_PER_ROUND} customers per round. Get it right the first time to earn the most coins.`,
        start: { label: 'Open the shop', icon: '🍕' },
        play: (levelId) => this.routes.play({ levelId, cut: cutting, orders: generateRound(levelId, CUSTOMERS_PER_ROUND, services.rng), index: 0, results: [] }),
      },
      sharing: {
        intro: () => SHARING_INTRO,
        hint: (id) => SHARING_LEVELS[id].blurb,
        key: sharingStarsKey,
        bestHeading: () => 'Your best at sharing',
        note: `${PROBLEMS_PER_ROUND} questions per round. Get it right the first time to earn the most coins.`,
        start: { label: 'Start sharing', icon: '🍕' },
        play: (levelId) => this.routes.share({ levelId, problems: generateProblems(levelId, PROBLEMS_PER_ROUND, services.rng), index: 0, results: [] }),
      },
    };

    // What the menu points out and shows follows the choice, because each way of playing keeps its own stars.
    const starsIn = () => {
      const { bestStars } = services.rewards.getSave(services.game.slug);
      return (id) => bestStars[modes[game].key(id)] ?? 0;
    };
    // Open on the level the child is ready for (a grown-up's lock still decides). Changing game or the cutting keeps the level the child has
    // chosen and only moves the pointer.
    let levelId = startingLevel({ lock, levels: LEVEL_IDS, starsAt: starsIn() }).level;

    const intro = el('p', { class: 'menu__intro' });
    const note = el('p', { class: 'menu__note' });
    const pickerHost = el('div');
    const startHost = el('div');
    const bestHost = el('section', { class: 'menu__best', attrs: { 'aria-label': 'Your best stars' } });
    const cutInput = el('input', { attrs: { type: 'checkbox', id: 'cut-yourself' }, on: { change: () => { cutting = cutInput.checked; render(); } } });
    cutInput.checked = cutting;
    const cutToggle = el('label', { class: 'toggle menu__cut', attrs: { for: 'cut-yourself' } }, cutInput, el('span', { text: 'Cut it yourself: you choose the slices' }));

    // Only offered where the device can do 3D. The choice is remembered for next time (see `createViewChoice`).
    const { view } = this.routes;
    const viewEl = createViewSwitch({ view, onChange: () => this.routes.menu({ cut: cutting }), notes: { '3d': 'In 3D view the pizza is round on a plate: turn it, and tapped slices lift up.', '2d': 'In 2D view the pizza is a flat picture.' } });

    const render = () => {
      const mode = modes[game];
      const starsAt = starsIn();
      intro.textContent = mode.intro();
      note.textContent = mode.note;
      // Cutting and the 3D view belong to the shop; sharing has neither.
      cutToggle.hidden = game !== 'shop';
      if (viewEl) viewEl.hidden = game !== 'shop';
      pickerHost.replaceChildren(createLevelPicker({
        suggested: startingLevel({ lock, levels: LEVEL_IDS, starsAt }).suggested, value: levelId, lock,
        hints: Object.fromEntries(LEVEL_IDS.map((id) => [id, mode.hint(id)])),
        onChange: (level) => { levelId = level; },
      }).el);
      startHost.replaceChildren(createButton({ ...mode.start, variant: 'primary', big: true, onClick: () => {
        services.audio.play('click');
        mode.play(levelId);
      } }));
      bestHost.replaceChildren(el('h2', { text: mode.bestHeading() }), el('ul', {}, ...LEVEL_IDS.map((id) => {
        const earned = starsAt(id);
        return el('li', { attrs: { 'aria-label': `${LEVELS[id].label}: ${earned} of 3 stars` } },
          el('span', { text: LEVELS[id].label }),
          el('span', { class: 'menu__stars', html: ICONS.star.repeat(earned) + ICONS.starEmpty.repeat(3 - earned) }));
      })));
    };

    const gameSet = el('fieldset', { class: 'segmented menu__games' }, el('legend', { text: 'Play' }), ...Object.entries(GAMES).map(([id, info]) => el('div', { class: 'segmented__item' },
      el('input', { attrs: { type: 'radio', name: 'game', id: `game-${id}`, value: id, checked: id === game }, on: { change: () => { game = id; render(); } } }),
      el('label', { attrs: { for: `game-${id}` } }, ...spaced(el('span', { text: info.label }), el('small', { text: info.hint }))))));

    render();
    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.ui.append(hud.el, el('div', { class: 'menu' },
      el('h1', { class: 'menu__title', text: 'Pizza Fractions' }),
      intro, gameSet, pickerHost, cutToggle, note, viewEl, startHost, bestHost));
  }
}
