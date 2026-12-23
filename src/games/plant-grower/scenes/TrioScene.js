import { PlantScene } from './PlantScene.js';
import { el, spaced } from '../../../engine/utils/dom.js';
import { GameError } from '../../../engine/utils/errors.js';
import { createRng } from '../../../engine/utils/random.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { LEVELS } from '../logic/levels.js';
import { NEEDS } from '../logic/plants.js';
import { DAYS } from '../logic/simulation.js';
import { createWeather, WEATHER } from '../logic/weather.js';
import { diagnose, worstNeed, problemFor, NEED_ICONS, NEED_LABELS } from '../logic/messages.js';
import { createPots, isTrioFinished, liveTrioDay, trioPlants } from '../logic/trio.js';
import { createPlantArt, plantLook, healthFace } from '../ui/PlantArt.js';
import { createNeedSlider } from '../ui/NeedSlider.js';
import { fillWeatherBanner, weatherEffect } from '../ui/WeatherNote.js';

/**
 * Three plants, one sky. Each morning the child picks a pot and sets its three sliders (every pot keeps its own), then "Next day" lives
 * the day in all three under the same weather, so a rainy day helps one plant and drowns another. As in the single garden, Medium lets
 * each plant speak after a day and Hard says nothing until the journals. It is flat only.
 */
export class TrioScene extends PlantScene {
  #levelId = 'medium';
  #seed = 0;
  #weather = [];
  #pots = [];
  #inputs = {};
  #selected = '';
  #cards = new Map();
  #sliders = {};
  #hud = null;
  #bannerEl = null;
  #promptEl = null;
  #effectEl = null;
  #controlsEl = null;
  #summaryEl = null;
  #actionsEl = null;

  /** @param {{ levelId: 'medium'|'hard', seed?: number }} params */
  enter({ levelId, seed }) {
    const { services, data } = this;
    const plants = LEVELS[levelId] ? trioPlants(data.plants, levelId) : [];
    if (!plants.length) throw new GameError('BAD_LEVEL', `There is no garden of three at the level "${levelId}"`, { levelId });
    this.#levelId = levelId;
    // The week's weather is fixed by a seed before day 1, as in the single garden.
    this.#seed = seed ?? Math.floor(services.rng() * 2 ** 31);
    this.#weather = createWeather(createRng(this.#seed), levelId);
    this.#pots = createPots(plants);
    this.#inputs = Object.fromEntries(plants.map((plant) => [plant.id, { water: 5, sun: 5, food: 5 }]));
    this.#selected = plants[0].id;

    this.#hud = createHud({ homeHref: services.game.homeHref, title: 'My garden', stats: [{ id: 'day', label: 'Day' }], onSettings: () => services.openSettings() });
    this.#bannerEl = el('div', { class: 'weatherbar', attrs: { role: 'status' } });
    this.#cards = new Map(plants.map((plant) => [plant.id, this.#potCard(plant)]));
    for (const need of NEEDS) {
      this.#sliders[need] = createNeedSlider({
        need, label: NEED_LABELS[need], icon: NEED_ICONS[need], value: 5, range: null,
        onInput: (value) => { this.#inputs[this.#selected][need] = value; this.#drawSettings(this.#selected); this.#syncEffect(); },
      });
    }
    this.#promptEl = el('h2', { class: 'garden__heading', attrs: { id: 'trio-prompt' } });
    this.#effectEl = el('p', { class: 'garden__effect', attrs: { 'aria-live': 'polite' } });
    // Named by its heading, so the sliders are heard together with whose they are.
    this.#controlsEl = el('section', { class: 'garden__controls', attrs: { 'aria-labelledby': 'trio-prompt' } },
      this.#promptEl, ...NEEDS.map((need) => this.#sliders[need].el), this.#effectEl);
    this.#summaryEl = el('section', { class: 'summary', attrs: { 'aria-label': 'How the day went' } });
    this.#actionsEl = el('div', { class: 'garden__actions' });

