import { SpotBase } from './SpotBase.js';
import { el } from '../../../engine/utils/dom.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { madePuzzle } from '../logic/maker.js';

/** The pause while the device changes hands, so the friend does not see which things were changed. */
export class HandoverScene extends SpotBase {
  /** @param {{ draft: import('../logic/maker.js').Draft }} params The finished puzzle. */
  enter({ draft }) {
    const { services } = this;
    const count = draft.changes.length;
    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.ui.append(hud.el, el('div', { class: 'maker handover' },
      el('h1', { text: 'Pass it to your friend!' }),
      el('p', { class: 'maker__intro', text: `They look for ${count} ${count === 1 ? 'difference' : 'differences'}. No peeking at how you made it!` }),
      createButton({ label: 'I am the friend: show the pictures', icon: '🔍', variant: 'primary', big: true, onClick: () => {
        services.audio.play('click');
        const made = madePuzzle(draft);
        this.routes.play({ themeId: made.themeId, levelId: made.levelId, made });
      } }),
      createButton({ label: 'Change my puzzle', onClick: () => this.routes.make(draft) })));
  }
}
