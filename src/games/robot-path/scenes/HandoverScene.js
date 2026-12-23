import { RobotScene } from './RobotScene.js';
import { el } from '../../../engine/utils/dom.js';
import { GameError } from '../../../engine/utils/errors.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { levelFromDraft } from '../logic/madeLevel.js';

/** Between making a level and playing it: the tablet changes hands before the friend sees the puzzle screen. */
export class HandoverScene extends RobotScene {
  /** @param {{ draft: import('../logic/draft.js').Draft }} params A draft that can be solved. */
  enter({ draft }) {
    const { services, data } = this;
    const made = levelFromDraft(draft, data.worlds);
    if (!made.ok) throw new GameError('BAD_LEVEL_FILE', `this level cannot be solved (${made.problem})`);
    const { level } = made;

    const start = () => this.routes.puzzle({
      made: { level, title: 'A friend’s level', onSolved: (result) => this.routes.friendDone({ level, result, replay: start }) },
    });
    const gems = level.gems.length === 0 ? '' : level.gems.length === 1 ? ' and collect the gem' : ` and collect the ${level.gems.length} gems`;

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.ui.append(hud.el, el('div', { class: 'result handover' },
      el('h1', { text: 'Pass it to your friend!' }),
      el('p', { class: 'result__level', text: `Plan the robot’s way to the battery${gems}.` }),
      el('div', { class: 'result__actions' },
        createButton({ label: 'I am the friend: start', icon: '▶', variant: 'primary', big: true, onClick: start }),
        createButton({ label: 'Change my level', icon: '✏️', onClick: () => this.routes.make({ draft }) }))));
  }
}
