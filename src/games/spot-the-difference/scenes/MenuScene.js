import { SpotBase, MIX } from './SpotBase.js';
import { el, spaced } from '../../../engine/utils/dom.js';
import { dayKey } from '../../../engine/utils/daily.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { createLevelPicker } from '../../../engine/ui/LevelPicker.js';
import { startingLevel } from '../../../engine/utils/recommendLevel.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { LEVELS, LEVEL_IDS, SCENES_PER_ROUND, roundKey, starsAtLevel } from '../logic/levels.js';
import { dailyStarsOn } from '../logic/daily.js';

/**
 * Menu: pick a level, then today's puzzle or a place to play (each card shows your best stars there, or today's), or make a puzzle for a friend.
 */
export class MenuScene extends SpotBase {
  enter() {
    const { services, data } = this;
    const lock = services.settings.difficultyLock;
    const { bestStars, extra } = services.rewards.getSave(services.game.slug);

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    const cardsEl = el('div', { class: 'themes' });
    const choices = [...[...data.themes.values()].map((t) => ({ id: t.id, name: t.name, icon: t.icon })), { id: MIX, name: 'Mix of everything', icon: '🎲' }];
    // Open on the level the child is ready for (a grown-up's lock still decides); the picker points it out.
    const start = startingLevel({ lock, levels: LEVEL_IDS, starsAt: (id) => starsAtLevel(bestStars, id, choices.map((choice) => choice.id)) });
    let levelId = start.level;

    const drawCards = () => {
      cardsEl.replaceChildren(...choices.map((choice) => {
        const earned = bestStars[roundKey(choice.id, levelId)] ?? 0;
        return el('button', {
          class: 'theme', attrs: { type: 'button', 'aria-label': `${choice.name}. ${earned} of 3 stars at ${LEVELS[levelId].label}.` },
          on: { click: () => { services.audio.play('click'); this.routes.play({ themeId: choice.id, levelId }); } },
        },
        el('span', { class: 'theme__icon', text: choice.icon, attrs: { 'aria-hidden': 'true' } }),
        el('span', { class: 'theme__name', text: choice.name }),
        el('span', { class: 'menu__stars', html: ICONS.star.repeat(earned) + ICONS.starEmpty.repeat(3 - earned), attrs: { 'aria-hidden': 'true' } }));
      }));
    };

    const dailyEl = el('div', { class: 'daily' });
    const drawDaily = () => dailyEl.replaceChildren(this.#dailyCard(levelId, extra));

    const picker = createLevelPicker({
      suggested: start.suggested,
      value: levelId, lock,
      hints: Object.fromEntries(LEVEL_IDS.map((id) => [id, LEVELS[id].blurb])),
      onChange: (level) => { levelId = level; drawCards(); drawDaily(); },
    });
    drawCards();
    drawDaily();

    this.ui.append(hud.el, el('div', { class: 'menu' },
      el('h1', { class: 'menu__title', text: 'Spot the Difference' }),
      el('p', { class: 'menu__intro', text: `Two pictures look the same, but they are not! Tap the differences. Find them all in ${SCENES_PER_ROUND} pictures to win stars.` }),
      picker.el,
      dailyEl,
      el('h2', { class: 'menu__heading', text: 'Or choose a place' }),
      cardsEl,
      createButton({ label: 'Make one for a friend', icon: '✏️', onClick: () => { services.audio.play('click'); this.routes.make(); } })));
  }

  /** The card for today's puzzle at a level: the same pictures for everyone today, and the stars got on it today, if any. */
  #dailyCard(levelId, extra) {
    const day = dayKey();
    const earned = dailyStarsOn(extra, day, levelId);
    const play = () => { this.services.audio.play('click'); this.routes.play({ themeId: MIX, levelId, daily: day }); };
    return el('button', { class: 'daily__play', attrs: { type: 'button' }, on: { click: play } },
      el('span', { class: 'daily__icon', text: '🗓️', attrs: { 'aria-hidden': 'true' } }),
      el('span', { class: 'daily__text' }, ...spaced(
        el('strong', { class: 'daily__title', text: "Today's puzzle" }),
        el('small', { text: earned > 0 ? 'Done today! Play it again, or come back tomorrow for a new one.' : 'Everyone gets the same pictures today.' }))),
      el('span', { class: 'menu__stars', html: ICONS.star.repeat(earned) + ICONS.starEmpty.repeat(3 - earned), attrs: { 'aria-hidden': 'true' } }),
      el('span', { class: 'sr-only', text: `${earned} of 3 stars today at ${LEVELS[levelId].label}.` }));
  }
}
