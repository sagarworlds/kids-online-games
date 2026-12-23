import { BubblesScene } from './BubblesScene.js';
import { el, clear } from '../../../engine/utils/dom.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { createLevelPicker } from '../../../engine/ui/LevelPicker.js';
import { startingLevel, starsByLevel } from '../../../engine/utils/recommendLevel.js';
import { createButton } from '../../../engine/ui/Button.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { LEVELS, LEVEL_IDS, WORDS_PER_ROUND, HINTS_PER_ROUND } from '../logic/levels.js';
import { wordsFor, pickWords, packOf } from '../logic/words.js';
import { scriptOf } from '../logic/scripts.js';

/** English text with Devanagari examples in it: each example is marked as Hindi, so a screen reader reads it with that voice. */
const markHindi = (text) => text.split(/([\u0900-\u097F]+)/).map((part, i) => (i % 2 ? el('span', { text: part, attrs: { lang: 'hi' } }) : part));

/** Menu: choose a word pack and a level, then start a round of ten words. */
export class MenuScene extends BubblesScene {
  #packId = null;
  #packsBox = null;
  #pickerBox = null;
  #noteEl = null;
  /** The level choice, and the parts needed to draw its picker again for another script. */
  #level = { id: null, lock: null, suggested: null };

  enter() {
    const { services, data } = this;
    const lock = services.settings.difficultyLock;
    // Open on the level the child is ready for (a grown-up's lock still decides); the picker points it out.
    const start = startingLevel({ lock, levels: LEVEL_IDS, starsAt: starsByLevel(services.rewards.getSave(services.game.slug).bestStars) });
    this.#level = { id: start.level, lock, suggested: start.suggested };
    this.#packId = data.packs[0].id;

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.#pickerBox = el('div', { class: 'menu__level' });
    this.#noteEl = el('p', { class: 'menu__pack-note' });
    this.#packsBox = el('div', { class: 'chips menu__packs', attrs: { role: 'group', 'aria-label': 'Word pack' } });
    this.#renderPacks();
    this.#renderPicker();

    const { bestStars } = services.rewards.getSave(services.game.slug);
    const best = el('ul', {}, ...LEVEL_IDS.map((id) => {
      const earned = bestStars[id] ?? 0;
      return el('li', { attrs: { 'aria-label': `${LEVELS[id].label}: ${earned} of 3 stars` } },
        el('span', { text: LEVELS[id].label }),
        el('span', { class: 'menu__stars', html: ICONS.star.repeat(earned) + ICONS.starEmpty.repeat(3 - earned) }));
    }));

    this.ui.append(hud.el, el('div', { class: 'menu' },
      el('h1', { class: 'menu__title', text: 'Word Builder Bubbles' }),
      el('p', { class: 'menu__intro', text: `Look at the picture and the clue, then pop the bubbles in the right order to spell the word. ${WORDS_PER_ROUND} words per round, ${HINTS_PER_ROUND} hints.` }),
      this.#pickerBox,
      el('div', { class: 'menu__packs-wrap' }, el('p', { class: 'field__label', text: 'Word pack' }), this.#packsBox, this.#noteEl),
      createButton({ label: 'Start', icon: '🫧', variant: 'primary', big: true, onClick: () => {
        services.audio.play('click');
        const levelId = this.#level.id;
        const words = pickWords(wordsFor(data, this.#packId, levelId), services.rng);
        this.routes.play({ levelId, packId: this.#packId, words, index: 0, results: [], hintsLeft: HINTS_PER_ROUND });
      } }),
      el('section', { class: 'menu__best', attrs: { 'aria-label': 'Your best stars' } }, el('h2', { text: 'Your best' }), best)));
  }

  #renderPacks() {
    clear(this.#packsBox);
    for (const pack of this.data.packs) {
      const { nativeName, lang } = scriptOf(pack);
      this.#packsBox.append(el('button', {
        class: 'chip',
        attrs: { type: 'button', 'aria-pressed': String(pack.id === this.#packId) },
        on: { click: () => this.#choosePack(pack.id) },
      }, `${pack.icon} ${pack.name}`, ...(nativeName ? [' ', el('span', { text: nativeName, attrs: { lang } })] : [])));
    }
    const { note } = scriptOf(packOf(this.data, this.#packId));
    this.#noteEl.replaceChildren(...markHindi(note ?? ''));
    this.#noteEl.hidden = !note;
  }

  #choosePack(packId) {
    const before = scriptOf(packOf(this.data, this.#packId));
    this.#packId = packId;
    this.#renderPacks();
    // The chip just pressed was drawn again; keep the keyboard on it.
    this.#packsBox.querySelector('[aria-pressed="true"]').focus();
    if (scriptOf(packOf(this.data, packId)) !== before) this.#renderPicker();
  }

  /** The level picker's lines say how long the words are, which depends on the script of the chosen pack. */
  #renderPicker() {
    const { blurbs } = scriptOf(packOf(this.data, this.#packId));
    const picker = createLevelPicker({
      suggested: this.#level.suggested,
      value: this.#level.id,
      lock: this.#level.lock,
      hints: Object.fromEntries(LEVEL_IDS.map((id) => [id, blurbs?.[id] ?? LEVELS[id].blurb])),
      onChange: (level) => { this.#level.id = level; },
    });
    this.#pickerBox.replaceChildren(picker.el);
  }
}
