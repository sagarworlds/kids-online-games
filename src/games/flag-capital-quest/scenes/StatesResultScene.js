import { QuestScene } from './QuestScene.js';
import { el } from '../../../engine/utils/dom.js';
import { praiseFor } from '../../../engine/utils/stars.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { launchConfetti } from '../../../engine/ui/Confetti.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { indiaStarsKey } from '../logic/india.js';
import { newlyExplored } from '../logic/progress.js';
import { tripStars, tripScore } from '../logic/scoring.js';

/** Results of a round of the India pack: stars, and the states learnt in it. */
export class StatesResultScene extends QuestScene {
  /** @param {import('./StatesQuizScene.js').StatesRound} round */
  enter(round) {
    const { services, data } = this;
    const correct = round.results.filter((r) => r.correct).length;
    const stars = tripStars(correct);
    const { improvedStars, improvedScore } = services.rewards.recordRound(services.game.slug, indiaStarsKey(round.levelId), { stars, score: tripScore(correct) });
    const learnt = newlyExplored(round.startProgress, data.statesProgress.load())
      .map((code) => data.states.find((s) => s.code === code))
      .filter(Boolean);
    const name = services.profile.getProfile().name;
    const praise = praiseFor(stars, services.rng);

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.ui.append(hud.el, el('div', { class: 'result' },
      el('h1', { text: stars >= 2 ? `Great job, ${name}!` : `Nice try, ${name}!` }),
      el('div', { class: 'result__stars', attrs: { role: 'img', 'aria-label': `${stars} out of 3 stars` }, html: ICONS.star.repeat(stars) + ICONS.starEmpty.repeat(3 - stars) }),
      el('p', { class: 'result__praise', text: improvedStars || improvedScore ? `${praise} New best!` : praise }),
      el('p', { class: 'result__correct', text: `${correct} of ${round.results.length} answers right.` }),
      learnt.length
        ? el('section', { class: 'states', attrs: { 'aria-label': 'States learnt in this round' } },
          el('h2', { text: `New states learnt (${learnt.length})` }),
          el('ul', { class: 'states__list' }, ...learnt.map((s) => el('li', { text: `${s.name}: ${s.capital.join(' or ')}` }))))
        : el('p', { class: 'result__nostamps', text: 'No new states this time. A state is learnt after two right answers about it.' }),
      el('div', { class: 'result__actions' },
        createButton({ label: 'Play again', icon: '↻', variant: 'primary', big: true, onClick: () => this.routes.indiaPlay({ levelId: round.levelId }) }),
        createButton({ label: 'India menu', icon: '📍', onClick: () => this.routes.india() }),
        createButton({ label: 'World map', icon: '🌍', onClick: () => this.routes.hub() }))));
    if (stars === 3) launchConfetti({ rng: services.rng });
    services.audio.play(stars === 3 ? 'cheer' : 'chime');
  }
}
