import { DetectiveScene } from './DetectiveScene.js';
import { el } from '../../../engine/utils/dom.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { buildCustomPuzzle } from '../logic/custom.js';

/** The pause while the device changes hands, so the friend does not see how the pattern was made. */
export class HandoverScene extends DetectiveScene {
  /** @param {{ draft: import('../logic/custom.js').Draft }} params The finished pattern. */
  enter({ draft }) {
    const { services } = this;
    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.ui.append(hud.el, el('div', { class: 'maker handover' },
      el('h1', { text: 'Pass it to your friend!' }),
      el('p', { class: 'maker__intro', text: 'They solve the case. No peeking at how you made it!' }),
      createButton({ label: 'I am the friend: show the case', icon: '🔍', variant: 'primary', big: true, onClick: () => {
        services.audio.play('click');
        this.routes.play({ puzzles: [buildCustomPuzzle(draft, services.rng)], index: 0, results: [], made: true });
      } }),
      createButton({ label: 'Change my pattern', onClick: () => this.routes.make(draft) })));
  }
}
