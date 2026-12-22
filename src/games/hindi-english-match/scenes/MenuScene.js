import { HindiScene } from './HindiScene.js';
import { el, spaced } from '../../../engine/utils/dom.js';
import { createButton } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { createLevelPicker } from '../../../engine/ui/LevelPicker.js';
import { startingLevel } from '../../../engine/utils/recommendLevel.js';
import { ICONS } from '../../../engine/ui/icons.js';
import { PARTNER_IDS, canFill, getPartner, isPictures, levelKey, readPartner, withPartner } from '../logic/partners.js';
import { LEVELS, LEVEL_IDS, MIXED, PEEK_SECONDS, hintFor } from '../logic/levels.js';
import { pairsForTopic } from '../logic/pairs.js';

/** Menu: choose what English is matched with (Hindi, Marathi or pictures), a topic, a level, and whether to peek at all the cards first. */
export class MenuScene extends HindiScene {
  enter() {
    const { services, data } = this;
    const slug = services.game.slug;
    const lock = services.settings.difficultyLock;
    let partner = readPartner(services.rewards.getSave(slug).extra);
    let topic = MIXED;

    // The stars a child has are kept per choice (Hindi under the plain level ids), so what the menu points out and shows follows it.
    const starsIn = () => {
      const { bestStars } = services.rewards.getSave(slug);
      return (id) => bestStars[levelKey(partner, id)] ?? 0;
    };
    // Open on the level the child is ready for (a grown-up's lock still decides); the picker points it out. Changing what English is matched
    // with keeps the level the child has chosen and only moves the pointer.
    let levelId = startingLevel({ lock, levels: LEVEL_IDS, starsAt: starsIn() }).level;

    const intro = el('p', { class: 'menu__intro' });
    const pickerHost = el('div', { class: 'menu__levels' });
    const topicHost = el('div', { class: 'menu__topics' });
    const bestHost = el('section', { class: 'menu__best', attrs: { 'aria-label': 'Your best stars' } });

    const renderIntro = () => {
      if (isPictures(partner)) {
        intro.replaceChildren('Flip two cards to find a picture and its English word, like 🍎 and Apple.');
        return;
      }
      const { name, example, id } = getPartner(partner);
      intro.replaceChildren(`Flip two cards to find a ${name} word and its English meaning, like `,
        el('span', { class: 'indic', text: example, attrs: { lang: id } }), ' and Apple.');
    };
    const renderLevels = () => {
      const starsAt = starsIn();
      const start = startingLevel({ lock, levels: LEVEL_IDS, starsAt });
      pickerHost.replaceChildren(createLevelPicker({
        suggested: start.suggested, value: levelId, lock,
        hints: Object.fromEntries(LEVEL_IDS.map((id) => [id, hintFor(id, partner)])),
        onChange: (level) => { levelId = level; renderTopics(); },
      }).el);
      bestHost.replaceChildren(el('h2', { text: 'Your best' }), el('ul', {}, ...LEVEL_IDS.map((id) => {
        const earned = starsAt(id);
        return el('li', { attrs: { 'aria-label': `${LEVELS[id].label}: ${earned} of 3 stars` } },
          el('span', { text: LEVELS[id].label }),
          el('span', { class: 'menu__stars', html: ICONS.star.repeat(earned) + ICONS.starEmpty.repeat(3 - earned) }));
      })));
    };
    // A topic is offered when it has enough different faces for the level. The word lists always have; a few topics have too few pictures.
    const renderTopics = () => {
      const offered = [MIXED, ...data.topics];
      const fills = (name) => name === MIXED || canFill(pairsForTopic(data.pairs, name, MIXED, partner), partner, LEVELS[levelId].pairs);
      if (!fills(topic)) topic = MIXED;
      const someLeftOut = offered.some((name) => !fills(name));
      topicHost.replaceChildren(el('fieldset', { class: 'segmented', attrs: someLeftOut ? { 'aria-describedby': 'topic-note' } : {} }, el('legend', { text: 'Topic' }),
        ...offered.map((name, i) => {
          const id = `topic-${i}`;
          return el('div', { class: 'segmented__item segmented__item--small' },
            el('input', { attrs: { type: 'radio', name: 'topic', id, value: name, checked: name === topic, disabled: !fills(name) }, on: { change: () => { topic = name; } } }),
            el('label', { attrs: { for: id } }, el('span', { text: name })));
        })));
      if (someLeftOut) topicHost.append(el('p', { class: 'menu__note', attrs: { id: 'topic-note' }, text: 'Greyed topics do not have enough pictures for this level.' }));
    };
    const choosePartner = (id) => {
      partner = id;
      services.rewards.update(slug, (save) => { save.extra = withPartner(save.extra, id); });
      renderIntro();
      renderLevels();
      renderTopics();
    };
    renderIntro();
    renderLevels();
    renderTopics();

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });

    const partnerSet = el('fieldset', { class: 'segmented' }, el('legend', { text: 'Match English with' }),
      ...PARTNER_IDS.map((id) => {
        const inputId = `partner-${id}`;
        const { name, choice = name, label } = getPartner(id);
        // A language's name in its own script says which is which to a child who reads it, and carries its language for a screen reader. The
        // two pictures are only decoration beside the word "Pictures".
        const sample = el('small', { text: label, attrs: isPictures(id) ? { 'aria-hidden': 'true' } : { lang: id } });
        return el('div', { class: 'segmented__item segmented__item--small' },
          el('input', { attrs: { type: 'radio', name: 'partner', id: inputId, value: id, checked: id === partner }, on: { change: () => choosePartner(id) } }),
          el('label', { attrs: { for: inputId } }, ...spaced(el('span', { text: choice }), sample)));
      }));

    const peek = el('input', { attrs: { type: 'checkbox', id: 'peek' } });

    this.ui.append(hud.el, el('div', { class: 'menu' },
      el('h1', { class: 'menu__title' }, el('span', { text: 'Hindi–English Match' })),
      intro, partnerSet, pickerHost, topicHost,
      el('label', { class: 'toggle menu__peek', attrs: { for: 'peek' } }, peek, el('span', { text: `Practice: show all cards for ${PEEK_SECONDS} seconds first` })),
      createButton({ label: 'Start', icon: '▶', variant: 'primary', big: true, onClick: () => {
        services.audio.play('click');
        this.routes.play({ levelId, topic, peek: peek.checked, partner });
      } }),
      bestHost));
  }
}
