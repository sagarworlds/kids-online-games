import { SpotBase } from './SpotBase.js';
import { el } from '../../../engine/utils/dom.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { launchConfetti } from '../../../engine/ui/Confetti.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { formatClock } from '../logic/labels.js';
import { createKindsList } from '../ui/KindsList.js';

/**
 * Results of a puzzle a friend made: how quickly it was solved, and a turn to make one back. Nothing is saved, or a child
 * could earn stars with a puzzle of one easy change.
 */
export class FriendResultScene extends SpotBase {
  /** @param {{ made: import('../logic/puzzle.js').Puzzle, result: import('./SpotBase.js').RoundResult['results'][number] }} params */
  enter({ made, result }) {
    const { services } = this;
    const { stars, elapsed, misses, types } = result;
    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.ui.append(hud.el, el('div', { class: 'result' },
      el('h1', { text: 'You found them all!' }),
      el('p', { class: 'result__mode', text: `${this.themeName(made.themeId)} · a friend’s puzzle` }),
      el('div', { class: 'result__stars', attrs: { role: 'img', 'aria-label': `${stars} out of 3 stars` }, html: ICONS.star.repeat(stars) + ICONS.starEmpty.repeat(3 - stars) }),
      el('p', { class: 'result__summary', text: `Time ${formatClock(elapsed)} · ${misses} ${misses === 1 ? 'miss' : 'misses'}` }),
      el('p', { class: 'result__tip', text: 'A friend’s puzzle is just for fun, so it is not saved.' }),
      el('div', { class: 'result__actions' },
        createButton({ label: 'Make one back', icon: '✏️', variant: 'primary', big: true, onClick: () => this.routes.make() }),
        createButton({ label: 'Play it again', icon: '🔍', onClick: () => this.routes.play({ themeId: made.themeId, levelId: made.levelId, made }) }),
        createButton({ label: 'Menu', onClick: () => this.routes.menu() }),
        createButton({ label: 'Home', icon: '🏠', href: services.game.homeHref })),
      createKindsList(types)));
    if (stars === 3) launchConfetti({ rng: services.rng });
    services.audio.play(stars === 3 ? 'cheer' : 'chime');
  }
}
