import { RacingScene } from './RacingScene.js';
import { el } from '../../../engine/utils/dom.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { launchConfetti } from '../../../engine/ui/Confetti.js';
import { formatTime } from '../logic/scoring.js';
import { RACE_LENGTH } from '../logic/levels.js';
import { PLAYER_NAMES } from './DuelScene.js';

/** How a two-player race ended. Nothing is saved, and the screen says so. */
export class DuelResultScene extends RacingScene {
  /** @param {import('./RacingScene.js').DuelOutcome} outcome */
  enter({ levelId, tables, winner, timeMs, racers }) {
    const { services } = this;
    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.ui.append(hud.el, el('div', { class: 'result' },
      el('h1', { text: `${PLAYER_NAMES[winner]} wins!` }),
      el('p', { class: 'result__praise', text: `Across the line in ${formatTime(timeMs)}.` }),
      el('dl', { class: 'result__stats' }, ...racers.map((racer, player) => el('div', { class: 'result__stat' },
        el('dt', { text: PLAYER_NAMES[player] }),
        el('dd', { text: `${racer.correct} of ${RACE_LENGTH}` }),
        el('dd', { class: 'result__detail', text: racer.wrong === 0 ? 'No misses' : `${racer.wrong} missed` })))),
      el('p', { class: 'result__tip', text: 'Two-player races are just for fun: your stars, ghost and practice list have not changed.' }),
      el('div', { class: 'result__actions' },
        createButton({ label: 'Race again', icon: '↻', variant: 'primary', big: true, onClick: () => this.routes.play({ levelId, tables, players: 2 }) }),
        createButton({ label: 'Change tables', onClick: () => this.routes.menu({ players: 2 }) }),
        createButton({ label: 'Home', icon: '🏠', href: services.game.homeHref }))));
    launchConfetti({ rng: services.rng });
    services.audio.play('chime');
  }
}
