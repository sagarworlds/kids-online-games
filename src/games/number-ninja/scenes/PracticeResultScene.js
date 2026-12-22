import { NinjaScene } from './NinjaScene.js';
import { el } from '../../../engine/utils/dom.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { launchConfetti } from '../../../engine/ui/Confetti.js';
import { MistakeStore } from './MistakeStore.js';

/** After a practice round: how many sums were answered, and how many are still on the list. Practice earns no stars. */
export class PracticeResultScene extends NinjaScene {
  /** @param {{ summary: ReturnType<import('../logic/round.js').NinjaRound['results']> }} params */
  enter({ summary }) {
    const { services } = this;
    const left = new MistakeStore({ rewards: services.rewards, slug: services.game.slug }).load().length;
    const { name } = services.profile.getProfile();
    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    const sums = summary.total === 1 ? 'sum' : 'sums';

    this.ui.append(hud.el, el('div', { class: 'result' },
      el('h1', { text: left === 0 ? `All practised, ${name}!` : `Good practising, ${name}!` }),
      el('p', { class: 'result__praise', text: `You got ${summary.correct} of ${summary.total} ${sums}.` }),
      el('p', { text: left === 0 ? 'Your practice list is empty.' : `${left} still on your practice list.` }),
      el('div', { class: 'result__actions' },
        left === 0 ? null : createButton({ label: 'Practise again', icon: '↻', variant: 'primary', big: true,
          onClick: () => this.routes.play({ kind: 'practice' }) }),
        createButton({ label: 'Menu', variant: left === 0 ? 'primary' : undefined, onClick: () => this.routes.menu() }),
        createButton({ label: 'Home', icon: '🏠', href: services.game.homeHref }))));
    if (left === 0) launchConfetti({ rng: services.rng });
    services.audio.play(left === 0 ? 'cheer' : 'chime');
  }
}
