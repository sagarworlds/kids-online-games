import { PlantScene } from './PlantScene.js';
import { el } from '../../../engine/utils/dom.js';
import { praiseFor } from '../../../engine/utils/stars.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { launchConfetti } from '../../../engine/ui/Confetti.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { LEVELS, roundKey } from '../logic/levels.js';
import { starsForHealth, roundScore } from '../logic/simulation.js';
import { createPlantArt, moodFor } from '../ui/PlantArt.js';
import { createJournalList } from '../ui/Journal.js';

/** Results: stars, the grown plant, and the plant journal: one entry for each day, with a drawing and the reason. */
export class ResultScene extends PlantScene {
  /** @param {import('./PlantScene.js').RoundResult} result */
  enter({ plant, levelId, state }) {
    const { services } = this;
    const stars = starsForHealth(state.health);
    const { improvedStars, improvedScore } = services.rewards.recordRound(services.game.slug, roundKey(plant.id, levelId), { stars, score: roundScore(state) });
    const name = services.profile.getProfile().name;
    const praise = praiseFor(stars, services.rng);

    const art = createPlantArt(plant, { size: 180, label: `Your ${plant.name.toLowerCase()} at the end: ${plant.stages[state.stage].toLowerCase()}` });
    const last = state.history.at(-1);
    art.update({ stage: state.stage, mood: moodFor({ health: state.health }) });

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.ui.append(hud.el, el('div', { class: 'result' },
      el('h1', { text: stars === 1 ? `Let's try again, ${name}!` : `Lovely gardening, ${name}!` }),
      el('p', { class: 'result__mode', text: `${plant.name} · ${LEVELS[levelId].label}` }),
      art.el,
      el('p', { class: 'result__plant', text: `Your ${plant.name.toLowerCase()} ended as: ${plant.stages[state.stage]}, with ${state.health} health.` }),
      el('div', { class: 'result__stars', attrs: { role: 'img', 'aria-label': `${stars} out of 3 stars` }, html: ICONS.star.repeat(stars) + ICONS.starEmpty.repeat(3 - stars) }),
      el('p', { class: 'result__praise', text: improvedStars || improvedScore ? `${praise} New best!` : praise }),
      stars === 1 ? el('p', { class: 'result__tip', text: `Read the journal to see what ${last ? 'it needed' : 'your plant needs'}, then try again with a new week.` }) : null,
      el('div', { class: 'result__actions' },
        createButton({ label: 'Grow again', icon: '🌱', variant: 'primary', big: true, onClick: () => this.routes.play({ plantId: plant.id, levelId }) }),
        createButton({ label: 'Menu', onClick: () => this.routes.menu() }),
        createButton({ label: 'Home', icon: '🏠', href: services.game.homeHref })),
      el('section', { class: 'journal', attrs: { 'aria-label': 'Plant journal' } },
        el('h2', { text: 'Plant journal' }),
        createJournalList(plant, state.history))));
    if (stars === 3) launchConfetti({ rng: services.rng });
    services.audio.play(stars === 3 ? 'cheer' : 'chime');
  }
}