    this.ui.append(this.#hud.el, el('div', { class: 'garden trio' }, this.#bannerEl,
      el('div', { class: 'trio__body' },
        el('div', { class: 'pots', attrs: { role: 'group', 'aria-label': 'Your three plants: tap one to look after it' } }, ...[...this.#cards.values()].map((card) => card.button)),
        el('div', { class: 'garden__side' }, this.#controlsEl, this.#summaryEl, this.#actionsEl))));
    this.#morning();
  }

  #potCard(plant) {
    const art = createPlantArt(plant, { size: 90 });
    const stageEl = el('span', { class: 'pot__stage' });
    const healthEl = el('span', { class: 'pot__health' });
    const setEl = el('span', { class: 'pot__set' });
    const bubbleEl = el('span', { class: 'pot__bubble' });
    const button = el('button', { class: 'pot', attrs: { type: 'button', 'data-plant': plant.id, 'aria-pressed': 'false' }, on: { click: () => this.#select(plant.id) } },
      ...spaced(art.el, el('span', { class: 'pot__name', text: plant.name }), stageEl, healthEl, setEl, bubbleEl));
    return { button, art, stageEl, healthEl, setEl, bubbleEl };
  }

  /** The pot's picture and words after `log` (its latest day, `null` before the first). */
  #drawPot({ plant, state }, log) {
    const card = this.#cards.get(plant.id);
    const hints = LEVELS[this.#levelId].hints !== 'none';
    card.art.update(plantLook(plant, state.stage, log, hints));
    card.stageEl.textContent = plant.stages[state.stage];
    card.healthEl.textContent = `${healthFace(state.health)} Health ${state.health}`;
    const problem = log && hints ? problemFor(worstNeed(diagnose(log.effective, plant, log.scores))) : null;
    card.bubbleEl.replaceChildren(...(problem ? spaced(el('span', { text: problem.icon, attrs: { 'aria-hidden': 'true' } }), el('span', { text: problem.bubble })) : []));
  }

  /** What the pot is set to get today, so all three can be seen at once. */
  #drawSettings(plantId) {
    this.#cards.get(plantId).setEl.replaceChildren(...spaced(...NEEDS.map((need) => el('span', { class: 'pot__need' },
      el('span', { text: NEED_ICONS[need], attrs: { 'aria-hidden': 'true' } }),
      el('span', { class: 'sr-only', text: NEED_LABELS[need].toLowerCase() }),
      ` ${this.#inputs[plantId][need]}`))));
  }

  #select(plantId) {
    this.#selected = plantId;
    for (const [id, card] of this.#cards) card.button.setAttribute('aria-pressed', String(id === plantId));
    this.#promptEl.textContent = `What does the ${this.plant(plantId).name.toLowerCase()} get today?`;
    for (const need of NEEDS) this.#sliders[need].setValue(this.#inputs[plantId][need]);
    this.#syncEffect();
  }

  #syncEffect() {
    const kind = this.#weather[this.#pots[0].state.day];
    this.#effectEl.textContent = kind === undefined ? '' : weatherEffect(this.#inputs[this.#selected], kind, `your ${this.plant(this.#selected).name.toLowerCase()}`);
  }

  #setNext(label, icon, onClick) {
    const button = createButton({ label, icon, variant: 'primary', big: true, onClick });
    this.#actionsEl.replaceChildren(button);
    return button;
  }

  #morning() {
    const day = this.#pots[0].state.day + 1;
    const kind = this.#weather[day - 1];
    this.#hud.setStat('day', `${day}/${DAYS}`);
    fillWeatherBanner(this.#bannerEl, day, kind);
    this.#summaryEl.hidden = true;
    this.#controlsEl.hidden = false;
    for (const pot of this.#pots) {
      this.#drawPot(pot, pot.state.history.at(-1) ?? null);
      this.#drawSettings(pot.plant.id);
    }
    this.#select(this.#selected);
    this.#setNext('Next day', '🌙', () => this.#liveDay());
    this.services.speech.speak(`Day ${day}. ${WEATHER[kind].label}. ${WEATHER[kind].effect}`);
  }

  #liveDay() {
    const { services } = this;
    const { pots, logs } = liveTrioDay(this.#pots, this.#inputs, this.#weather[this.#pots[0].state.day]);
    this.#pots = pots;
    // The pots stay tappable (their bubbles are the day's hints); a tap only picks which one opens in the morning.
    pots.forEach((pot, i) => this.#drawPot(pot, logs[i]));
    services.audio.play(logs.some((log) => log.advanced) ? 'chime' : logs.some((log) => log.healthChange < 0) ? 'boop' : 'pop');
    this.#showSummary(logs);

    const last = isTrioFinished(pots);
    this.#setNext(last ? 'See my garden' : 'Next morning', last ? '🌻' : '🌅',
      () => (last ? this.routes.trioResults({ levelId: this.#levelId, pots: this.#pots, seed: this.#seed }) : this.#morning())).focus();
  }

  /** The day card: one line for each plant. */
  #showSummary(logs) {
    const lines = logs.map((log, i) => {
      const { plant } = this.#pots[i];
      const change = log.healthChange;
      const trend = change > 0 ? { icon: '▲', text: `up ${change} to ${log.health}` }
        : change < 0 ? { icon: '▼', text: `down ${-change} to ${log.health}` }
          : { icon: '＝', text: `still ${log.health}` };
      const growth = log.wilting ? 'It is wilting, but it can get better!' : log.advanced ? `It grew! Now: ${plant.stages[log.stage].toLowerCase()}.` : 'It did not grow today.';
      return el('li', {},
        el('span', { text: trend.icon, attrs: { 'aria-hidden': 'true' } }), ' ',
        el('strong', { text: `${plant.name}:` }), ` health ${trend.text}. ${growth}`);
    });
    this.#summaryEl.replaceChildren(el('h2', { class: 'garden__heading', text: `Day ${logs[0].day} went like this` }), el('ul', { class: 'summary__needs' }, ...lines));
    this.#summaryEl.hidden = false;
    this.#controlsEl.hidden = true;
  }
}
