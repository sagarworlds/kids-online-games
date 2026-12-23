import { RobotScene } from './RobotScene.js';
import { el } from '../../../engine/utils/dom.js';
import { praiseFor } from '../../../engine/utils/stars.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { launchConfetti } from '../../../engine/ui/Confetti.js';
import { findLevel, levelKey } from '../logic/levels.js';
import { starsFor } from '../logic/scoring.js';
import { nextLevelId, worldsForLock } from '../logic/progress.js';
import { createChecklist, createStarRow } from '../ui/ResultParts.js';

/**
 * "Level complete": stars, which star each goal earned, and blocks used vs
 * your best. Saves the result once, on entry.
 */
export class CompleteScene extends RobotScene {
  /** @param {{ levelId: number, result: { blocks: number, collected: number, totalGems: number } }} params */
  enter({ levelId, result }) {
    const { services, data } = this;
    const level = findLevel(data.levels, levelId);
    const slug = services.game.slug;
    const key = levelKey(level.id);

    const run = { reachedGoal: true, blocks: result.blocks, par: level.par, collected: result.collected, totalGems: result.totalGems };
    const stars = starsFor(run);

    const { improvedStars } = services.rewards.recordRound(slug, key, { stars });
    let bestBlocks = result.blocks;
    services.rewards.update(slug, (save) => {
      const best = save.extra.bestBlocks && typeof save.extra.bestBlocks === 'object' ? save.extra.bestBlocks : {};
      bestBlocks = Math.min(result.blocks, best[key] ?? Infinity);
      best[key] = bestBlocks;
      save.extra.bestBlocks = best;
    });

    const name = services.profile.getProfile().name;
    const allowedWorlds = worldsForLock(services.settings.difficultyLock);
    const nextId = nextLevelId(data.levels, level.id, allowedWorlds);
    const nextLevel = nextId === null ? null : findLevel(data.levels, nextId);
    const finishedWorld = nextLevel && nextLevel.world !== level.world ? data.worlds.find((w) => w.id === level.world) : null;

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });

    const main = el('div', { class: 'result' },
      el('h1', { text: stars >= 2 ? `Great job, ${name}!` : `Nice work, ${name}!` }),
      el('p', { class: 'result__level', text: `Level ${level.id}: ${level.title}` }),
      createStarRow(stars),
      el('p', { class: 'result__praise', text: improvedStars ? `${praiseFor(stars, services.rng)} New best!` : praiseFor(stars, services.rng) }),
      createChecklist(run),
      el('p', { class: 'result__blocks', text: `You used ${result.blocks} blocks. Your best is ${bestBlocks}.` }),
      finishedWorld ? el('p', { class: 'result__world', text: `You finished the ${finishedWorld.name}! A new world is open.` }) : null,
      nextId === null && allowedWorlds === null ? el('p', { class: 'result__world', text: 'You finished every level. Amazing!' }) : null,
      el('div', { class: 'result__actions' },
        nextId !== null ? createButton({ label: 'Next level', icon: '▶', variant: 'primary', big: true, onClick: () => this.routes.puzzle({ levelId: nextId }) }) : null,
        createButton({ label: 'Play again', icon: '↻', onClick: () => this.routes.puzzle({ levelId: level.id }) }),
        createButton({ label: 'Level map', onClick: () => this.routes.map() }),
        createButton({ label: 'Home', icon: '🏠', href: services.game.homeHref })));

    this.ui.append(hud.el, main);
    if (stars === 3) launchConfetti({ rng: services.rng });
    services.audio.play(stars === 3 ? 'cheer' : 'chime');
    main.querySelector('.btn--primary')?.focus();
  }
}
