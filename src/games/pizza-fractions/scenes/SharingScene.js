import { PizzaScene } from './PizzaScene.js';
import { el } from '../../../engine/utils/dom.js';
import { GameError } from '../../../engine/utils/errors.js';
import { shuffle } from '../../../engine/utils/random.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { coinsFor } from '../logic/scoring.js';
import { CUSTOMER_NAMES } from '../logic/orderGenerator.js';
import { format } from '../logic/fraction.js';
import { getSharingLevel, shareOut, parseShare, startSharing, answerShare } from '../logic/sharing.js';
import { questionFor, unfairMessage, fairMessage, answerMessage } from '../logic/sharingMessages.js';
import { createCutPicker } from '../ui/CutPicker.js';
import { createShareBoard } from '../ui/ShareBoard.js';
import { createFractionInput } from '../ui/FractionInput.js';

/** One sharing problem: cut the pizzas until the slices share out fairly, then say what fraction of a pizza each friend got. */
export class SharingScene extends PizzaScene {
  #attempt = null;
  #cut = 0;
  #board = null;
  #picker = null;
  #input = null;
  #settled = false;
  #hud = null;
  #statusEl = null;
  #answerEl = null;
  #afterEl = null;

  /** @param {import('./PizzaScene.js').SharingRound} round */
  enter(round) {
    const { services } = this;
    this.round = round;
    const level = getSharingLevel(round.levelId);
    const problem = round.problems[round.index];
    if (!problem) throw new GameError('NO_PROBLEM', `Round has no question number ${round.index}`, { index: round.index });
    this.#attempt = startSharing(problem);

    this.#hud = createHud({
      homeHref: services.game.homeHref, title: services.game.title,
      stats: [{ id: 'question', label: 'Question' }, { id: 'coins', label: 'Coins' }],
      onSettings: () => services.openSettings(),
    });
    this.#hud.setStat('question', `${round.index + 1}/${round.problems.length}`);
    this.#hud.setStat('coins', this.#coinsSoFar());

    this.#board = createShareBoard({ problem, names: shuffle(services.rng, CUSTOMER_NAMES).slice(0, problem.friends) });
    this.#picker = createCutPicker({ choices: level.cuts, label: 'Cut each pizza into', onChoose: (cut) => this.#share(cut) });
    this.#statusEl = el('p', { class: 'kitchen__status', attrs: { role: 'status' } });
    this.#answerEl = el('div', { class: 'share__answer' });
    this.#afterEl = el('div', { class: 'kitchen__after' });

    this.ui.append(this.#hud.el, el('div', { class: 'share' },
      el('h1', { class: 'share__question', text: questionFor(problem) }),
      el('p', { class: 'share__hint', text: 'Cut every pizza the same way, so that everyone gets the same.' }),
      this.#board.pizzas, this.#picker.el, this.#board.plates, this.#statusEl, this.#answerEl, this.#afterEl));
  }

  #coinsSoFar() {
    return this.round.results.reduce((sum, r) => sum + r.coins, 0);
  }

  /** Says it in the status line, and keeps that (or, once they are there, the answer boxes under it) on a phone's screen. */
  #say(message) {
    this.#statusEl.textContent = message;
    (this.#input?.el ?? this.#statusEl).scrollIntoView({ block: 'nearest' });
  }

  #share(cut) {
    this.#cut = cut;
    this.#board.show(cut);
    const shared = shareOut(this.#attempt.problem, cut);
    if (shared.left > 0) {
      this.services.audio.play('boop');
      this.#say(unfairMessage(shared, this.#attempt.problem.friends));
      return;
    }
    this.services.audio.play('pop');
    this.#picker.lock();
    this.#say(fairMessage(shared.each));
    this.#input = createFractionInput({ question: 'What fraction of a pizza does each friend get?', onSubmit: (top, bottom) => this.#check(top, bottom) });
    this.#answerEl.append(this.#input.el);
    // The cut button that had the focus is now disabled, so the answer takes it.
    this.#input.focus();
    this.#input.el.scrollIntoView({ block: 'nearest' });
  }

  #check(top, bottom) {
    if (this.#settled) return;
    const answer = parseShare(top, bottom);
    if (!answer) {
      this.services.audio.play('boop');
      this.#say('Type a number in both boxes. The bottom number cannot be 0.');
      return;
    }
    const outcome = answerShare(this.#attempt, answer);
    this.#attempt = outcome.attempt;
    const { each } = shareOut(this.#attempt.problem, this.#cut);
    const words = answerMessage(outcome, { cut: this.#cut, each, answer });
    if (outcome.kind === 'wrong') {
      this.services.audio.play('boop');
      this.#say(words);
      return;
    }
    this.#finish(outcome.status, words);
  }

  /** @param {import('../logic/scoring.js').OrderStatus} status @param {string} words */
  #finish(status, words) {
    this.#settled = true;
    this.#input.lock();
    const coins = coinsFor(status);
    this.services.audio.play({ first: 'cheer', retry: 'ding', failed: 'boop' }[status]);
    this.#say(`${words} ${coins > 0 ? `+${coins} coins.` : 'No coins this time.'}`);
    this.#hud.setStat('coins', this.#coinsSoFar() + coins);

    const { pizzas, friends } = this.#attempt.problem;
    this.#offerNext({ customer: `${pizzas} ${pizzas === 1 ? 'pizza' : 'pizzas'}, ${friends} friends`, summary: `${format({ num: pizzas, den: friends })} each`, status, coins, bonus: null });
  }

  /** @param {import('./PizzaScene.js').OrderResult} result */
  #offerNext(result) {
    const last = this.round.index + 1 >= this.round.problems.length;
    const next = createButton({
      label: last ? 'See results' : 'Next question', icon: '▶', variant: 'primary', big: true,
      onClick: () => {
        const round = { ...this.round, index: this.round.index + 1, results: [...this.round.results, result] };
        if (last) this.routes.shareResults(round);
        else this.routes.share(round);
      },
    });
    this.#afterEl.append(next);
    next.focus({ preventScroll: true });
    next.scrollIntoView({ block: 'nearest' });
  }
}
