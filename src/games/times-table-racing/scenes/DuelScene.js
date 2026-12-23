import { RacingScene } from './RacingScene.js';
import { el } from '../../../engine/utils/dom.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { prefersReducedMotion } from '../../../engine/utils/motion.js';
import { GameError } from '../../../engine/utils/errors.js';
import { Duel } from '../logic/duel.js';
import { createRaceClock } from '../logic/raceClock.js';
import { createCarMotion, createScenery } from '../logic/carMotion.js';
import { RACE_LENGTH, WOBBLE_MS } from '../logic/levels.js';
import { chosenCar, rivalCar } from '../logic/cars.js';
import { createAnswerPanel } from '../ui/AnswerPanel.js';
import { drawTrack } from '../ui/TrackRenderer.js';
import { createPauseOverlay } from '../ui/pauseOverlay.js';
import { registerRaceSounds } from '../ui/raceSounds.js';

export const PLAYER_NAMES = Object.freeze(['Player 1', 'Player 2']);
/** The keys for each player's four answers: the left end of the number row for player 1, the right end for player 2. */
export const PLAYER_KEYS = Object.freeze([Object.freeze(['1', '2', '3', '4']), Object.freeze(['7', '8', '9', '0'])]);
const FEEDBACK_SECONDS = 0.7;

/**
 * Two children racing side by side on one screen, each with their own questions and answer buttons, on the side-on track so
 * both cars are always in sight. For fun only: nothing is saved (see `Duel`).
 */
export class DuelScene extends RacingScene {
  #setup = null;
  #duel = null;
  #clock = createRaceClock();
  #scenery = null;
  #reduced = false;
  /** @type {{ car: import('../logic/cars.js').CarColour, motion: ReturnType<typeof createCarMotion>, panel: ReturnType<typeof createAnswerPanel>, el: HTMLElement, lock: number, feedbackTtl: number }[]} */
  #sides = [];

  // drawing state
  #width = 0;
  #trackRect = { x: 0, y: 0, w: 0, h: 0 };
  #sinceMeasure = 0;
  #time = 0;

  // DOM
  #hud = null;
  #trackEl = null;
  #bannerEl = null;
  #pause = null;
  #announcer = null;
  #offs = [];

  /** @param {import('./RacingScene.js').RaceSetup} setup */
  enter(setup) {
    const { services } = this;
    this.#setup = setup;
    this.#reduced = prefersReducedMotion();
    this.#scenery = createScenery(this.#reduced);
    this.#duel = new Duel({ levelId: setup.levelId, tables: setup.tables, rng: services.rng });
    registerRaceSounds(services.audio);

    const slug = services.game.slug;
    const first = chosenCar(services.rewards.getSave(slug).extra?.car, services.rewards.starsFor(slug));
    this.#sides = [first, rivalCar(first)].map((car, player) => this.#createSide(car, player));

    this.ui.classList.add('race', 'duel');
    this.#buildDom();

    this.#offs.push(
      services.input.on('key', (event) => this.#onKey(event)),
      services.input.on('visibility', ({ hidden }) => { if (hidden) this.#setPaused(true); }),
    );
  }

  exit() {
    for (const off of this.#offs) off();
    this.#offs = [];
  }

  resize(width) {
    this.#width = width;
    this.#measure();
  }

  // ------------------------------------------------------------------ DOM

  #createSide(car, player) {
    const panel = createAnswerPanel({
      mode: 'choice', keys: PLAYER_KEYS[player], instant: true, live: false, onAnswer: (value) => this.#onAnswer(player, value),
    });
    const racer = this.#duel.racer(player);
    panel.setQuestion(racer.question, racer.options);
    panel.setDisabled(true); // until "Go!"
    const root = el('section', { class: 'duel__side', attrs: { 'aria-label': PLAYER_NAMES[player] } },
      el('h2', { class: 'duel__name' }, el('span', { class: 'menu__swatch', style: { background: car.hex }, attrs: { 'aria-hidden': 'true' } }), PLAYER_NAMES[player]),
      panel.el);
    return { car, motion: createCarMotion(), panel, el: root, lock: 0, feedbackTtl: 0 };
  }

  #buildDom() {
    const { services } = this;
    this.#hud = createHud({
      homeHref: services.game.homeHref, title: services.game.title,
      stats: PLAYER_NAMES.map((name, player) => ({ id: `player-${player}`, label: name })),
      onSettings: () => this.#openSettings(),
    });
    this.#sides.forEach((_, player) => this.#syncStat(player));

    this.#bannerEl = el('div', { class: 'race__banner', attrs: { 'aria-hidden': 'true' } });
    this.#trackEl = el('div', { class: 'race__track', attrs: { role: 'img', 'aria-label': 'Race track: the two cars' } }, this.#bannerEl);
    this.#pause = createPauseOverlay(() => this.#setPaused(false));
    this.#announcer = el('div', { class: 'sr-only', attrs: { 'aria-live': 'polite' } });
    this.ui.append(this.#hud.el,
      el('div', { class: 'race__stage' }, this.#trackEl, el('div', { class: 'duel__panels' }, ...this.#sides.map((side) => side.el)), this.#pause.el),
      this.#announcer);
  }

  #syncStat(player) {
    this.#hud.setStat(`player-${player}`, `${this.#duel.racer(player).correct}/${RACE_LENGTH}`);
  }

