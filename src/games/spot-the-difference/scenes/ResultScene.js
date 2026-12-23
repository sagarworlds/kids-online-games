import { SpotBase, MIX } from './SpotBase.js';
import { el } from '../../../engine/utils/dom.js';
import { praiseFor } from '../../../engine/utils/stars.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { launchConfetti } from '../../../engine/ui/Confetti.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { LEVELS, roundKey } from '../logic/levels.js';
import { roundStars } from '../logic/round.js';
import { withDailyStars } from '../logic/daily.js';
import { formatClock } from '../logic/labels.js';
import { createKindsList } from '../ui/KindsList.js';

/** Results: stars for the round, the time, and which kinds of difference you found. */
export class ResultScene extends SpotBase {
  /** @param {import('./SpotBase.js').RoundResult} result */
  enter({ themeId, levelId, results, daily }) {
    const { services } = this;
    const stars = roundStars(results);
    const score = results.reduce((sum, r) => sum + r.score, 0);
    const { improvedStars, improvedScore } = services.rewards.recordRound(services.game.slug, roundKey(themeId, levelId), { stars, score });
    // Today's puzzle also keeps its stars for the day, so the menu can say it is done.
    if (daily) services.rewards.update(services.game.slug, (save) => { save.extra = withDailyStars(save.extra, daily, levelId, stars); });
    const name = services.profile.getProfile().name;
    const praise = praiseFor(stars, services.rng);
    const totalTime = results.reduce((sum, r) => sum + r.elapsed, 0);
    const totalMisses = results.reduce((sum, r) => sum + r.misses, 0);

    const rows = results.map((r, i) => el('li', { class: 'pic' },
      el('span', { class: 'pic__name', text: `Picture ${i + 1}` }),
      el('span', { class: 'pic__time', text: formatClock(r.elapsed) }),
      el('span', { class: 'pic__misses', text: r.misses === 0 ? 'No misses' : `${r.misses} ${r.misses === 1 ? 'miss' : 'misses'}` }),
      el('span', { class: 'pic__stars', html: ICONS.star.repeat(r.stars) + ICONS.starEmpty.repeat(3 - r.stars), attrs: { role: 'img', 'aria-label': `${r.stars} out of 3 stars` } })));

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.ui.append(hud.el, el('div', { class: 'result' },
      el('h1', { text: stars === 1 ? `Good looking, ${name}!` : `Sharp eyes, ${name}!` }),
      el('p', { class: 'result__mode', text: `${daily ? "Today's puzzle" : this.themeName(themeId)} · ${LEVELS[levelId].label}` }),
      el('div', { class: 'result__stars', attrs: { role: 'img', 'aria-label': `${stars} out of 3 stars` }, html: ICONS.star.repeat(stars) + ICONS.starEmpty.repeat(3 - stars) }),
      el('p', { class: 'result__praise', text: improvedStars || improvedScore ? `${praise} New best!` : praise }),
      el('p', { class: 'result__summary', text: `Total time ${formatClock(totalTime)} · ${totalMisses} ${totalMisses === 1 ? 'miss' : 'misses'} · ${score} points` }),
      daily ? el('p', { class: 'result__tip', text: 'Come back tomorrow for a new puzzle. Everyone who plays today gets these same pictures.' }) : null,
      stars === 1 ? el('p', { class: 'result__tip', text: 'Tip: look at one thing at a time, and compare it with the same place in the other picture. Tapping where nothing is makes you wait a moment.' }) : null,
      el('div', { class: 'result__actions' },
        createButton({
          label: daily ? "Try today's puzzle again" : 'Play again', icon: '🔍', variant: 'primary', big: true,
          onClick: () => this.routes.play({ themeId, levelId, ...(daily ? { daily } : {}) }),
        }),
        daily ? createButton({ label: 'Play a new round', onClick: () => this.routes.play({ themeId: MIX, levelId }) }) : null,
        createButton({ label: 'Menu', onClick: () => this.routes.menu() }),
        createButton({ label: 'Home', icon: '🏠', href: services.game.homeHref })),
      createKindsList(results.flatMap((r) => r.types)),
      el('section', { class: 'pics', attrs: { 'aria-label': 'Your pictures' } },
        el('h2', { text: 'Your pictures' }),
        el('ol', { class: 'pics__list' }, ...rows))));
    if (stars === 3) launchConfetti({ rng: services.rng });
    services.audio.play(stars === 3 ? 'cheer' : 'chime');
  }
}
