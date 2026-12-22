import { RacingScene } from './RacingScene.js';
import { el } from '../../../engine/utils/dom.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { prefersReducedMotion } from '../../../engine/utils/motion.js';
import { GameError } from '../../../engine/utils/errors.js';
import { Race } from '../logic/race.js';
import { createRaceClock } from '../logic/raceClock.js';
import { createCarMotion, createScenery } from '../logic/carMotion.js';
import { getLevel, RACE_LENGTH, WOBBLE_MS } from '../logic/levels.js';
import { ghostProgressAt } from '../logic/ghost.js';
import { loadGhost, readWeights, tablesKey } from '../logic/saveData.js';
import { formatTime } from '../logic/scoring.js';
import { createAnswerPanel } from '../ui/AnswerPanel.js';
import { drawTrack } from '../ui/TrackRenderer.js';
import { registerRaceSounds } from '../ui/raceSounds.js';
import { chosenCar } from '../logic/cars.js';

const FEEDBACK_SECONDS = 0.7;

/** The race itself: the track on the canvas, and the question and answers below it. */
export class RaceScene extends RacingScene {
  #race = null;
  #level = null;
  #setup = null;
  #ghost = null;
  /** The paint of the child's car (see `cars.js`). */
  #car = null;
  #reduced = false;
  /** Countdown, running time, pause and finish (see `raceClock.js`). */
  #clock = createRaceClock();
  #lock = 0;
  #feedbackTtl = 0;
  #hudClock = 0;

  // drawing state
  #width = 0;
  #height = 0;
  #trackRect = { x: 0, y: 0, w: 0, h: 0 };
  #sinceMeasure = 0;
  #time = 0;
  #scenery = null;
  #player = createCarMotion();
  #ghostCar = createCarMotion();

  // DOM
  #hud = null;
  #trackEl = null;
  #bannerEl = null;
  #panel = null;
  #pauseEl = null;
  #resumeButton = null;
  #announcer = null;
  #offs = [];