  #announce(text) {
    this.#announcer.textContent = text;
  }

  // ----------------------------------------------------------------- input

  #onKey(event) {
    if (this.#clock.done) return;
    if (event.key === 'Escape') {
      this.#setPaused(!this.#clock.paused);
      return;
    }
    if (event.repeat) return;
    for (const [player, keys] of PLAYER_KEYS.entries()) {
      const index = keys.indexOf(event.key);
      // A disabled panel (countdown, pause, a wrong answer being shown) takes no key.
      if (index >= 0) this.#sides[player].panel.choose(index);
    }
  }

  async #openSettings() {
    this.#setPaused(true);
    await this.services.openSettings();
    // Stay paused: the Resume button is the clear way back, so the clock never runs under the dialog.
  }

  #setPaused(paused) {
    if (!this.#clock.setPaused(paused)) return;
    this.#pause.el.hidden = !paused;
    for (const side of this.#sides) side.panel.setDisabled(paused || !this.#clock.racing || side.lock > 0);
    if (paused) this.#pause.resume.focus();
    this.#announce(paused ? 'Paused' : 'Back in the race');
  }

  /** @param {number} player @param {number} value */
  #onAnswer(player, value) {
    const side = this.#sides[player];
    if (!this.#clock.racing || this.#clock.paused || side.lock > 0) return;
    const { audio } = this.services;
    const result = this.#duel.answer(player, value, this.#clock.elapsedMs);
    const name = PLAYER_NAMES[player];
    const handlers = {
      correct: () => {
        audio.play('vroom');
        side.motion.kick();
        this.#syncStat(player);
        this.#showFeedback(side, 'Vroom!', 'good');
        if (result.finished) this.#beginFinish(player);
        else {
          const racer = this.#duel.racer(player);
          side.panel.setQuestion(racer.question, racer.options);
          this.#announce(`${name}: right, ${racer.correct} of ${RACE_LENGTH}`);
        }
      },
      wrong: () => {
        audio.play('squeak');
        side.motion.shake();
        side.lock = WOBBLE_MS / 1000;
        side.panel.setDisabled(true);
        side.panel.showReveal(result.equation);
        this.#showFeedback(side, 'Not quite.', 'bad');
        this.#announce(`${name}: not quite. ${result.equation}`);
      },
    };
    const handle = handlers[result.kind];
    // The buttons only offer whole numbers, so an "invalid" answer here would be a bug.
    if (!handle) throw new GameError('BAD_ANSWER_OUTCOME', `Unexpected answer outcome "${result.kind}"`, { kind: result.kind, player });
    handle();
  }

  #showFeedback(side, text, tone) {
    side.panel.setFeedback(text, tone);
    side.feedbackTtl = FEEDBACK_SECONDS;
  }

  #beginFinish(player) {
    this.#clock.finish();
    for (const side of this.#sides) side.panel.setDisabled(true);
    this.services.audio.play('cheer');
    this.#bannerEl.textContent = `${PLAYER_NAMES[player]} wins!`;
    this.#bannerEl.hidden = false;
    this.#announce(`${PLAYER_NAMES[player]} crossed the finish line first!`);
  }

  // ------------------------------------------------------------------ loop

  update(dt) {
    if (this.#clock.paused) return;
    this.#time += dt;
    this.#sinceMeasure += dt;
    if (this.#sinceMeasure > 0.5) this.#measure();

    for (const side of this.#sides) {
      if (side.feedbackTtl <= 0) continue;
      side.feedbackTtl -= dt;
      if (side.feedbackTtl <= 0 && side.lock <= 0) side.panel.setFeedback('', 'info');
    }

    const change = this.#clock.tick(dt);
    if (change === 'over') {
      this.routes.duelResults({
        ...this.#setup, winner: this.#duel.winner, timeMs: this.#clock.elapsedMs,
        racers: this.#sides.map((_, player) => ({ correct: this.#duel.racer(player).correct, wrong: this.#duel.racer(player).wrong })),
      });
      return;
    }
    if (change === 'go') {
      for (const side of this.#sides) side.panel.setDisabled(false);
      this.#announce('Go!');
    }
    this.#bannerEl.hidden = this.#clock.racing;
    if (this.#clock.countingDown) this.#bannerEl.textContent = this.#clock.banner;
    if (this.#clock.racing && change !== 'go') this.#tickLocks(dt);

    this.#animateCars(dt);
  }

  /** After a wrong answer the fact stays up for a moment, then that player alone gets the next question. */
  #tickLocks(dt) {
    this.#sides.forEach((side, player) => {
      if (side.lock <= 0) return;
      side.lock -= dt;
      if (side.lock > 0) return;
      const racer = this.#duel.racer(player);
      side.panel.setQuestion(racer.question, racer.options);
      side.panel.setDisabled(false);
      side.panel.setFeedback('', 'info');
    });
  }

  #animateCars(dt) {
    const moved = this.#sides.map((side, player) => side.motion.move(dt, this.#duel.racer(player).progress));
    this.#scenery.advance(dt, Math.max(...moved));
  }

  #measure() {
    this.#sinceMeasure = 0;
    if (this.#trackEl) this.#trackRect = this.rectOf(this.#trackEl);
  }

  render(ctx) {
    if (!ctx || !this.#width) return;
    const [first, second] = this.#sides;
    drawTrack(ctx, this.#trackRect, {
      car: first.car.hex, playerLabel: PLAYER_NAMES[0], player: first.motion.shown, boost: first.motion.boost, wobble: first.motion.wobble,
      rival: { car: second.car.hex, label: PLAYER_NAMES[1], progress: second.motion.shown, boost: second.motion.boost, wobble: second.motion.wobble },
      scroll: this.#scenery.scroll, wheel: this.#scenery.wheel, time: this.#time, reduced: this.#reduced, count: RACE_LENGTH,
    });
  }
}
