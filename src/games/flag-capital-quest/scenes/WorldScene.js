import { QuestScene } from './QuestScene.js';
import { el, spaced } from '../../../engine/utils/dom.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { createLevelPicker } from '../../../engine/ui/LevelPicker.js';
import { startingLevel, starsByLevel } from '../../../engine/utils/recommendLevel.js';
import { createButton } from '../../../engine/ui/Button.js';
import { LEVELS, LEVEL_IDS } from '../logic/levels.js';
import { CONTINENT_IDS, WORLD_VIEW } from '../logic/continents.js';
import { exploredCodes, summarize } from '../logic/progress.js';
import { createWorldMap } from '../ui/WorldMap.js';
import { createViewToggle } from '../../../engine/three/ViewToggle.js';

/** The world map hub: how much of each continent is explored, a level, and where to fly next. */
export class WorldScene extends QuestScene {
  #map = null;

  enter() {
    const { services, data } = this;
    const progress = data.progress.load();
    const summary = summarize(progress, data.countries);
    const lock = services.settings.difficultyLock;
    // Open on the level the child is ready for (a grown-up's lock still decides); the picker points it out.
    const start = startingLevel({ lock, levels: LEVEL_IDS, starsAt: starsByLevel(services.rewards.getSave(services.game.slug).bestStars) });
    let levelId = start.level;

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.#map = this.createMap({ world: data.world, label: `World map. You have explored ${summary.world.explored} of ${summary.world.total} countries.` });

    const picker = createLevelPicker({
      suggested: start.suggested,
      value: levelId, lock,
      hints: Object.fromEntries(LEVEL_IDS.map((id) => [id, LEVELS[id].blurb])),
      onChange: (level) => { levelId = level; },
    });

    const fly = (continent) => {
      services.audio.play('click');
      this.routes.play({ levelId, continent });
    };
    const continents = CONTINENT_IDS.map((id) => {
      const s = summary.continents[id];
      // The name starts with the words on the button ("Africa", "0% explored") and then says what the picture shows and what it does:
      // a name has to contain the words shown on its button.
      const label = `${id}, ${s.percent}% explored. ${s.explored} of ${s.total} countries. Start a trip.`;
      return el('button', { class: 'continent', attrs: { type: 'button', 'aria-label': label }, on: { click: () => fly(id) } },
        ...spaced(
          el('span', { class: 'continent__name', text: id }),
          el('span', { class: 'continent__bar', attrs: { 'aria-hidden': 'true' } }, el('span', { class: 'continent__fill', style: { width: `${s.percent}%` } })),
          el('span', { class: 'continent__pct', text: `${s.percent}% explored`, attrs: { 'aria-hidden': 'true' } })));
    });

    // Only offered where the device can do 3D. Choosing is remembered for next time (see `createViewChoice`).
    const { view } = this.routes;
    const viewEl = view.supported ? createViewToggle({ mode: view.mode(), onChange: (next) => { view.choose(next); this.routes.hub(); } }) : null;

    this.ui.append(hud.el, el('div', { class: `hub${this.layoutClass()}` },
      el('div', { class: 'hub__map' }, this.#map.el),
      el('p', { class: 'hub__summary', text: `${summary.world.percent}% of the world explored (${summary.world.explored} of ${summary.world.total} countries)` }),
      picker.el,
      el('h2', { class: 'hub__heading', text: 'Where to next?' }),
      el('div', { class: 'continents' }, ...continents),
      el('div', { class: 'hub__actions' },
        createButton({ label: 'Whole world', icon: '🌍', variant: 'primary', onClick: () => fly('world') }),
        createButton({ label: 'India: states and capitals', icon: '📍', onClick: () => this.routes.india() }),
        createButton({ label: `Passport (${summary.world.explored})`, icon: '📘', onClick: () => this.routes.passport() }),
        viewEl)));
    this.#map.setHome(WORLD_VIEW);
    this.#map.setExplored(exploredCodes(progress));
  }

  exit() {
    this.#map?.destroy();
  }

  /**
   * Makes the map on the hub. The 2D map is an SVG; the 3D version of this scene overrides this to return a globe with the
   * same interface (plus the optional `update` and `render` a 3D picture needs).
   * @param {{ world: import('../ui/worldData.js').World, label: string }} options
   * @returns {ReturnType<typeof createWorldMap>}
   */
  createMap(options) {
    return createWorldMap(options);
  }

  /** @returns {string} Extra classes for the screen's main element, with a leading space (the 3D version adds its layout). */
  layoutClass() {
    return '';
  }
}