  /** @param {import('./RacingScene.js').RaceSetup} setup */
  enter(setup) {
    const { services } = this;
    this.#setup = setup;
    this.#level = getLevel(setup.levelId);
    this.#reduced = prefersReducedMotion();
    this.#scenery = createScenery(this.#reduced);
    const { extra } = services.rewards.getSave(services.game.slug);
    this.#car = chosenCar(extra?.car, services.rewards.starsFor(services.game.slug));
    this.#race = new Race({ levelId: setup.levelId, tables: setup.tables, rng: services.rng, weights: readWeights(extra) });
    this.#ghost = loadGhost(extra, setup.levelId, tablesKey(setup.tables, this.#level), this.#level.ghostPaceMs);

    registerRaceSounds(services.audio);

    this.ui.classList.add('race');
    this.#buildDom();
    this.#syncHud();

    this.#offs.push(
      services.input.on('key', (event) => this.#onKey(event)),
      services.input.on('visibility', ({ hidden }) => { if (hidden) this.#setPaused(true); }),
    );
  }

  exit() {
    for (const off of this.#offs) off();
    this.#offs = [];
    this.unmountTrack();
  }

  /**
   * Called once with the empty box the track is drawn behind (2D) or in (3D). The 2D track is drawn on the game canvas, so
   * this does nothing; the 3D version of this scene overrides the three track hooks to show a 3D picture in the box instead.
   * The race itself (questions, clock, ghost, stars) is this class, so both views play and score the same.
   * @param {HTMLElement} trackEl
   * @param {import('../logic/cars.js').CarColour} car The child's car.
   */
  mountTrack(trackEl, car) {}

  /**
   * Draws the track from the state of the race, once a frame. The 3D version draws its own picture instead, and can fall
   * back to this (`super.paintTrack`) if the graphics are lost in the middle of a race.
   * @param {CanvasRenderingContext2D} ctx
   * @param {{ x: number, y: number, w: number, h: number }} rect Where the track is on the canvas.
   * @param {import('../ui/TrackRenderer.js').TrackState} state
   */
  paintTrack(ctx, rect, state) {
    drawTrack(ctx, rect, state);
  }

  /** Called when the race ends or is left: the place to free anything `mountTrack` made. Safe to call more than once. */
  unmountTrack() {}

  resize(width, height) {
    this.#width = width;
    this.#height = height;
    this.#measure();
  }

  // ------------------------------------------------------------------ DOM

  #buildDom() {
    const { services } = this;
    this.#hud = createHud({
      homeHref: services.game.homeHref, title: services.game.title,
      stats: [{ id: 'done', label: 'Done' }, { id: 'time', label: 'Time' }],
      onSettings: () => this.#openSettings(),
    });

    this.#bannerEl = el('div', { class: 'race__banner', attrs: { 'aria-hidden': 'true' } });
    this.#trackEl = el('div', { class: 'race__track', attrs: { role: 'img', 'aria-label': 'Race track: your car and the ghost car' } }, this.#bannerEl);
    this.mountTrack(this.#trackEl, this.#car);

    this.#panel = createAnswerPanel({ mode: this.#level.mode, onAnswer: (value) => this.#onAnswer(value) });
    this.#panel.setQuestion(this.#race.question, this.#race.options);
    this.#panel.setDisabled(true); // until "Go!"

    this.#resumeButton = createButton({ label: 'Resume', icon: '▶', variant: 'primary', big: true, onClick: () => this.#setPaused(false) });
    this.#pauseEl = el('div', { class: 'race__pause', attrs: { role: 'dialog', 'aria-label': 'Race paused' } },
      el('h2', { text: 'Paused' }), el('p', { text: 'The clock has stopped.' }), this.#resumeButton);
    this.#pauseEl.hidden = true;

    this.#announcer = el('div', { class: 'sr-only', attrs: { 'aria-live': 'polite' } });
    this.ui.append(this.#hud.el, el('div', { class: 'race__stage' }, this.#trackEl, this.#panel.el, this.#pauseEl), this.#announcer);
  }

  #syncHud() {
    this.#hud.setStat('done', `${this.#race.correct}/${RACE_LENGTH}`);
    this.#hud.setStat('time', formatTime(this.#clock.elapsedMs));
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
    if (this.#clock.paused || !this.#clock.racing || this.#lock > 0) return;
    // Keys 1 to 4 choose an answer button. (In typing mode the digits go into the box instead.)
    if (this.#level.mode === 'choice' && /^[1-4]$/.test(event.key) && !event.repeat) this.#panel.choose(Number(event.key) - 1);
  }

  async #openSettings() {
    this.#setPaused(true);
    await this.services.openSettings();
    // Stay paused: the Resume button is the clear way back, so the clock never runs under the dialog.
  }

  #setPaused(paused) {
    if (!this.#clock.setPaused(paused)) return;
    this.#pauseEl.hidden = !paused;
    this.#panel.setDisabled(paused || !this.#clock.racing || this.#lock > 0);
    if (paused) this.#resumeButton.focus();
    else this.#panel.focus();
    this.#announce(paused ? 'Paused' : 'Back in the race');
  }

  /** @param {number|string} value */
  #onAnswer(value) {
    if (!this.#clock.racing || this.#clock.paused || this.#lock > 0) return;
    const { audio } = this.services;
    const result = this.#race.answer(value, this.#clock.elapsedMs);
    const handlers = {
      invalid: () => this.#showFeedback('Type a number.', 'info'),
      correct: () => {
        audio.play('vroom');
        this.#player.kick();
        this.#syncHud();
        this.#showFeedback('Vroom!', 'good');
        if (result.finished) this.#beginFinish();
        else this.#panel.setQuestion(this.#race.question, this.#race.options);
      },
      wrong: () => {
        audio.play('squeak');
        this.#player.shake();
        this.#lock = WOBBLE_MS / 1000;
        this.#panel.setDisabled(true);
        this.#panel.showReveal(result.equation);
        this.#showFeedback('Not quite. Here is the fact:', 'bad');
        this.#announce(`Not quite. ${result.equation}`);
      },
    };
    const handle = handlers[result.kind];
    if (!handle) throw new GameError('BAD_ANSWER_OUTCOME', `Unknown answer outcome "${result.kind}"`, { kind: result.kind });
    handle();
  }

  #showFeedback(text, tone) {
    this.#panel.setFeedback(text, tone);
    this.#feedbackTtl = FEEDBACK_SECONDS;
  }

  #beginFinish() {
    this.#clock.finish();
    this.#panel.setDisabled(true);
    this.services.audio.play('cheer');
    this.#bannerEl.textContent = 'Finish!';
    this.#bannerEl.hidden = false;
    this.#announce('You crossed the finish line!');
  }

