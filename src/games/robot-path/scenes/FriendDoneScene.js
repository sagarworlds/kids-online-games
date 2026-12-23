import { RobotScene } from './RobotScene.js';
import { el } from '../../../engine/utils/dom.js';
import { praiseFor } from '../../../engine/utils/stars.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { launchConfetti } from '../../../engine/ui/Confetti.js';
import { createDraft } from '../logic/draft.js';
import { starsFor } from '../logic/scoring.js';
import { createChecklist, createStarRow } from '../ui/ResultParts.js';

/** A friend solved a made level: the same stars as a numbered level, but just for fun, so nothing is saved. */
export class FriendDoneScene extends RobotScene {
  /**
   * @param {{
   *   level: import('../logic/levels.js').Level, result: { blocks: number, collected: number, totalGems: number },
   *   replay: () => void
   * }} params `replay` plays the same level again.
   */
  enter({ level, result, replay }) {
    const { services } = this;
    const run = { reachedGoal: true, blocks: result.blocks, par: level.par, collected: result.collected, totalGems: result.totalGems };
    const stars = starsFor(run);
    // A fresh board in the same place and size; the maker's level stays remembered until this one is changed.
    const makeOneBack = () => this.routes.make({ draft: createDraft({ world: level.world, size: level.size[0] }) });

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    const main = el('div', { class: 'result' },
      el('h1', { text: 'You did it!' }),
      el('p', { class: 'result__level', text: 'A friend’s level' }),
      createStarRow(stars),
      el('p', { class: 'result__praise', text: praiseFor(stars, services.rng) }),
      createChecklist(run),
      el('p', { class: 'result__blocks', text: 'A friend’s level is just for fun, so it is not saved.' }),
      el('div', { class: 'result__actions' },
        createButton({ label: 'Make one back', icon: '✏️', variant: 'primary', big: true, onClick: makeOneBack }),
        createButton({ label: 'Play it again', icon: '↻', onClick: replay }),
        createButton({ label: 'Level map', onClick: () => this.routes.map() }),
        createButton({ label: 'Home', icon: '🏠', href: services.game.homeHref })));

    this.ui.append(hud.el, main);
    if (stars === 3) launchConfetti({ rng: services.rng });
    services.audio.play(stars === 3 ? 'cheer' : 'chime');
    main.querySelector('.btn--primary')?.focus();
  }
}
