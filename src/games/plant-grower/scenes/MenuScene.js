import { PlantScene } from './PlantScene.js';
import { el, spaced } from '../../../engine/utils/dom.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { createLevelPicker } from '../../../engine/ui/LevelPicker.js';
import { startingLevel } from '../../../engine/utils/recommendLevel.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { createViewSwitch } from '../../../engine/three/ViewToggle.js';
import { LEVELS, LEVEL_IDS, roundKey, starsAtLevel } from '../logic/levels.js';
import { plantsFor } from '../logic/plants.js';
import { trioKey, trioPlants } from '../logic/trio.js';

/**
 * Seed picker: choose a level, then a seed, or the garden of three plants. Seeds that belong to a harder level (and the garden, below
 * the level with three seeds) are shown, but wait for that level.
 */
export class MenuScene extends PlantScene {
  enter() {
    const { services, data } = this;
    const lock = services.settings.difficultyLock;
    // Open on the level the child is ready for (a grown-up's lock still decides); the picker points it out.
    const start = startingLevel({ lock, levels: LEVEL_IDS, starsAt: (id) => starsAtLevel(services.rewards.getSave(services.game.slug).bestStars, id, data.plants.map((plant) => plant.id)) });
    let levelId = start.level;
    const { bestStars } = services.rewards.getSave(services.game.slug);

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    const seedsEl = el('div', { class: 'seeds' });
    const trioEl = el('div', { class: 'trio-offer' });
    const drawTrio = () => {
      const plants = trioPlants(data.plants, levelId);
      const earned = bestStars[trioKey(levelId)] ?? 0;
      const open = plants.length > 0;
      // The first level with three seeds, named on the card while it is locked.
      const opensAt = LEVEL_IDS.find((id) => trioPlants(data.plants, id).length);
      trioEl.replaceChildren(el('button', {
        class: `trio-offer__button${open ? '' : ' is-locked'}`, attrs: { type: 'button', 'aria-disabled': String(!open) },
        on: { click: () => { if (!open) return; services.audio.play('click'); this.routes.trio({ levelId }); } },
      },
      ...spaced(
        el('span', { class: 'trio-offer__icon', text: '🪴', attrs: { 'aria-hidden': 'true' } }),
        el('span', { class: 'seed__name', text: 'Grow three at once' }),
        el('span', { class: 'seed__fact', text: open ? `${plants.map((plant) => plant.name).join(', ')}: one sky over all three.` : `Opens at ${LEVELS[opensAt].label} level.` }),
        open ? el('span', { class: 'menu__stars', attrs: { role: 'img', 'aria-label': `${earned} of 3 stars` }, html: ICONS.star.repeat(earned) + ICONS.starEmpty.repeat(3 - earned) }) : null)));
    };
    const drawSeeds = () => {
      const open = new Set(plantsFor(data.plants, levelId).map((p) => p.id));
      seedsEl.replaceChildren(...data.plants.map((plant) => {
        const earned = bestStars[roundKey(plant.id, levelId)] ?? 0;
        const unlocked = open.has(plant.id);
        // The name starts with what the button shows (its name, the level that unlocks it, its fact) in the same order, because a name
        // has to contain the words on its button; what the button cannot show (stars, locked) follows.
        const label = unlocked
          ? `${plant.name}. ${plant.fact} ${earned} of 3 stars at ${LEVELS[levelId].label}.`
          : `${plant.name}, ${LEVELS[plant.unlock].label} level. ${plant.fact} Locked.`;
        const card = el('button', {
          class: `seed${unlocked ? '' : ' is-locked'}`, attrs: { type: 'button', 'aria-disabled': String(!unlocked), 'aria-label': label },
          on: { click: () => { if (!unlocked) return; services.audio.play('click'); this.routes.play({ plantId: plant.id, levelId }); } },
        },
        ...spaced(
          el('span', { class: 'seed__icon', text: plant.icon, attrs: { 'aria-hidden': 'true' } }),
          el('span', { class: 'seed__name', text: plant.name }),
          unlocked
            ? el('span', { class: 'menu__stars', html: ICONS.star.repeat(earned) + ICONS.starEmpty.repeat(3 - earned), attrs: { 'aria-hidden': 'true' } })
            : el('span', { class: 'seed__lock', text: `🔒 ${LEVELS[plant.unlock].label} level` }),
          el('span', { class: 'seed__fact', text: plant.fact })));
        return card;
      }));
    };
    const picker = createLevelPicker({
      suggested: start.suggested,
      value: levelId, lock,
      hints: Object.fromEntries(LEVEL_IDS.map((id) => [id, LEVELS[id].blurb])),
      onChange: (level) => { levelId = level; drawSeeds(); drawTrio(); },
    });
    drawSeeds();
    drawTrio();

    // Only offered where the device can do 3D. The choice is remembered for next time (see `createViewChoice`). It is made here, not in
    // the garden, because switching in the middle of a week would start the week again.
    const { view } = this.routes;
    const viewEl = createViewSwitch({ view, onChange: () => this.routes.menu(), notes: { '3d': 'In 3D view the garden is a pot you can turn, with a sun that crosses the sky. Three at once stays flat.', '2d': 'In 2D view the garden is a flat picture.' } });

    this.ui.append(hud.el, el('div', { class: 'menu' },
      el('h1', { class: 'menu__title', text: 'Plant Grower' }),
      el('p', { class: 'menu__intro', text: 'Grow a plant from a seed to a flower in 7 days. Give it the right water, sunlight and fertiliser: too little or too much makes it droop!' }),
      picker.el, viewEl, el('h2', { class: 'menu__heading', text: 'Choose a seed' }), seedsEl, trioEl,
      createButton({ label: 'How plants make food', icon: '🍃', variant: 'good', onClick: () => this.routes.explain() })));
  }
}
