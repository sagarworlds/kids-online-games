import { QuestScene } from './QuestScene.js';
import { el } from '../../../engine/utils/dom.js';
import { GameError } from '../../../engine/utils/errors.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { buildStatesRound, questionText } from '../logic/india.js';
import { TRIP_LENGTH } from '../logic/levels.js';
import { recordCorrect } from '../logic/progress.js';
import { fitAnswers } from '../ui/fitAnswers.js';

/**
 * @typedef {{
 *   levelId: 'easy'|'medium'|'hard', questions: import('../logic/india.js').StateQuestion[], index: number,
 *   results: { code: string, correct: boolean }[], startProgress: import('../logic/progress.js').Progress
 * }} StatesRound
 */

/** One question of the India pack: a state's capital, or the state a capital is in, answered with four buttons or the keys 1 to 4. */
export class StatesQuizScene extends QuestScene {
  #round = null;
  #question = null;
  #state = null;
  #progress = null;
  #answered = false;
  #optionEls = [];
  #optionsEl = null;
  #hud = null;
  #statusEl = null;
  #afterEl = null;
  #announcer = null;
  #offs = [];

  /** @param {StatesRound|{ levelId: 'easy'|'medium'|'hard' }} params A new round, or a round in progress. */
  enter(params) {
    const { services, data } = this;
    this.#progress = data.statesProgress.load();
    this.#round = params.questions ? params : this.#start(params.levelId);
    const { index, questions } = this.#round;
    this.#question = questions[index];
    if (!this.#question) throw new GameError('NO_QUESTION', `The round has no question number ${index}`, { index });
    this.#state = data.states.find((s) => s.code === this.#question.code);
    this.#build();
    this.#offs.push(services.input.on('key', (event) => this.#onKey(event)));
  }

  exit() {
    for (const off of this.#offs) off();
    this.#offs = [];
  }

  /** The buttons' width follows the screen, so how much of each name fits is worked out again. (Also called right after `enter`.) */
  resize() {
    if (this.#optionsEl) fitAnswers(this.#optionsEl);
  }

  #start(levelId) {
    const questions = buildStatesRound({ states: this.data.states, levelId, progress: this.#progress, rng: this.services.rng });
    return { levelId, questions, index: 0, results: [], startProgress: this.#progress };
  }

  #build() {
    const { services } = this;
    this.#hud = createHud({
      homeHref: services.game.homeHref, title: services.game.title,
      stats: [{ id: 'question', label: 'Question' }, { id: 'correct', label: 'Right' }],
      onSettings: () => services.openSettings(),
    });
    this.#hud.setStat('question', `${this.#round.index + 1}/${TRIP_LENGTH}`);
    this.#hud.setStat('correct', this.#round.results.filter((r) => r.correct).length);

    this.#optionEls = this.#question.options.map((option, i) => el('button', {
      class: 'option', attrs: { type: 'button', 'aria-label': `${option.label}. Key ${i + 1}` },
      on: { click: () => this.#pick(option.code) },
    }, el('span', { class: 'option__key', data: { key: String(i + 1) }, attrs: { 'aria-hidden': 'true' } }), el('span', { class: 'option__label', text: option.label })));
    this.#statusEl = el('p', { class: 'trip__status', attrs: { role: 'status' } });
    this.#afterEl = el('div', { class: 'trip__after' });
    this.#announcer = el('div', { class: 'sr-only', attrs: { 'aria-live': 'polite' } });
    this.#optionsEl = el('div', { class: 'trip__options', attrs: { role: 'group', 'aria-label': 'Answers. Keys 1 to 4' } }, ...this.#optionEls);

    this.ui.append(this.#hud.el, el('div', { class: 'trip trip--states' },
      el('section', { class: 'trip__ask' }, el('h2', { class: 'trip__prompt', text: questionText(this.#question, this.#state) })),
      el('section', { class: 'trip__answer' },
        this.#optionsEl,
        this.#statusEl, this.#afterEl),
      this.#announcer));
  }

  #onKey(event) {
    if (this.#answered || event.repeat || !/^[1-4]$/.test(event.key)) return;
    const option = this.#question.options[Number(event.key) - 1];
    if (option) this.#pick(option.code);
  }

  #pick(code) {
    if (this.#answered) return;
    this.#answered = true;
    const correct = code === this.#question.code;
    for (const [i, option] of this.#question.options.entries()) {
      const button = this.#optionEls[i];
      button.disabled = true;
      if (option.code === this.#question.code) button.classList.add('is-right');
      else if (option.code === code) button.classList.add('is-wrong');
    }
    if (correct) this.#onCorrect();
    else this.#onWrong();
    this.#offerNext(correct);
  }

  /** "The capital of Karnataka is Bengaluru." The pairing is said whatever kind of question was asked. */
  #pairing() {
    return `The capital of ${this.#state.name} is ${this.#state.capital.join(' or ')}.`;
  }

  #onCorrect() {
    const { services, data } = this;
    const state = this.#state;
    this.#progress = recordCorrect(this.#progress, state.code);
    data.statesProgress.save(this.#progress);
    services.audio.play('thunk');
    this.#hud.setStat('correct', this.#round.results.filter((r) => r.correct).length + 1);
    const learnt = this.#progress[state.code].explored;
    this.#statusEl.replaceChildren(
      el('p', { class: 'trip__right', html: `${ICONS.check} Correct!` }),
      el('p', { class: 'trip__explored', text: learnt ? `You have learnt ${state.name}!` : `Answer once more about ${state.name} to learn it.` }));
    this.#afterEl.append(el('article', { class: 'stamp-card', attrs: { 'aria-label': `${state.name} card` } },
      el('div', { class: 'stamp-card__text' },
        el('h3', { class: 'stamp-card__name', text: state.name }),
        el('p', { class: 'stamp-card__capital', text: `Capital: ${state.capital.join(' or ')}` }),
        el('p', { class: 'stamp-card__fact', text: state.fact }))));
    this.#announcer.textContent = `Correct! ${this.#pairing()} ${state.fact}`;
  }

  #onWrong() {
    this.services.audio.play('boop');
    this.#statusEl.replaceChildren(el('p', { class: 'trip__wrong', html: `${ICONS.cross} ${this.#pairing()}` }));
    this.#announcer.textContent = `Not quite. ${this.#pairing()}`;
  }

  #offerNext(correct) {
    const { index, questions, results } = this.#round;
    const last = index + 1 >= questions.length;
    const next = createButton({
      label: last ? 'See my results' : 'Next question', icon: '▶', variant: 'primary', big: true,
      onClick: () => {
        const round = { ...this.#round, index: index + 1, results: [...results, { code: this.#question.code, correct }] };
        if (last) this.routes.indiaResults(round);
        else this.routes.indiaNext(round);
      },
    });
    this.#afterEl.prepend(next);
    next.focus();
  }
}
