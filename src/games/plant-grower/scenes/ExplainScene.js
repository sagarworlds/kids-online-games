import { PlantScene } from './PlantScene.js';
import { el } from '../../../engine/utils/dom.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { STEPS, SUMMARY, FERTILISER_NOTE } from '../logic/photosynthesis.js';
import { createPhotosynthesisArt } from '../ui/PhotosynthesisArt.js';

/**
 * "How plants make food": a picture that gains one part at each step (water, air, sunlight, sugar, oxygen) with its sentence. The last
 * step adds the whole of it in one line. Nothing is scored or saved.
 */
export class ExplainScene extends PlantScene {
  #index = 0;
  #art = null;
  #countEl = null;
  #textEl = null;
  #summaryEl = null;
  #backButton = null;
  #nextButton = null;

  enter() {
    const { services } = this;
    this.#index = 0;
    this.#art = createPhotosynthesisArt();
    this.#countEl = el('p', { class: 'explain__count' });
    this.#textEl = el('p', { class: 'explain__text', attrs: { role: 'status' } });
    this.#summaryEl = el('div', { class: 'explain__summary' }, el('p', { text: SUMMARY }), el('p', { text: FERTILISER_NOTE }));
    this.#backButton = createButton({ label: 'Back', icon: '◀', onClick: () => this.#go(this.#index - 1) });
    this.#nextButton = createButton({ label: 'Next', icon: '▶', variant: 'primary', onClick: () => this.#go(this.#index === STEPS.length - 1 ? 0 : this.#index + 1) });

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.ui.append(hud.el, el('div', { class: 'explain' },
      el('h1', { text: 'How plants make food' }),
      el('div', { class: 'explain__body' },
        this.#art.el,
        el('div', { class: 'explain__side' }, this.#countEl, this.#textEl, this.#summaryEl,
          el('div', { class: 'garden__actions explain__actions' }, this.#backButton, this.#nextButton, createButton({ label: 'Menu', onClick: () => this.routes.menu() }))))));
    this.#show();
  }

  #go(index) {
    if (index < 0) return;
    this.#index = index;
    this.services.audio.play('pop');
    this.#show();
  }

  #show() {
    const step = STEPS[this.#index];
    const last = this.#index === STEPS.length - 1;
    this.#art.show(STEPS.slice(0, this.#index + 1).map((s) => s.id));
    this.#countEl.textContent = `Step ${this.#index + 1} of ${STEPS.length}`;
    this.#textEl.replaceChildren(el('span', { text: step.icon, attrs: { 'aria-hidden': 'true' } }), ` ${step.text}`);
    this.#summaryEl.hidden = !last;
    // Back stays where it is (greyed) on the first step, so the keyboard is never dropped.
    this.#backButton.setAttribute('aria-disabled', String(this.#index === 0));
    this.#nextButton.lastElementChild.textContent = last ? 'Again' : 'Next';
    this.#nextButton.firstElementChild.textContent = last ? '↺' : '▶';
    this.services.speech.speak(last ? `${step.text} ${SUMMARY}` : step.text);
  }
}
