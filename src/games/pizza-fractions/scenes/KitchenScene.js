import { PizzaScene } from './PizzaScene.js';
import { el } from '../../../engine/utils/dom.js';
import { GameError } from '../../../engine/utils/errors.js';
import { createButton, setDisabled } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { launchConfetti } from '../../../engine/ui/Confetti.js';
import { getLevel, CUSTOMERS_PER_ROUND } from '../logic/levels.js';
import { emptyPizza, toggleSlice } from '../logic/pizza.js';
import { newAttempt, serve } from '../logic/counter.js';
import { hintFor, offSlices, sameAmountNote } from '../logic/orderChecker.js';
import { coinsFor } from '../logic/scoring.js';
import { makeBonus, BONUS_COINS } from '../logic/bonus.js';
import { format } from '../logic/fraction.js';
import { toppingById } from '../logic/toppings.js';
import { createPizzaView } from '../ui/PizzaView.js';
import { createCutPicker } from '../ui/CutPicker.js';
import { createOrderTicket, createFractionEl } from '../ui/OrderTicket.js';
import { createFractionPie, describeLine } from '../ui/FractionPie.js';

const MOODS = { waiting: '🙂', thinking: '🤔', happy: '😋', unhappy: '😞' };
const toppingLabel = (id) => toppingById(id).label;

/** One customer: read the ticket, decorate the pizza, press Serve. In cut-it-yourself the child cuts the pizza first. */
export class KitchenScene extends PizzaScene {
  #order = null;
  #attempt = null;
  #pizza = null;
  #topping = null;
  #pizzaView = null;
  #cutting = false;
  #cutPicker = null;
  #hud = null;
  #faceEl = null;
  #speechEl = null;
  #thoughtEl = null;
  #statusEl = null;
  #afterEl = null;
  #trayButtons = new Map();
  #serveButton = null;
  #settled = false;
  #bonusChoices = [];
  /** The result of this customer, filled in when they are served and handed to the next scene. */
  #pending = null;

  /** @param {import('./PizzaScene.js').Round} round */
  enter(round) {
    const { services } = this;
    this.round = round;
    this.level = getLevel(round.levelId);
    this.#order = round.orders[round.index];
    if (!this.#order) throw new GameError('NO_ORDER', `Round has no order number ${round.index}`, { index: round.index });
    this.#attempt = newAttempt(this.#order);
    this.#cutting = round.cut === true;
    // Cut-it-yourself starts with a whole pizza (no slices at all): choosing the cut is the child's first job.
    this.#pizza = emptyPizza(this.#cutting ? 0 : this.#order.slices);
    this.#topping = this.#order.lines[0].topping;

    this.#hud = createHud({
      homeHref: services.game.homeHref, title: services.game.title,
      stats: [{ id: 'customer', label: 'Customer' }, { id: 'coins', label: 'Coins' }],
      onSettings: () => services.openSettings(),
    });
    this.#hud.setStat('customer', `${round.index + 1}/${CUSTOMERS_PER_ROUND}`);
    this.#hud.setStat('coins', this.#coinsSoFar());

    this.#faceEl = el('div', { class: 'customer__face', text: MOODS.waiting, attrs: { 'aria-hidden': 'true' } });
    this.#speechEl = el('p', { class: 'customer__speech', text: `Hi! I'd like a pizza, please.` });
    this.#thoughtEl = el('div', { class: 'thought', attrs: { role: 'group', 'aria-label': 'What the customer wanted' } });
    this.#thoughtEl.hidden = true;
    this.#statusEl = el('p', { class: 'kitchen__status', attrs: { role: 'status' } });
    this.#afterEl = el('div', { class: 'kitchen__after' });

    this.#pizzaView = this.makePizzaView({ slices: this.#pizza.length, onToggle: (i) => this.#onSlice(i) });
    this.#cutPicker = this.#cutting ? createCutPicker({ choices: this.level.slices, onChoose: (count) => this.#cut(count) }) : null;
    this.#serveButton = createButton({ label: 'Serve', icon: '🍽', variant: 'primary', big: true, onClick: () => this.#serve() });

