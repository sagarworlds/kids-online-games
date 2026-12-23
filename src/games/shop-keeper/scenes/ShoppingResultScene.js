import { ShopKeeperScene } from './ShopKeeperScene.js';
import { el } from '../../../engine/utils/dom.js';
import { praiseFor } from '../../../engine/utils/stars.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { launchConfetti } from '../../../engine/ui/Confetti.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { formatMoney } from '../logic/currency.js';
import { roundStars } from '../logic/scoring.js';
import { generateTrips, shoppingStarsKey } from '../logic/shopping.js';
import { TRIPS_PER_ROUND } from '../logic/shoppingLevels.js';
import { createStatusCell } from '../ui/StatusCell.js';

/** Results of a shopping round: stars, the money left over, and every trip with what it cost and a tick or a cross. */
export class ShoppingResultScene extends ShopKeeperScene {
  /** @param {import('./ShopKeeperScene.js').ShoppingRound} round */
  enter(round) {
    const { services, data } = this;
    const money = (n) => formatMoney(n, data.currency);
    const right = round.results.filter((r) => r.status === 'first').length;
    const saved = round.results.reduce((total, r) => total + r.left, 0);
    const score = round.results.reduce((total, r) => total + r.score, 0);
    const stars = roundStars(round.results.map((r) => r.status), 0);
    const { improvedStars, improvedScore } = services.rewards.recordRound(services.game.slug, shoppingStarsKey(round.levelId), { stars, score });
    const name = services.profile.getProfile().name;
    const praise = praiseFor(stars, services.rng);

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    const rows = round.results.map((r) => el('tr', { class: r.status === 'failed' ? 'is-bad' : 'is-ok' },
      el('th', { text: `Trip ${r.trip}`, attrs: { scope: 'row' } }),
      el('td', { text: `spent ${money(r.spent)} of ${money(r.budget)}` }),
      el('td', { text: `${money(r.left)} left` }),
      createStatusCell(r.status)));

    this.ui.append(hud.el, el('div', { class: 'result' },
      el('h1', { text: stars >= 2 ? `Great job, ${name}!` : `Nice try, ${name}!` }),
      el('p', { class: 'result__mode', text: 'You went shopping and counted what was left.' }),
      el('div', { class: 'result__stars', attrs: { role: 'img', 'aria-label': `${stars} out of 3 stars` }, html: ICONS.star.repeat(stars) + ICONS.starEmpty.repeat(3 - stars) }),
      el('p', { class: 'result__praise', text: improvedStars || improvedScore ? `${praise} New best!` : praise }),
      el('ul', { class: 'result__counts' },
        el('li', { text: `Right first time: ${right} of ${round.results.length}` }),
        el('li', { text: `Money left over: ${money(saved)}` }),
        el('li', { text: `Score: ${score}` })),
      el('table', { class: 'results' }, el('tbody', {}, ...rows)),
      el('div', { class: 'result__actions' },
        createButton({ label: 'Play again', icon: '↻', variant: 'primary', big: true, onClick: () => this.routes.shop({
          levelId: round.levelId, trips: generateTrips(round.levelId, TRIPS_PER_ROUND, services.rng, data), index: 0, results: [] }) }),
        createButton({ label: 'Change level', onClick: () => this.routes.menu({ role: 'shopper' }) }),
        createButton({ label: 'Home', icon: '🏠', href: services.game.homeHref }))));
    if (stars === 3) launchConfetti({ rng: services.rng });
    services.audio.play(stars === 3 ? 'cheer' : 'chime');
  }
}
