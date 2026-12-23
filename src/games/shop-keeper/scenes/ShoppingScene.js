import { ShopKeeperScene } from './ShopKeeperScene.js';
import { el } from '../../../engine/utils/dom.js';
import { GameError } from '../../../engine/utils/errors.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { formatMoney } from '../logic/currency.js';
import { saleScore } from '../logic/scoring.js';
import { MAX_BASKET_RETRIES, TRIPS_PER_ROUND, getShoppingLevel } from '../logic/shoppingLevels.js';
import { basketTotal, startShopping, submitBasket, submitLeft, tripStatus } from '../logic/shopping.js';
import { cheapestMessage, leftMessage, missingMessage, overMessage } from '../logic/shoppingMessages.js';
import { createPurse } from '../ui/Purse.js';
import { createShelf } from '../ui/Shelf.js';

/** One shopping trip: choose a price tag for everything on the list without spending more than you have, then say what is left. */
export class ShoppingScene extends ShopKeeperScene {
  #state = null;
  #shelf = null;
  #hud = null;
  #basketEl = null;
  #payButton = null;
  #statusEl = null;
  #tillHost = null;
  #afterEl = null;
  #left = null;
  #pending = null;

  /** @param {import('./ShopKeeperScene.js').ShoppingRound} round */
  enter(round) {
    const { services } = this;
    const { currency } = this.data;
    this.round = round;
    this.level = getShoppingLevel(round.levelId);
    const trip = round.trips[round.index];
    if (!trip) throw new GameError('NO_TRIP', `Round has no trip number ${round.index}`, { index: round.index });
    this.#state = startShopping(trip);

    this.#hud = createHud({
      homeHref: services.game.homeHref, title: services.game.title,
      stats: [{ id: 'trip', label: 'Trip' }, { id: 'score', label: 'Score' }],
      onSettings: () => services.openSettings(),
    });
    this.#hud.setStat('trip', `${round.index + 1}/${TRIPS_PER_ROUND}`);
    this.#hud.setStat('score', this.#scoreSoFar());

    const list = el('section', { class: 'list', attrs: { 'aria-label': 'Shopping list' } },
      el('h2', { class: 'shop__heading', text: 'Your shopping list' }),
      el('ul', { class: 'list__items' }, ...trip.lines.map((line) => el('li', {},
        el('span', { class: 'list__icon', text: line.icon, attrs: { 'aria-hidden': 'true' } }),
        el('span', { text: line.quantity > 1 ? `${line.name} × ${line.quantity}` : line.name })))));

    this.#shelf = createShelf({ trip, currency, onChange: () => this.#showBasket() });
    // Easy adds the basket up for the child; the other levels leave the adding to them.
    this.#basketEl = this.level.showTotal ? el('p', { class: 'shelf__basket', attrs: { role: 'status' } }) : null;
    this.#payButton = createButton({ label: 'Pay', icon: '💰', variant: 'primary', big: true, onClick: () => this.#pay() });
    this.#statusEl = el('p', { class: 'shop__status', attrs: { role: 'status' } });
    this.#tillHost = el('div');
    this.#afterEl = el('div', { class: 'shop__after' });
    this.#showBasket();

    this.ui.append(this.#hud.el, el('div', { class: 'shop' },
      el('section', { class: 'shop__counter' }, list, createPurse({ amount: trip.budget, currency })),
      el('section', { class: 'shop__work' },
        this.#shelf.el, this.#basketEl, el('div', { class: 'shop__actions' }, this.#payButton), this.#statusEl, this.#tillHost, this.#afterEl)));
  }

  #scoreSoFar() {
    return this.round.results.reduce((total, r) => total + r.score, 0);
  }

  #showBasket() {
    if (this.#basketEl) this.#basketEl.textContent = `In your basket: ${formatMoney(basketTotal(this.#state.trip, this.#shelf.picks()), this.data.currency)}`;
  }

  // ---------------------------------------------------------- the basket

  #pay() {
    if (this.#state.phase !== 'basket') return;
    const { currency } = this.data;
    const { audio } = this.services;
    const result = submitBasket(this.#state, this.#shelf.picks());
    this.#state = result.state;
    const handlers = {
      incomplete: () => { audio.play('boop'); this.#statusEl.textContent = missingMessage(result.missing); },
      over: () => {
        audio.play('boop');
        const left = MAX_BASKET_RETRIES - this.#state.basketWrong + 1;
        this.#statusEl.textContent = `${overMessage(result.over, currency)} You have ${left === 1 ? '1 try' : `${left} tries`} left.`;
      },
      paid: () => { audio.play('ding'); this.#statusEl.textContent = 'Paid! Now count what is left.'; this.#openTill(); },
      revealed: () => {
        audio.play('boop');
        this.#shelf.select(result.picks);
        this.#showBasket();
        this.#statusEl.textContent = cheapestMessage(this.#state.spent, currency);
        this.#openTill();
      },
    };
    const handle = handlers[result.kind];
    if (!handle) throw new GameError('BAD_BASKET_OUTCOME', `Unknown basket outcome "${result.kind}"`, { kind: result.kind });
    handle();
  }

  /** The basket is paid for: it cannot change now, and the till asks how much money is left. */
  #openTill() {
    this.#shelf.lock();
    this.#payButton.disabled = true;
    const { currency } = this.data;
    const money = (n) => formatMoney(n, currency);
    const { trip, spent } = this.#state;
    const picks = this.#shelf.picks();
    // What was bought, price by price, so that the sum can be done from here.
    const receipt = trip.lines.map((line, i) => {
      const price = money(line.prices[picks[i]]);
      return `${line.name} ${line.quantity > 1 ? `${line.quantity} × ${price}` : price}`;
    }).join(', ');

    const message = el('p', { class: 'till__message', attrs: { role: 'status' } });
    const input = el('input', {
      class: 'till__input',
      attrs: { id: 'money-left', type: 'text', inputmode: 'numeric', pattern: '[0-9]*', autocomplete: 'off', maxlength: 6, 'aria-describedby': 'left-help' },
      on: { keydown: (event) => { if (event.key === 'Enter') { event.preventDefault(); this.#checkLeft(); } } },
    });
    const check = createButton({ label: 'Check', variant: 'primary', onClick: () => this.#checkLeft() });
    this.#left = { input, check, message };
    this.#tillHost.append(el('div', { class: 'till' },
      el('p', { class: 'till__receipt', text: `You bought: ${receipt}.${this.level.showTotal ? ` Total ${money(spent)}.` : ''}` }),
      el('label', { class: 'till__label', attrs: { for: 'money-left' }, text: `How much money is left (${currency.symbol})?` }),
      el('div', { class: 'till__entry' }, el('span', { class: 'till__symbol', text: currency.symbol, attrs: { 'aria-hidden': 'true' } }), input, check),
      el('p', { class: 'till__help', attrs: { id: 'left-help' }, text: 'Type the number and press Enter or "Check".' }),
      message));
    input.focus();
  }

  // ------------------------------------------------------- what is left

  #checkLeft() {
    if (this.#state.phase !== 'left') return;
    const { currency } = this.data;
    const { audio } = this.services;
    const { input, check, message } = this.#left;
    const result = submitLeft(this.#state, input.value);
    this.#state = result.state;
    if (result.kind === 'invalid') {
      audio.play('boop');
      message.textContent = 'Type the money left as a number, like 15.';
      return;
    }
    message.textContent = leftMessage(result, { budget: this.#state.trip.budget, spent: this.#state.spent }, currency);
    if (result.kind === 'wrong') {
      audio.play('boop');
      return;
    }
    audio.play(result.kind === 'right' ? 'cheer' : 'boop');
    input.disabled = true;
    check.disabled = true;
    this.#finish();
  }

  #finish() {
    const status = tripStatus(this.#state);
    const score = saleScore(status, false);
    const { trip, spent } = this.#state;
    this.#pending = { trip: this.round.index + 1, budget: trip.budget, spent, left: trip.budget - spent, status, score };
    this.#hud.setStat('score', this.#scoreSoFar() + score);

    const last = this.round.index + 1 >= TRIPS_PER_ROUND;
    const next = createButton({
      label: last ? 'See results' : 'Next trip', icon: '▶', variant: 'primary', big: true,
      onClick: () => {
        const round = { ...this.round, index: this.round.index + 1, results: [...this.round.results, this.#pending] };
        if (last) this.routes.shopResults(round);
        else this.routes.shop(round);
      },
    });
    this.#afterEl.append(next);
    next.focus();
  }
}
