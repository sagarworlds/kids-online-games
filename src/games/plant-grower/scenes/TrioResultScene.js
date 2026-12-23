import { PlantScene } from './PlantScene.js';
import { el } from '../../../engine/utils/dom.js';
import { praiseFor } from '../../../engine/utils/stars.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { launchConfetti } from '../../../engine/ui/Confetti.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { LEVELS } from '../logic/levels.js';
import { starsForHealth } from '../logic/simulation.js';
import { trioKey, trioScore, trioStars } from '../logic/trio.js';
import { createPlantArt, moodFor } from '../ui/PlantArt.js';
import { createJournalList } from '../ui/Journal.js';

const starRow = (stars) => ICONS.star.repeat(stars) + ICONS.starEmpty.repeat(3 - stars);

/** The garden of three after day 7: the garden's stars, each plant as it ended with its own stars, and a journal for each. */
export class TrioResultScene extends PlantScene {
  /** @param {{ levelId: 'medium'|'hard', pots: import('../logic/trio.js').Pot[] }} result */
  enter({ levelId, pots }) {
    const { services } = this;
    const stars = trioStars(pots);
    const { improvedStars, improvedScore } = services.rewards.recordRound(services.game.slug, trioKey(levelId), { stars, score: trioScore(pots) });
    const name = services.profile.getProfile().name;
    const praise = praiseFor(stars, services.rng);

    const plants = pots.map(({ plant, state }) => {
      const art = createPlantArt(plant, { size: 96, label: `Your ${plant.name.toLowerCase()} at the end: ${plant.stages[state.stage].toLowerCase()}` });
      art.update({ stage: state.stage, mood: moodFor({ health: state.health }) });
      const own = starsForHealth(state.health);
      return el('li', { class: 'trio__final' },
        art.el,
        el('span', { class: 'pot__name', text: plant.name }),
        el('span', { class: 'pot__stage', text: `${plant.stages[state.stage]}, health ${state.health}` }),
        el('span', { class: 'menu__stars', attrs: { role: 'img', 'aria-label': `${own} out of 3 stars` }, html: starRow(own) }));
    });

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.ui.append(hud.el, el('div', { class: 'result' },
      el('h1', { text: stars === 1 ? `Let's try again, ${name}!` : `What a garden, ${name}!` }),
      el('p', { class: 'result__mode', text: `Three plants · ${LEVELS[levelId].label}` }),
      el('div', { class: 'result__stars', attrs: { role: 'img', 'aria-label': `${stars} out of 3 stars` }, html: starRow(stars) }),
      el('p', { class: 'result__praise', text: improvedStars || improvedScore ? `${praise} New best!` : praise }),
      el('p', { class: 'result__tip', text: "The garden's stars are its weakest plant's: three stars need all three healthy." }),
      el('ul', { class: 'trio__finals' }, ...plants),
      el('div', { class: 'result__actions' },
        createButton({ label: 'Grow again', icon: '🌱', variant: 'primary', big: true, onClick: () => this.routes.trio({ levelId }) }),
        createButton({ label: 'Menu', onClick: () => this.routes.menu() }),
        createButton({ label: 'Home', icon: '🏠', href: services.game.homeHref })),
      el('section', { class: 'journal', attrs: { 'aria-label': 'Plant journals' } },
        el('h2', { text: 'Plant journals' }),
        ...pots.map(({ plant, state }) => el('details', { class: 'trio__journal', attrs: { 'data-plant': plant.id } },
          el('summary', { text: `${plant.name}'s journal` }),
          createJournalList(plant, state.history))))));
    if (stars === 3) launchConfetti({ rng: services.rng });
    services.audio.play(stars === 3 ? 'cheer' : 'chime');
  }
}
