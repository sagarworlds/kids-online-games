import { HopScene } from './HopScene.js';
import { el, spaced } from '../../../engine/utils/dom.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { emptySystem, realSystem, placePlanet, describePlacement } from '../logic/sandbox.js';
import { createPlanetArt } from '../ui/PlanetArt.js';
import { createSolarSystemView } from '../ui/SolarSystemView.js';

/** The tool that empties an orbit, chosen like a planet. */
const EMPTY = 'empty';

/**
 * "Build your own solar system": pick a planet, then tap an orbit to put it there, as often as you like. The planets go round at
 * the speed of their orbit, not of the planet, which is the thing to notice. A free play screen: no score, nothing saved.
 */
export class SandboxScene extends HopScene {
  #system = [];
  /** The planet id (or EMPTY) that the next tap on an orbit places. */
  #tool = null;
  #view = null;
  #statusEl = null;
  #toolButtons = new Map();
  #orbitButtons = [];

  enter() {
    const { services, data } = this;
    this.#system = emptySystem(data.planets);
    this.#view = createSolarSystemView(data.planets);
    this.#statusEl = el('p', { class: 'sandbox__status', attrs: { role: 'status' }, text: 'Pick a planet, then tap an orbit to put it there.' });

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.ui.append(hud.el, el('div', { class: 'sandbox' },
      el('h1', { class: 'sandbox__title', text: 'Build your own solar system' }),
      el('p', { class: 'sandbox__help', text: 'The farther the orbit, the longer the year. In the green ring water can stay liquid.' }),
      el('div', { class: 'sandbox__main' },
        el('div', { class: 'sandbox__view' }, this.#view.el, this.#statusEl),
        el('div', { class: 'sandbox__controls' },
          this.#buildTools(),
          this.#buildOrbits(),
          el('div', { class: 'sandbox__actions' },
            createButton({ label: 'Real solar system', icon: '🪐', onClick: () => this.#replace(realSystem(data.planets), 'This is the real solar system: every planet in its own orbit.') }),
            createButton({ label: 'Clear all', icon: '🧹', onClick: () => this.#replace(emptySystem(data.planets), 'All the orbits are empty.') }),
            createButton({ label: 'Menu', icon: '⬅️', onClick: () => this.routes.menu() }))))));
    this.#render();
  }

  update(dt) {
    this.#view?.advance(dt);
  }

  #buildTools() {
    const tool = (id, name, art) => {
      const button = el('button', {
        class: 'sandbox__tool', attrs: { type: 'button', 'aria-pressed': 'false', 'data-tool': id }, on: { click: () => this.#pick(id, name) },
      }, art, el('span', { text: name }));
      this.#toolButtons.set(id, button);
      return button;
    };
    return el('div', { class: 'sandbox__tools', attrs: { role: 'group', 'aria-label': 'What to put in an orbit' } },
      ...this.data.planets.map((planet) => tool(planet.id, planet.name, createPlanetArt(planet, { diameter: 28 }))),
      tool(EMPTY, 'Take away', el('span', { class: 'sandbox__eraser', text: '🧽', attrs: { 'aria-hidden': 'true' } })));
  }

  #buildOrbits() {
    this.#orbitButtons = this.data.planets.map((_, orbit) => el('button', {
      class: 'sandbox__orbit', attrs: { type: 'button', 'data-orbit': orbit }, on: { click: () => this.#put(orbit) },
    }));
    return el('div', { class: 'sandbox__orbits', attrs: { role: 'group', 'aria-label': 'Orbits, from the Sun outwards' } }, ...this.#orbitButtons);
  }

  #pick(id, name) {
    this.services.audio.play('click');
    this.#tool = id;
    for (const [tool, button] of this.#toolButtons) button.setAttribute('aria-pressed', String(tool === id));
    this.#say(id === EMPTY ? 'Now tap an orbit to empty it.' : `${name} picked. Tap an orbit to put it there.`);
  }

  #put(orbit) {
    const { services, data } = this;
    if (!this.#tool) return this.#say('Pick a planet first, then tap an orbit.');
    const id = this.#tool === EMPTY ? null : this.#tool;
    const wasEmpty = this.#system[orbit] === null;
    this.#system = placePlanet(this.#system, orbit, id);
    this.#render();
    if (!id) {
      services.audio.play('click');
      return this.#say(wasEmpty ? `Orbit ${orbit + 1} is already empty.` : `Orbit ${orbit + 1} is empty now.`);
    }
    services.audio.play('ding');
    const sentence = describePlacement(data.planets, orbit, id);
    this.#say(sentence);
    services.speech.speak(sentence);
  }

  #replace(system, sentence) {
    this.services.audio.play('whoosh');
    this.#system = system;
    this.#render();
    this.#say(sentence);
  }

  #say(text) {
    this.#statusEl.textContent = text;
  }

  /** Redraws the picture and what each orbit button shows. The buttons stay, so keyboard focus does too. */
  #render() {
    this.#view.show(this.#system);
    this.#orbitButtons.forEach((button, orbit) => {
      const planet = this.data.planets.find((p) => p.id === this.#system[orbit]);
      button.setAttribute('aria-label', `Orbit ${orbit + 1}: ${planet ? planet.name : 'empty'}`);
      // Spaced, so the words a sighted child reads ("3 Earth") are also part of the button's spoken name.
      button.replaceChildren(...spaced(
        el('span', { class: 'sandbox__number', text: String(orbit + 1) }),
        planet ? createPlanetArt(planet, { diameter: 28 }) : el('span', { class: 'sandbox__hole' }),
        el('span', { class: 'sandbox__name', text: planet ? planet.name : 'empty' })));
    });
  }
}