    const tray = el('div', { class: 'tray', attrs: { role: 'group', 'aria-label': 'Toppings' } },
      ...this.level.toppings.map((id) => this.#toppingButton(id)));
    this.#syncTray();

    const customer = el('section', { class: 'kitchen__customer' },
      el('div', { class: 'customer' }, this.#faceEl, el('div', { class: 'customer__talk' },
        el('p', { class: 'customer__name', text: this.#order.customer }), this.#speechEl)),
      createOrderTicket(this.#order, { cutByChild: this.#cutting }), this.#thoughtEl);
    const actions = el('div', { class: 'kitchen__actions' }, this.#serveButton);
    this.ui.append(this.#hud.el, this.layout({
      customer, cutPicker: this.#cutPicker?.el ?? null, pizzaView: this.#pizzaView, tray, actions, status: this.#statusEl, after: this.#afterEl,
    }));
    this.#render();
    if (this.#cutting) this.#statusEl.textContent = 'First, cut the pizza.';
  }

  /**
   * Makes the pizza the child decorates. The 3D kitchen overrides this; whatever it makes has to offer what `PizzaView` offers (`el`, `render`,
   * `focusSlice` and `recut`), and may also offer `tick`, `draw` and `dispose` (the 3D pizza animates and holds graphics memory).
   * @param {{ slices: number, onToggle: (index: number) => void }} options `slices: 0` is a pizza not cut yet.
   */
  makePizzaView(options) {
    return createPizzaView(options);
  }

  /**
   * Puts the screen's parts together. The default is the flat kitchen: the customer and their order, then the cut buttons (cut-it-yourself
   * only), the pizza, the toppings and the Serve button. The 3D kitchen overrides this to put the picture on top and everything else in a panel
   * under (or beside) it.
   * @param {{
   *   customer: HTMLElement, cutPicker: HTMLElement|null, pizzaView: { el: HTMLElement }, tray: HTMLElement, actions: HTMLElement,
   *   status: HTMLElement, after: HTMLElement
   * }} parts
   * @returns {HTMLElement} The `main` element.
   */
  layout({ customer, cutPicker, pizzaView, tray, actions, status, after }) {
    return el('div', { class: 'kitchen' }, customer, el('section', { class: 'kitchen__work' }, cutPicker, pizzaView.el, tray, actions, status, after));
  }

  /** Frees what the pizza holds (the 3D pizza holds graphics memory). */
  exit() {
    this.#pizzaView?.dispose?.();
  }

  /** @param {number} dt Seconds since the last frame. */
  update(dt) {
    this.#pizzaView?.tick?.(dt);
  }

  render() {
    this.#pizzaView?.draw?.();
  }

  #coinsSoFar() {
    return this.round.results.reduce((sum, r) => sum + r.coins, 0);
  }

  #toppingButton(id) {
    const topping = toppingById(id);
    const button = el('button', {
      class: 'topping', attrs: { type: 'button', 'aria-pressed': 'false' },
      on: { click: () => { this.#topping = id; this.#syncTray(); this.services.audio.play('click'); } },
    }, el('span', { class: 'topping__icon', text: topping.icon, attrs: { 'aria-hidden': 'true' } }), el('span', { class: 'topping__label', text: topping.label }));
    this.#trayButtons.set(id, button);
    return button;
  }

  #syncTray() {
    for (const [id, button] of this.#trayButtons) button.setAttribute('aria-pressed', String(id === this.#topping));
  }

  #render(off = []) {
    this.#pizzaView.render(this.#pizza, { off, locked: this.#settled });
  }

  /** A new cut is a new, bare pizza. */
  #cut(count) {
    if (this.#settled) return;
    this.#pizza = emptyPizza(count);
    this.#pizzaView.recut(count);
    this.services.audio.play('click');
    this.#render();
    this.#statusEl.textContent = `Cut into ${count} slices. Now add your toppings.`;
  }

  #onSlice(index) {
    if (this.#settled) return;
    this.#pizza = toggleSlice(this.#pizza, index, this.#topping);
    this.services.audio.play('pop');
    // Any change means the old "check these slices" marks are stale.
    this.#render();
    this.#statusEl.textContent = '';
  }

  // ------------------------------------------------------------ serving

  #serve() {
    if (this.#settled) return;
    // Not a serve at all, so it costs no try.
    if (this.#pizza.length === 0) {
      this.services.audio.play('boop');
      this.#say('Cut the pizza first!');
      return;
    }
    const outcome = serve(this.#attempt, this.#pizza);
    this.#attempt = outcome.attempt;
    const handlers = { empty: () => this.#onEmpty(), correct: () => this.#onCorrect(outcome), wrong: () => this.#onWrong(outcome), failed: () => this.#onFailed(outcome) };
    const handle = handlers[outcome.kind];
    if (!handle) throw new GameError('BAD_SERVE_OUTCOME', `Unknown serve outcome "${outcome.kind}"`, { kind: outcome.kind });
    handle();
  }

  #onEmpty() {
    this.services.audio.play('boop');
    this.#say('Add some toppings first!');
  }

  #onWrong({ result, retriesLeft }) {
    const { audio } = this.services;
    audio.play('boop');
    this.#setMood('thinking', 'Hmm, not quite what I ordered…');
    this.#showThought(false);
    this.#render(offSlices(this.#order, this.#pizza));
    const tries = retriesLeft === 1 ? '1 try' : `${retriesLeft} tries`;
    this.#say(`${hintFor(result, toppingLabel)} You have ${tries} left.`);
  }

  #onCorrect({ status, result }) {
    const { audio } = this.services;
    this.#settle();
    audio.play(status === 'first' ? 'cheer' : 'ding');
    this.#setMood('happy', 'Yum! Thank you!');
    this.#thoughtEl.hidden = true;
    // When the child's cut is not the one the order writes, say that the two are the same amount: the point of cutting it oneself.
    const same = this.#cutting ? sameAmountNote(result) : '';
    this.#say(`Perfect! +${coinsFor(status)} coins.${same ? ` ${same}.` : ''}`);
    this.#record({ status, coins: coinsFor(status), bonus: null });
    if (this.level.bonus) this.#askBonus();
    else this.#offerNext();
  }

  #onFailed({ result }) {
    this.#settle();
    this.services.audio.play('boop');
    this.#setMood('unhappy', 'Oh no… I will go somewhere else.');
    this.#showThought(true);
    this.#say(`${hintFor(result, toppingLabel)} No coins this time.`);
    this.#record({ status: 'failed', coins: 0, bonus: null });
    this.#offerNext();
  }

  /** Locks the pizza and the buttons once this customer is done. */
  #settle() {
    this.#settled = true;
    setDisabled(this.#serveButton, true);
    for (const button of this.#trayButtons.values()) button.disabled = true;
    this.#cutPicker?.lock();
    this.#render();
  }

  /** Answers a press of Serve where it can be seen: on a small screen the line under the button starts off the bottom. */
  #say(message) {
    this.#statusEl.textContent = message;
    this.#statusEl.scrollIntoView({ block: 'nearest' });
  }

  #setMood(mood, line) {
    this.#faceEl.textContent = MOODS[mood];
    this.#speechEl.textContent = line;
  }

  /** The thought bubble: a little pizza showing what was ordered, so the fraction becomes something you can count. */
  #showThought(final) {
    this.#thoughtEl.replaceChildren(
      el('p', { class: 'thought__title', text: final ? 'This is what I wanted:' : 'I wanted this:' }),
      createFractionPie(this.#order),
      el('p', { class: 'thought__text', text: this.#order.lines.map(describeLine).join(' and ') }));
    this.#thoughtEl.hidden = false;
  }

  // ---------------------------------------------------- after the serve

  #record(partial) {
    const cut = this.#cutting && partial.status !== 'failed' ? ` (cut into ${this.#pizza.length})` : '';
    this.#pending = { customer: this.#order.customer, summary: `${this.#order.lines.map(describeLine).join(' and ')}${cut}`, ...partial };
    this.#hud.setStat('coins', this.#coinsSoFar() + partial.coins);
  }

  #offerNext() {
    const last = this.round.index + 1 >= CUSTOMERS_PER_ROUND;
    const next = createButton({
      label: last ? 'See results' : 'Next customer', icon: '▶', variant: 'primary', big: true,
      onClick: () => {
        const round = { ...this.round, index: this.round.index + 1, results: [...this.round.results, this.#pending] };
        if (last) this.routes.results(round);
        else this.routes.play(round);
      },
    });
    this.#afterEl.append(next);
    next.focus();
  }

  /** Hard level: "Which is bigger?" for two fractions. A wrong answer costs nothing; it shows why. */
  #askBonus() {
    const question = makeBonus(this.services.rng);
    const choice = (side) => el('button', {
      class: 'bonus__choice', attrs: { type: 'button', 'aria-label': `${question[side].num} over ${question[side].den}` },
      on: { click: () => this.#answerBonus(question, side) },
    }, createFractionEl(question[side]));
    const choices = [choice('a'), choice('b')];
    this.#afterEl.append(el('section', { class: 'bonus', attrs: { 'aria-label': 'Bonus question' } },
      el('h2', { class: 'bonus__title', text: 'Bonus: which is bigger?' }),
      el('div', { class: 'bonus__choices' }, ...choices)));
    this.#bonusChoices = choices;
    choices[0].focus();
  }

  #answerBonus(question, side) {
    const right = side === question.answer;
    for (const button of this.#bonusChoices) button.disabled = true;
    this.#bonusChoices[side === 'a' ? 0 : 1].classList.add(right ? 'is-right' : 'is-wrong');
    this.#bonusChoices[question.answer === 'a' ? 0 : 1].classList.add('is-answer');
    this.services.audio.play(right ? 'ding' : 'boop');

    const bigger = question[question.answer];
    const smaller = question[question.answer === 'a' ? 'b' : 'a'];
    this.#pending = { ...this.#pending, bonus: right, coins: this.#pending.coins + (right ? BONUS_COINS : 0) };
    this.#hud.setStat('coins', this.#coinsSoFar() + this.#pending.coins);
    const reveal = el('div', { class: 'bonus__reveal' },
      el('p', { class: 'bonus__verdict', text: `${right ? `Yes! +${BONUS_COINS} coins.` : 'Not quite.'} ${format(bigger)} is bigger than ${format(smaller)}.` }),
      ...[bigger, smaller].map((f) => el('div', { class: 'bar', attrs: { role: 'img', 'aria-label': `${format(f)} of a bar` } },
        el('div', { class: 'bar__fill', style: { width: `${(f.num / f.den) * 100}%` }, text: format(f) }))));
    this.#afterEl.append(reveal);
    this.#offerNext();
  }
}