  // ------------------------------------------------------------------ loop

  update(dt) {
    if (this.#clock.paused) return;
    this.#time += dt;
    this.#sinceMeasure += dt;
    if (this.#sinceMeasure > 0.5) this.#measure(); // fonts and wrapping can change the panel height

    if (this.#feedbackTtl > 0) {
      this.#feedbackTtl -= dt;
      if (this.#feedbackTtl <= 0 && this.#lock <= 0) this.#panel.setFeedback('', 'info');
    }

    const change = this.#clock.tick(dt);
    if (change === 'over') {
      this.routes.results({ ...this.#setup, summary: this.#race.summary(), ghost: this.#ghost });
      return;
    }
    if (change === 'go') {
      this.#panel.setDisabled(false);
      this.#panel.focus();
      this.#announce('Go!');
    }
    this.#bannerEl.hidden = this.#clock.racing;
    if (this.#clock.countingDown) this.#bannerEl.textContent = this.#clock.banner;
    if (this.#clock.racing && change !== 'go') this.#tickRacing(dt);

    this.#animateCars(dt);
  }

  /** What only happens while the child is answering: the lock after a wrong answer running out, and the time on screen. */
  #tickRacing(dt) {
    if (this.#lock > 0) {
      this.#lock -= dt;
      if (this.#lock <= 0) {
        this.#panel.setQuestion(this.#race.question, this.#race.options);
        this.#panel.setDisabled(false);
        this.#panel.setFeedback('', 'info');
        this.#panel.focus();
      }
    }
    this.#hudClock += dt;
    if (this.#hudClock >= 0.1) {
      this.#hudClock = 0;
      this.#hud.setStat('time', formatTime(this.#clock.elapsedMs));
    }
  }

  /** Cars glide to where they should be, and only ever forwards: the target never decreases, so neither does a car. */
  #animateCars(dt) {
    const moved = this.#player.move(dt, this.#race.progress);
    this.#ghostCar.move(dt, this.#clock.countingDown ? 0 : ghostProgressAt(this.#ghost.run, this.#clock.elapsedMs));
    // The scenery scrolls and the wheels turn faster the faster the player's car is moving.
    this.#scenery.advance(dt, moved);
  }

  #measure() {
    this.#sinceMeasure = 0;
    if (!this.#trackEl) return;
    const origin = this.ui.getBoundingClientRect();
    const box = this.#trackEl.getBoundingClientRect();
    this.#trackRect = { x: box.left - origin.left, y: box.top - origin.top, w: box.width, h: box.height };
  }

  render(ctx) {
    if (!ctx || !this.#width) return;
    this.paintTrack(ctx, this.#trackRect, {
      car: this.#car.hex, player: this.#player.shown, ghost: this.#ghostCar.shown, scroll: this.#scenery.scroll, time: this.#time,
      wobble: this.#player.wobble, boost: this.#player.boost, wheel: this.#scenery.wheel, reduced: this.#reduced, count: RACE_LENGTH,
    });
  }
}
