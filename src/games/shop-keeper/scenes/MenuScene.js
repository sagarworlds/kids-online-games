import { ShopKeeperScene } from './ShopKeeperScene.js';
import { el, spaced } from '../../../engine/utils/dom.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { createLevelPicker } from '../../../engine/ui/LevelPicker.js';
import { startingLevel } from '../../../engine/utils/recommendLevel.js';
import { createButton } from '../../../engine/ui/Button.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { LEVELS, LEVEL_IDS, CUSTOMERS_PER_ROUND } from '../logic/levels.js';
import { generateRound } from '../logic/saleGenerator.js';
import { starsKey } from '../logic/sale.js';
import { generateTrips, shoppingStarsKey } from '../logic/shopping.js';
import { SHOPPING_LEVELS, TRIPS_PER_ROUND } from '../logic/shoppingLevels.js';

const INTRO = 'Customers buy things and pay with a note. Work out the change and drag coins and notes into the tray to give it back!';
const SALE_INTRO = 'It is Sale day! Every price tag has a percent off. Take the discount off, add up the bill, then give the change.';
const SHOPPER_INTRO = 'You are the customer! Choose a price tag for everything on your list without spending more than you have, then say what is left.';

/** Who the child can be: the shopkeeper (the game as it began) or the shopper with a budget. */
const ROLES = Object.freeze({
  keeper: Object.freeze({ label: 'Shopkeeper', hint: 'Give the change' }),
  shopper: Object.freeze({ label: 'Shopper', hint: 'Spend wisely' }),
});

/** Menu: be the shopkeeper or the shopper, choose a level (and Sale day or not), see your best stars, and start a round. */
export class MenuScene extends ShopKeeperScene {
  /** @param {{ role?: 'keeper'|'shopper' }} [options] `role` is the one to show first, such as the one just played. */
  enter({ role: firstRole = 'keeper' } = {}) {
    const { services, data } = this;
    const slug = services.game.slug;
    const lock = services.settings.difficultyLock;
    let role = firstRole;
    let saleDay = false;

    // What the two roles do differently; the menu only shows the chosen one.
    const modes = {
      keeper: {
        intro: () => (saleDay ? SALE_INTRO : INTRO),
        hint: (id) => (saleDay ? LEVELS[id].sale.blurb : LEVELS[id].blurb),
        // The stars of Sale day are kept apart from the others (`starsKey`), and the shopper's from both.
        key: (id) => starsKey(id, saleDay),
        bestHeading: () => (saleDay ? 'Your best on Sale day' : 'Your best'),
        note: `${CUSTOMERS_PER_ROUND} customers per round. Give change with the fewest pieces for a Smart change star.`,
        start: { label: 'Open the shop', icon: '🛒' },
        play: (levelId) => this.routes.play({ levelId, saleDay, sales: generateRound(levelId, CUSTOMERS_PER_ROUND, services.rng, data, { saleDay }), index: 0, results: [] }),
      },
      shopper: {
        intro: () => SHOPPER_INTRO,
        hint: (id) => SHOPPING_LEVELS[id].blurb,
        key: shoppingStarsKey,
        bestHeading: () => 'Your best as a shopper',
        note: `${TRIPS_PER_ROUND} shopping trips per round.`,
        start: { label: 'Go shopping', icon: '🛍️' },
        play: (levelId) => this.routes.shop({ levelId, trips: generateTrips(levelId, TRIPS_PER_ROUND, services.rng, data), index: 0, results: [] }),
      },
    };

    // What the menu points out and shows follows the role (and Sale day), because each keeps its own stars.
    const starsIn = () => {
      const { bestStars } = services.rewards.getSave(slug);
      return (id) => bestStars[modes[role].key(id)] ?? 0;
    };
    // Open on the level the child is ready for (a grown-up's lock still decides). Changing role or Sale day keeps the level the child has
    // chosen and only moves the pointer.
    let levelId = startingLevel({ lock, levels: LEVEL_IDS, starsAt: starsIn() }).level;

    const intro = el('p', { class: 'menu__intro' });
    const note = el('p', { class: 'menu__note' });
    const pickerHost = el('div');
    const startHost = el('div');
    const bestHost = el('section', { class: 'menu__best', attrs: { 'aria-label': 'Your best stars' } });
    const saleInput = el('input', { attrs: { type: 'checkbox', id: 'sale-day' } });
    const saleToggle = el('label', { class: 'toggle menu__sale', attrs: { for: 'sale-day' } }, saleInput, el('span', { text: 'Sale day: prices have a percent off' }));

    const render = () => {
      const mode = modes[role];
      const starsAt = starsIn();
      const start = startingLevel({ lock, levels: LEVEL_IDS, starsAt });
      intro.textContent = mode.intro();
      note.textContent = mode.note;
      saleToggle.hidden = role !== 'keeper';
      pickerHost.replaceChildren(createLevelPicker({
        suggested: start.suggested, value: levelId, lock,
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
    saleInput.addEventListener('change', () => { saleDay = saleInput.checked; render(); });

    const roleSet = el('fieldset', { class: 'segmented' }, el('legend', { text: 'Play as' }), ...Object.entries(ROLES).map(([id, info]) => el('div', { class: 'segmented__item segmented__item--small' },
      el('input', { attrs: { type: 'radio', name: 'role', id: `role-${id}`, value: id, checked: id === role }, on: { change: () => { role = id; render(); } } }),
      el('label', { attrs: { for: `role-${id}` } }, ...spaced(el('span', { text: info.label }), el('small', { text: info.hint }))))));

    render();
    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.ui.append(hud.el, el('div', { class: 'menu' },
      el('h1', { class: 'menu__title', text: 'Shop Keeper' }),
      intro, roleSet, pickerHost, saleToggle, note, startHost, bestHost));
  }
}
