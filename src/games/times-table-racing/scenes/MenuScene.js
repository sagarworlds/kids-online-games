import { RacingScene } from './RacingScene.js';
import { el, clear, spaced } from '../../../engine/utils/dom.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { createLevelPicker } from '../../../engine/ui/LevelPicker.js';
import { startingLevel, starsByLevel } from '../../../engine/utils/recommendLevel.js';
import { createButton } from '../../../engine/ui/Button.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { createViewSwitch } from '../../../engine/three/ViewToggle.js';
import { LEVELS, LEVEL_IDS, RACE_LENGTH } from '../logic/levels.js';
import { loadGhost, tablesKey } from '../logic/saveData.js';
import { ghostFinishMs } from '../logic/ghost.js';
import { formatTime } from '../logic/scoring.js';
import { CAR_COLOURS, chosenCar } from '../logic/cars.js';

/**
 * Menu: choose a level and which tables to practise ("Mixed" is all of the level's tables), then race, alone or against a friend on the
 * same screen. The child's car colour is chosen here too.
 */
export class MenuScene extends RacingScene {
  #levelId = 'easy';
  #tables = new Set();
  #tablesBox = null;
  #note = null;
  #bestEl = null;
  #players = 1;
  #playersNote = null;
  #viewEl = null;

