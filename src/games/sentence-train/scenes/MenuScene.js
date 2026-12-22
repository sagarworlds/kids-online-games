import { TrainScene } from './TrainScene.js';
import { el, spaced } from '../../../engine/utils/dom.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { createLevelPicker } from '../../../engine/ui/LevelPicker.js';
import { startingLevel } from '../../../engine/utils/recommendLevel.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createViewSwitch } from '../../../engine/three/ViewToggle.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { LEVELS, LEVEL_IDS, MODES, SENTENCES_PER_ROUND, HINTS_PER_ROUND, starsKey } from '../logic/levels.js';
import { sentencesFor, pickSentences } from '../logic/sentences.js';

/** What each mode's menu says; the level blurbs come from `LEVELS`. */
const COPY = Object.freeze({
  build: Object.freeze({
    intro: 'The word carriages are all mixed up! Drag them behind the engine in the right order, then blow the whistle.',
    note: 'The first word has a capital letter and the last one has the full stop or question mark.',
    blurb: (id) => LEVELS[id].blurb,
    best: 'Your best',
  }),
  fix: Object.freeze({
    intro: 'The words are in order, but the capital letters and the end mark are wrong! Put them right, then blow the whistle.',
    note: 'A sentence starts with a capital letter, and so do names and the word I.',
    blurb: (id) => LEVELS[id].fix.blurb,
    best: 'Your best at fixing',
  }),
});

/** Menu: choose to build or fix sentences, a level, see your best stars, and start a round of eight sentences. */
export class MenuScene extends TrainScene {
  /** @param {{ mode?: 'build'|'fix' }} [options] `mode` is the one to show first, such as the one just played. */
  enter({ mode: firstMode = 'build' } = {}) {
    const { services, data } = this;
    const slug = services.game.slug;
    const lock = services.settings.difficultyLock;
    let mode = firstMode;

    // Each mode keeps its own stars, so what the menu points out and shows follows the mode.
    const starsIn = () => {
      const { bestStars } = services.rewards.getSave(slug);
      return (id) => bestStars[starsKey(mode, id)] ?? 0;
    };
    // Open on the level the child is ready for (a grown-up's lock still decides). Changing mode keeps the level the child has chosen and
    // only moves the pointer.
    let levelId = startingLevel({ lock, levels: LEVEL_IDS, starsAt: starsIn() }).level;

    const intro = el('p', { class: 'menu__intro' });
    const note = el('p', { class: 'menu__note' });
    const pickerHost = el('div');
    const bestHost = el('section', { class: 'menu__best', attrs: { 'aria-label': 'Your best stars' } });
    const render = () => {
      const copy = COPY[mode];
      const starsAt = starsIn();
      intro.textContent = copy.intro;
      note.textContent = `${SENTENCES_PER_ROUND} sentences per round, ${HINTS_PER_ROUND} hints. ${copy.note}`;
      pickerHost.replaceChildren(createLevelPicker({
        suggested: startingLevel({ lock, levels: LEVEL_IDS, starsAt }).suggested, value: levelId, lock,
        hints: Object.fromEntries(LEVEL_IDS.map((id) => [id, copy.blurb(id)])),
        onChange: (level) => { levelId = level; },
      }).el);
      bestHost.replaceChildren(el('h2', { text: copy.best }), el('ul', {}, ...LEVEL_IDS.map((id) => {
        const earned = starsAt(id);
        return el('li', { attrs: { 'aria-label': `${LEVELS[id].label}: ${earned} of 3 stars` } },
          el('span', { text: LEVELS[id].label }),
          el('span', { class: 'menu__stars', html: ICONS.star.repeat(earned) + ICONS.starEmpty.repeat(3 - earned) }));
      })));
    };

    const modeSet = el('fieldset', { class: 'segmented' }, el('legend', { text: 'What to do' }), ...Object.entries(MODES).map(([id, info]) => el('div', { class: 'segmented__item segmented__item--small' },
      el('input', { attrs: { type: 'radio', name: 'mode', id: `mode-${id}`, value: id, checked: id === mode }, on: { change: () => { mode = id; render(); } } }),
      el('label', { attrs: { for: `mode-${id}` } }, ...spaced(el('span', { text: info.label }), el('small', { text: info.hint }))))));

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    // Only offered where the device can do 3D. The choice is remembered for next time (see `createViewChoice`).
    const { view } = this.routes;
    const viewEl = createViewSwitch({ view, onChange: () => this.routes.menu({ mode }), notes: { '3d': 'In 3D view the carriages are on a toy train that rolls away when the sentence is right.', '2d': 'In 2D view the train is a flat picture.' } });

    render();
    this.ui.append(hud.el, el('div', { class: 'menu' },
      el('h1', { class: 'menu__title', text: 'Sentence Train' }),
      intro, modeSet, pickerHost, note, viewEl,
      createButton({ label: 'All aboard', icon: '🚂', variant: 'primary', big: true, onClick: () => {
        services.audio.play('click');
        const entries = pickSentences(sentencesFor(data, levelId), services.rng);
        this.routes.play({ mode, levelId, entries, index: 0, results: [], hintsLeft: HINTS_PER_ROUND });
      } }),
      bestHost));
  }
}
