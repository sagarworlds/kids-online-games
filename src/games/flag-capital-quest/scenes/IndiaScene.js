import { QuestScene } from './QuestScene.js';
import { el } from '../../../engine/utils/dom.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createLevelPicker } from '../../../engine/ui/LevelPicker.js';
import { startingLevel } from '../../../engine/utils/recommendLevel.js';
import { INDIA_LEVELS, indiaStarsKey } from '../logic/india.js';
import { LEVEL_IDS } from '../logic/levels.js';
import { exploredCodes } from '../logic/progress.js';

/** The India pack's first screen: what it is, the level, and the states learnt so far. */
export class IndiaScene extends QuestScene {
  enter() {
    const { services, data } = this;
    const learnt = exploredCodes(data.statesProgress.load());
    const known = data.states.filter((s) => learnt.has(s.code)).sort((a, b) => a.name.localeCompare(b.name));
    const lock = services.settings.difficultyLock;
    // The pack keeps its own stars, so it opens on the level the child is ready for here, not in the world quiz.
    const { bestStars } = services.rewards.getSave(services.game.slug);
    const start = startingLevel({ lock, levels: LEVEL_IDS, starsAt: (level) => bestStars[indiaStarsKey(level)] ?? 0 });
    let levelId = start.level;

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    const picker = createLevelPicker({
      suggested: start.suggested, value: levelId, lock,
      hints: Object.fromEntries(LEVEL_IDS.map((id) => [id, INDIA_LEVELS[id].blurb])),
      onChange: (level) => { levelId = level; },
    });
    const play = () => {
      services.audio.play('click');
      this.routes.indiaPlay({ levelId });
    };

    this.ui.append(hud.el, el('div', { class: 'hub hub--india' },
      el('h1', { class: 'hub__title', text: 'India: states and capitals' }),
      el('p', { class: 'hub__intro', text: 'Ten questions. Get a state right twice to learn it.' }),
      picker.el,
      el('div', { class: 'hub__actions' },
        createButton({ label: 'Start', icon: '▶', variant: 'primary', big: true, onClick: play }),
        createButton({ label: 'World map', icon: '🌍', onClick: () => this.routes.hub() })),
      el('section', { class: 'states', attrs: { 'aria-label': 'States learnt' } },
        el('h2', { text: `States learnt: ${known.length} of ${data.states.length}` }),
        known.length
          ? el('ul', { class: 'states__list' }, ...known.map((s) => el('li', { text: `${s.name}: ${s.capital.join(' or ')}` })))
          : el('p', { class: 'states__none', text: 'None yet.' }))));
  }
}
