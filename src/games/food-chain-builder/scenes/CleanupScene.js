import { FoodScene } from './FoodScene.js';
import { el, spaced } from '../../../engine/utils/dom.js';
import { GameError } from '../../../engine/utils/errors.js';
import { shuffle } from '../../../engine/utils/random.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { launchConfetti } from '../../../engine/ui/Confetti.js';
import { buildLoop, tryStep } from '../logic/cleanup.js';

/**
 * The bonus after a habitat, "Close the loop": the steps of one food chain and what happens after its last animal dies are offered
 * in a mixed-up order, and the child taps them in the order they happen. A wrong tap asks the question that leads to the right one.
 * It earns no stars.
 */
export class CleanupScene extends FoodScene {
  #loop = null;
  #placed = 1;
  #listEl = null;
  #statusEl = null;
  #choicesEl = null;
  #leftEl = null;
  #afterEl = null;

  /** @param {{ habitatId: string }} params */
  enter({ habitatId }) {
    const { services, data } = this;
    const habitat = this.habitat(habitatId);
    if (!habitat) throw new GameError('UNKNOWN_HABITAT', `There is no habitat "${habitatId}"`, { habitatId });
    this.#loop = buildLoop(habitat, data.lookup, data.cleanup);
    this.#placed = 1;

    this.#listEl = el('ol', { class: 'loop', attrs: { 'aria-label': 'The loop so far' } });
    this.#leftEl = el('p', { class: 'cleanup__left' });
    this.#statusEl = el('p', { class: 'cleanup__status', attrs: { role: 'status' }, text: 'What happens next? Tap it.' });
    this.#choicesEl = el('div', { class: 'cleanup__choices', attrs: { role: 'group', 'aria-label': 'What happens next?' } },
      ...shuffle(services.rng, this.#loop.steps.slice(1)).map((step) => this.#choice(step)));
    this.#afterEl = el('div', { class: 'cleanup__after' });

    // Short, so it is not cut off in a phone's top bar; the place is in the steps.
    const hud = createHud({ homeHref: services.game.homeHref, title: 'Clean-up crew', onSettings: () => services.openSettings() });
    this.ui.append(hud.el, el('div', { class: 'cleanup' },
      el('h1', { class: 'cleanup__title', text: 'Close the loop' }),
      el('p', { class: 'cleanup__intro', text: 'Nature wastes nothing. Tap the steps in the order they happen.' }),
      el('div', { class: 'cleanup__board' },
        el('div', { class: 'cleanup__so-far' }, this.#listEl, this.#leftEl),
        el('div', { class: 'cleanup__next' }, this.#statusEl, this.#choicesEl)),
      this.#afterEl));
    this.#drawList();
  }

  #choice(step) {
    const button = el('button', {
      class: 'cleanup__choice', attrs: { type: 'button', 'data-step': step.id }, on: { click: () => this.#tap(step, button) },
    }, ...spaced(el('span', { class: 'cleanup__icon', text: step.icon, attrs: { 'aria-hidden': 'true' } }), el('span', { text: step.text })));
    return button;
  }

  #tap(step, button) {
    const { services } = this;
    const result = tryStep(this.#loop, this.#placed, step.id);
    this.#statusEl.textContent = result.message;
    for (const other of this.#choicesEl.children) other.classList.remove('is-wrong');
    if (!result.right) {
      button.classList.add('is-wrong');
      services.audio.play('boop');
      services.speech.speak(result.message);
      return;
    }
    this.#placed = result.placed;
    services.audio.play('ding');
    services.speech.speak(result.message);
    // The tapped button goes away, so the focus moves on to the one beside it rather than back to the top of the page.
    const next = button.nextElementSibling ?? button.previousElementSibling;
    button.remove();
    this.#drawList();
    if (result.done) this.#finish();
    else next?.focus();
  }

  #drawList() {
    const { steps } = this.#loop;
    this.#listEl.replaceChildren(...steps.slice(0, this.#placed).map((step) => el('li', { class: 'loop__step' },
      ...spaced(el('span', { class: 'cleanup__icon', text: step.icon, attrs: { 'aria-hidden': 'true' } }), el('span', { text: step.text })))));
    const left = steps.length - this.#placed;
    this.#leftEl.textContent = left ? `${left} ${left === 1 ? 'step' : 'steps'} to go` : '↺ And round again.';
  }

  #finish() {
    const { services } = this;
    services.audio.play('cheer');
    launchConfetti({ rng: services.rng, count: 50 });
    this.#listEl.classList.add('is-closed');
    this.#choicesEl.remove();
    const menu = createButton({ label: 'Choose a habitat', icon: '🌍', variant: 'primary', big: true, onClick: () => this.routes.menu() });
    this.#afterEl.replaceChildren(
      el('h2', { text: 'The clean-up crew' }),
      el('ul', { class: 'cleanup__crew' }, ...this.#loop.cleaners.map((cleaner) => el('li', { class: 'cleanup__cleaner' },
        el('span', { class: 'cleanup__icon', text: cleaner.icon, attrs: { 'aria-hidden': 'true' } }),
        el('span', { text: cleaner.fact })))),
      el('div', { class: 'result__actions' }, menu, createButton({ label: 'Home', icon: '🏠', href: services.game.homeHref })));
    menu.focus();
  }
}