  /** @param {{ players?: 1|2 }} [options] `players` is kept when coming back from a two-player race. */
  enter({ players = 1 } = {}) {
    const { services } = this;
    this.#players = players;
    const lock = services.settings.difficultyLock;
    // Open on the level the child is ready for (a grown-up's lock still decides); the picker points it out.
    const start = startingLevel({ lock, levels: LEVEL_IDS, starsAt: starsByLevel(services.rewards.getSave(services.game.slug).bestStars) });
    this.#levelId = start.level;
    this.#tables = new Set(LEVELS[this.#levelId].tables);

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    const picker = createLevelPicker({
      suggested: start.suggested,
      value: this.#levelId, lock,
      hints: Object.fromEntries(LEVEL_IDS.map((id) => [id, LEVELS[id].blurb])),
      onChange: (level) => {
        this.#levelId = level;
        this.#tables = new Set(LEVELS[level].tables);
        this.#note.textContent = '';
        this.#renderTables();
      },
    });

    this.#tablesBox = el('div', { class: 'chips menu__tables', attrs: { role: 'group', 'aria-label': 'Tables to practise' } });
    this.#note = el('p', { class: 'message', attrs: { role: 'status' } });
    this.#bestEl = el('p', { class: 'menu__best-time', attrs: { role: 'status' } });
    this.#renderTables();

    const { bestStars } = services.rewards.getSave(services.game.slug);
    const best = el('ul', {}, ...LEVEL_IDS.map((id) => {
      const earned = bestStars[id] ?? 0;
      return el('li', { attrs: { 'aria-label': `${LEVELS[id].label}: ${earned} of 3 stars` } },
        el('span', { text: LEVELS[id].label }),
        el('span', { class: 'menu__stars', html: ICONS.star.repeat(earned) + ICONS.starEmpty.repeat(3 - earned) }));
    }));

    // Only offered where the device can do 3D. Choosing is remembered for next time (see `createViewChoice`).
    const { view } = this.routes;
    this.#viewEl = createViewSwitch({ view, onChange: () => this.routes.menu(), notes: { '3d': 'In 3D view you race down the road, seen from behind your car.', '2d': 'In 2D view the race is a side-on picture.' } });
    const playersEl = this.#buildPlayers();
    this.#showForPlayers();

    this.ui.append(hud.el, el('div', { class: 'menu' },
      el('h1', { class: 'menu__title', text: 'Times-Table Racing' }),
      el('p', { class: 'menu__intro', text: `Answer ${RACE_LENGTH} multiplication questions to drive across the finish line. Race the ghost of your own best run!` }),
      picker.el,
      el('div', { class: 'menu__tables-wrap' }, el('p', { class: 'field__label', text: 'Practise these tables' }), this.#tablesBox, this.#note),
      this.#bestEl,
      playersEl,
      createButton({ label: 'Start race', icon: '🏁', variant: 'primary', big: true, onClick: () => this.#start() }),
      this.#buildCars(),
      this.#viewEl,
      el('section', { class: 'menu__best', attrs: { 'aria-label': 'Your best stars' } }, el('h2', { text: 'Your best' }), best)));
  }

  /** One player against the ghost, or two children on one screen. */
  #buildPlayers() {
    const choices = [{ players: 1, label: 'Just me' }, { players: 2, label: 'Two players' }].map(({ players, label }) => {
      const id = `players-${players}`;
      const input = el('input', {
        attrs: { type: 'radio', name: 'players', id, value: String(players), checked: players === this.#players },
        on: { change: () => { this.services.audio.play('click'); this.#players = players; this.#showForPlayers(); } },
      });
      return el('div', { class: 'segmented__item' }, input, el('label', { attrs: { for: id }, text: label }));
    });
    this.#playersNote = el('p', { class: 'menu__players-note', text: 'Sit side by side. Player 1 answers on the left (keys 1 to 4), Player 2 on the right (keys 7 to 0), with four buttons on every level. Just for fun: stars and ghost stay as they are.' });
    return el('div', { class: 'menu__players' }, el('fieldset', { class: 'segmented' }, el('legend', { text: 'Who is racing?' }), ...choices), this.#playersNote);
  }

  /** The ghost and the 3D view are for racing alone: two players race each other, side-on. */
  #showForPlayers() {
    const two = this.#players === 2;
    this.#playersNote.hidden = !two;
    this.#bestEl.hidden = two;
    if (this.#viewEl) this.#viewEl.hidden = two;
  }

  /** The car colours: those won so far can be picked, the others say how many stars they take. */
  #buildCars() {
    const { rewards, game } = this.services;
    const stars = rewards.starsFor(game.slug);
    const chosen = chosenCar(rewards.getSave(game.slug).extra?.car, stars);
    const choices = CAR_COLOURS.map((car) => {
      const id = `car-${car.id}`;
      const locked = car.stars > stars;
      const input = el('input', {
        attrs: { type: 'radio', name: 'car', id, value: car.id, checked: car === chosen, disabled: locked },
        on: { change: () => this.#pickCar(car) },
      });
      const label = el('label', { attrs: { for: id } }, ...spaced(
        el('span', { class: 'menu__swatch', style: { background: car.hex }, attrs: { 'aria-hidden': 'true' } }),
        el('span', { text: car.label }),
        locked ? el('small', { text: `🔒 ${car.stars} stars` }) : null));
      return el('div', { class: 'segmented__item' }, input, label);
    });
    const allWon = CAR_COLOURS.every((car) => car.stars <= stars);
    return el('div', { class: 'menu__cars' },
      el('fieldset', { class: 'segmented' }, el('legend', { text: 'Your car' }), ...choices),
      el('p', { class: 'menu__cars-note', text: allWon ? 'Every colour is yours!' : `You have ${stars} of 9 stars. Win more to unlock colours.` }));
  }

  #pickCar(car) {
    this.services.audio.play('click');
    this.services.rewards.update(this.services.game.slug, (save) => { save.extra = { ...save.extra, car: car.id }; });
  }

  #chip(label, pressed, onClick) {
    return el('button', { class: 'chip', text: label, attrs: { type: 'button', 'aria-pressed': String(pressed) }, on: { click: onClick } });
  }

  #renderTables() {
    const level = LEVELS[this.#levelId];
    clear(this.#tablesBox);
    const allSelected = this.#tables.size === level.tables.length;
    this.#tablesBox.append(this.#chip('Mixed', allSelected, () => {
      this.#tables = new Set(level.tables);
      this.#note.textContent = '';
      this.#renderTables();
    }));
    for (const table of level.tables) {
      this.#tablesBox.append(this.#chip(`${table}×`, this.#tables.has(table), () => {
        if (this.#tables.has(table) && this.#tables.size === 1) {
          this.#note.textContent = 'Pick at least one table.';
          return;
        }
        this.#note.textContent = '';
        if (this.#tables.has(table)) this.#tables.delete(table);
        else this.#tables.add(table);
        this.#renderTables();
      }));
    }
    this.#renderBest();
  }

  /** The best time for this exact choice of level and tables, so the child knows what the ghost will be. */
  #renderBest() {
    const level = LEVELS[this.#levelId];
    const tables = [...this.#tables].sort((a, b) => a - b);
    const { run, isDefault } = loadGhost(this.services.rewards.getSave(this.services.game.slug).extra, level.id, tablesKey(tables, level), level.ghostPaceMs);
    this.#bestEl.textContent = isDefault
      ? `No race here yet: you will race a starter ghost (one answer every ${level.ghostPaceMs / 1000} s).`
      : `Your best time here: ${formatTime(ghostFinishMs(run))}. That is the ghost you will race.`;
  }

  #start() {
    this.services.audio.play('click');
    this.routes.play({ levelId: this.#levelId, tables: [...this.#tables].sort((a, b) => a - b), players: this.#players });
  }
}
