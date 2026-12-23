import { NinjaScene } from './NinjaScene.js';
import { el, clear } from '../../../engine/utils/dom.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createViewSwitch } from '../../../engine/three/ViewToggle.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { createLevelPicker } from '../../../engine/ui/LevelPicker.js';
import { startingLevel, starsByLevel } from '../../../engine/utils/recommendLevel.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { LEVELS, LEVEL_IDS, OP_NAME, OP_SYMBOL } from '../logic/levels.js';
import { bestOn, dayKey } from '../logic/daily.js';
import { practiseLabel } from '../logic/mistakes.js';
import { MistakeStore } from './MistakeStore.js';

/**
 * Menu: choose a level and which operations to practise, then start. Under Start are two more ways to play: today's challenge for the chosen
 * level and, when there are any, a practice round of sums missed before.
 * Respects the grown-up difficulty lock (only the locked level can be chosen).
 */
export class MenuScene extends NinjaScene {
  #levelId = 'easy';
  #ops = new Set();
  #opsBox = null;
  #note = null;
  #dailyNote = null;

  enter() {
    const { services } = this;
    const lock = services.settings.difficultyLock;
    // Open on the level the child is ready for (a grown-up's lock still decides); the picker points it out.
    const start = startingLevel({ lock, levels: LEVEL_IDS, starsAt: starsByLevel(services.rewards.getSave(services.game.slug).bestStars) });
    this.#levelId = start.level;
    this.#ops = new Set(LEVELS[this.#levelId].ops);

    const hud = createHud({
      homeHref: services.game.homeHref,
      title: services.game.title,
      onSettings: () => services.openSettings(),
    });

    const picker = createLevelPicker({
      suggested: start.suggested,
      value: this.#levelId,
      lock,
      hints: Object.fromEntries(LEVEL_IDS.map((id) => [id, LEVELS[id].blurb])),
      onChange: (level) => {
        this.#levelId = level;
        this.#ops = new Set(LEVELS[level].ops);
        this.#note.textContent = '';
        this.#renderOps();
        this.#renderDailyNote();
      },
    });

    this.#opsBox = el('div', { class: 'chips menu__ops', attrs: { role: 'group', 'aria-label': 'Operations to practise' } });
    this.#note = el('p', { class: 'message', attrs: { role: 'status' } });
    this.#renderOps();

    // Only offered where the device can do 3D. The choice is remembered for next time (see `createViewChoice`).
    const { view } = this.routes;
    const viewEl = createViewSwitch({ view, onChange: () => this.routes.menu(), notes: { '3d': 'In 3D view the stars are spinning solids that split in two when you get the answer right.', '2d': 'In 2D view the stars are flat pictures.' } });

    const main = el('div', { class: 'menu' },
      el('h1', { class: 'menu__title', text: 'Number Ninja' }),
      el('p', { class: 'menu__intro', text: 'Stars full of sums fall from the sky. Type the answer and press Enter before they land! At the end comes a boss star!' }),
      picker.el,
      el('div', { class: 'menu__ops-wrap' }, el('p', { class: 'field__label', text: 'Practise' }), this.#opsBox, this.#note),
      createButton({ label: 'Start', icon: '▶', variant: 'primary', big: true, onClick: () => this.#start() }),
      this.#buildMoreWays(),
      viewEl,
      this.#buildBestStars());

    this.ui.append(hud.el, main);
  }

  #renderOps() {
    clear(this.#opsBox);
    for (const op of LEVELS[this.#levelId].ops) {
      const chip = el('button', {
        class: 'chip',
        text: `${OP_SYMBOL[op]} ${OP_NAME[op]}`,
        attrs: { type: 'button', 'aria-pressed': String(this.#ops.has(op)) },
        on: {
          click: () => {
            if (this.#ops.has(op) && this.#ops.size === 1) {
              this.#note.textContent = 'Pick at least one kind of sum.';
              return;
            }
            this.#note.textContent = '';
            if (this.#ops.has(op)) this.#ops.delete(op);
            else this.#ops.add(op);
            chip.setAttribute('aria-pressed', String(this.#ops.has(op)));
          },
        },
      });
      this.#opsBox.append(chip);
    }
  }

  /** Today's challenge, with what has been scored on it, and the practice round when there is something to practise. */
  #buildMoreWays() {
    const { rewards, game } = this.services;
    const missed = new MistakeStore({ rewards, slug: game.slug }).load().length;
    this.#dailyNote = el('p', { class: 'menu__today', attrs: { id: 'daily-note' } });
    this.#renderDailyNote();
    const daily = createButton({ label: "Today's challenge", icon: '📅', onClick: () => this.#startDaily() });
    daily.setAttribute('aria-describedby', 'daily-note');
    return el('div', { class: 'menu__more' },
      daily,
      this.#dailyNote,
      missed > 0 ? createButton({ label: practiseLabel(missed), icon: '🎯', onClick: () => this.#practise() }) : null);
  }

  /** The challenge takes every kind of sum of the level, whatever is picked above, so the note says so. */
  #renderDailyNote() {
    const { rewards, game } = this.services;
    const best = bestOn(rewards.getSave(game.slug).extra?.daily, dayKey(new Date()), this.#levelId);
    this.#dailyNote.textContent = `Every kind of sum, the same all day. ${best === null ? 'Not played yet today.' : `Best today: ${best}.`}`;
  }

  /** "Your best" row: the stars saved for each level. */
  #buildBestStars() {
    const { bestStars } = this.services.rewards.getSave(this.services.game.slug);
    const items = LEVEL_IDS.map((id) => {
      const earned = bestStars[id] ?? 0;
      return el('li', { attrs: { 'aria-label': `${LEVELS[id].label}: ${earned} of 3 stars` } },
        el('span', { text: LEVELS[id].label }),
        el('span', { class: 'menu__stars', html: ICONS.star.repeat(earned) + ICONS.starEmpty.repeat(3 - earned) }));
    });
    return el('section', { class: 'menu__best', attrs: { 'aria-label': 'Your best stars' } },
      el('h2', { text: 'Your best' }), el('ul', {}, ...items));
  }

  #start() {
    this.services.audio.play('click');
    this.routes.play({ levelId: this.#levelId, ops: [...this.#ops] });
  }

  #startDaily() {
    this.services.audio.play('click');
    this.routes.play({ kind: 'daily', levelId: this.#levelId, ops: [...LEVELS[this.#levelId].ops], day: dayKey(new Date()) });
  }

  #practise() {
    this.services.audio.play('click');
    this.routes.play({ kind: 'practice' });
  }
}
