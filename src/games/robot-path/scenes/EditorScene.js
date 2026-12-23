import { RobotScene } from './RobotScene.js';
import { el } from '../../../engine/utils/dom.js';
import { GameError, logError } from '../../../engine/utils/errors.js';
import { createFileChooser, saveTextFile } from '../../../engine/utils/files.js';
import { createButton, setDisabled } from '../../../engine/ui/Button.js';
import { createHud } from '../../../engine/ui/Hud.js';
import { confirmDialog } from '../../../engine/ui/Modal.js';
import { MAX_GEMS, SIZES, createDraft, facing, isRobot, place, resize } from '../logic/draft.js';
import { MAX_BLOCK_LIMIT } from '../logic/levels.js';
import { MAX_FILE_BYTES, levelFromDraft, readDraft, readFile, writeFile } from '../logic/madeLevel.js';
import { worldsForLock } from '../logic/progress.js';
import { createLevelGrid } from '../ui/LevelGrid.js';

const TOOLS = [
  { id: 'wall', label: 'Rock', icon: '🪨' },
  { id: 'gem', label: 'Gem', icon: '💎' },
  { id: 'robot', label: 'Robot', icon: '🤖' },
  { id: 'goal', label: 'Battery', icon: '🔋' },
  { id: 'erase', label: 'Eraser', icon: '🧽' },
];
const REFUSALS = {
  NEEDED: 'The robot and the battery have to stay. Choose them to move them.',
  OCCUPIED: 'The robot or the battery is on that square. Move it first.',
  TOO_MANY_GEMS: `That is ${MAX_GEMS} gems, the most. Take one off to put another.`,
};
const PROBLEMS = {
  NO_WAY: 'The robot cannot get to the battery. Take a rock away.',
  GEM_OUT_OF_REACH: 'The robot cannot get to every gem. Move a rock or a gem.',
  TOO_LONG: `That way is too long: more than ${MAX_BLOCK_LIMIT} blocks. Bring the battery closer.`,
};
/** The name a saved level is given. */
const LEVEL_FILE = 'robot-path-level.json';

/**
 * Make a level: choose a thing and put it on the board's squares. The level is checked as it changes, so it can only be
 * tried or given to a friend once it can be solved. It is remembered on this device, and can be saved to a JSON file and
 * opened again, here or on another device.
 */
export class EditorScene extends RobotScene {
  #draft = null;
  #tool = 'wall';
  #grid = null;
  #statusEl = null;
  #chips = { tool: new Map(), world: new Map(), size: new Map() };
  #buttons = {};
  /** False once the screen is left, so a file that is still being read cannot change a screen that is gone. */
  #alive = true;

  /** @param {{ draft?: import('../logic/draft.js').Draft, solved?: number }} [params] `solved` is how many blocks a test run used. */
  enter({ draft, solved } = {}) {
    const { services, data } = this;
    const worlds = this.#allowedWorlds();
    this.#draft = this.#inAllowedWorld(draft ?? this.#remembered() ?? createDraft({ world: worlds[0].id }));

    this.#grid = createLevelGrid({ draft: this.#draft, onPick: (at) => this.#put(at) });
    this.#statusEl = el('p', { class: 'board__status', attrs: { role: 'status' } });
    const chooser = createFileChooser({ accept: '.json,application/json', onFile: (file) => this.#open(file) });

    const hud = createHud({ homeHref: services.game.homeHref, title: services.game.title, onSettings: () => services.openSettings() });
    this.#buttons.try = createButton({ label: 'Try it', icon: '▶', variant: 'primary', onClick: () => this.#try() });
    this.#buttons.give = createButton({ label: 'Give it to a friend', icon: '🤝', onClick: () => this.routes.handover({ draft: this.#draft }) });

    this.ui.classList.add('maker-scene');
    this.ui.append(hud.el, el('div', { class: 'maker' },
      el('h1', { text: 'Make a level' }),
      el('p', { class: 'maker__intro', text: 'Choose a thing, then tap a square. Tap the robot again to turn it.' }),
      el('div', { class: 'maker__layout' },
        // The things to put come right before the board, so choosing and placing are side by side on a small screen too.
        el('div', { class: 'maker__column' },
          this.#chipGroup('tool', 'What to put on a square', TOOLS.map((t) => [t.id, t.icon, t.label]), (id) => this.#chooseTool(id)),
          this.#grid.el,
          this.#statusEl),
        el('div', { class: 'maker__panel' },
          this.#chipGroup('world', 'Where the level is', worlds.map((w) => [w.id, null, w.name]), (id) => this.#change({ ...this.#draft, world: id })),
          this.#chipGroup('size', 'How big the board is', SIZES.map((n) => [n, null, `${n} × ${n}`]), (n) => this.#change(resize(this.#draft, n))),
          el('div', { class: 'maker__actions' },
            this.#buttons.try,
            this.#buttons.give,
            createButton({ label: 'Save to a file', icon: '💾', onClick: () => this.#save() }),
            createButton({ label: 'Open a file', icon: '📂', onClick: chooser.open }),
            createButton({ label: 'Start again', icon: '↺', onClick: () => this.#startAgain() }),
            createButton({ label: 'Level map', onClick: () => this.routes.map() })),
          chooser.el))));

    this.#syncChips();
    this.#check(solved === undefined ? '' : `You solved it with ${solved} ${solved === 1 ? 'block' : 'blocks'}!`);
    if (solved !== undefined) this.#buttons.give.focus();
  }

  exit() {
    this.#alive = false;
  }

  // ------------------------------------------------------------ the parts

  /** The worlds a grown-up allows: a level takes its blocks and looks from one of them. */
  #allowedWorlds() {
    const allowed = worldsForLock(this.services.settings.difficultyLock);
    return this.data.worlds.filter((world) => allowed === null || allowed.includes(world.id));
  }

  /** A draft made before the grown-ups' lock changed moves to an allowed world, keeping its board. */
  #inAllowedWorld(draft) {
    const worlds = this.#allowedWorlds();
    return worlds.some((w) => w.id === draft.world) ? draft : { ...draft, world: worlds[0].id };
  }

  #chipGroup(kind, label, options, onClick) {
    const chips = options.map(([value, icon, text]) => {
      const chip = el('button', { class: 'chip', attrs: { type: 'button', 'aria-pressed': 'false' }, on: { click: () => { this.services.audio.play('click'); onClick(value); } } },
        icon ? el('span', { class: 'maker__chip-icon', text: icon, attrs: { 'aria-hidden': 'true' } }) : null,
        el('span', { text }));
      this.#chips[kind].set(value, chip);
      return chip;
    });
    return el('div', { class: `chips maker__${kind}s`, attrs: { role: 'group', 'aria-label': label } }, ...chips);
  }

  #syncChips() {
    for (const [kind, value] of [['tool', this.#tool], ['world', this.#draft.world], ['size', this.#draft.size]]) {
      for (const [option, chip] of this.#chips[kind]) chip.setAttribute('aria-pressed', String(option === value));
    }
  }

  // ------------------------------------------------------------ changing the board

  #chooseTool(tool) {
    this.#tool = tool;
    this.#syncChips();
  }

  #put({ x, y }) {
    const before = this.#draft.map[y][x];
    const { draft, problem } = place(this.#draft, { x, y }, this.#tool);
    if (problem) {
      this.services.audio.play('boop');
      this.#say(REFUSALS[problem], 'bad');
      return;
    }
    this.services.audio.play('pop');
    this.#change(draft, describeChange(this.#tool, before, draft.map[y][x]));
  }

  /** Takes a changed board: remembers it, draws it and says whether it can be solved. @param {string} [news] */
  #change(draft, news = '') {
    this.#draft = draft;
    this.#remember();
    this.#grid.update(draft);
    this.#syncChips();
    this.#check(news);
  }

  #check(news) {
    const made = levelFromDraft(this.#draft, this.data.worlds);
    setDisabled(this.#buttons.try, !made.ok);
    setDisabled(this.#buttons.give, !made.ok);
    const verdict = made.ok ? `The shortest way is ${made.level.par} ${made.level.par === 1 ? 'block' : 'blocks'}.` : PROBLEMS[made.problem];
    this.#say([news, verdict].filter(Boolean).join(' '), made.ok ? 'good' : 'bad');
  }

  #say(text, tone) {
    this.#statusEl.className = `board__status board__status--${tone}`;
    this.#statusEl.replaceChildren(
      el('span', { class: 'board__status-icon', text: tone === 'good' ? '✔' : '✖', attrs: { 'aria-hidden': 'true' } }),
      el('span', { text }));
  }

  async #startAgain() {
    const sure = await confirmDialog({ title: 'Start a new level?', message: 'The level on the board will be wiped.', confirmLabel: 'Yes, start again' });
    if (sure && this.#alive) this.#change(createDraft({ world: this.#draft.world, size: this.#draft.size }), 'A new board.');
  }

  // ------------------------------------------------------------ trying it

  #try() {
    const made = levelFromDraft(this.#draft, this.data.worlds);
    if (!made.ok) return;
    const draft = this.#draft;
    this.routes.puzzle({
      made: {
        level: made.level,
        title: 'Your level',
        onSolved: ({ blocks }) => this.routes.make({ draft, solved: blocks }),
        back: { label: 'Back to my level', onClick: () => this.routes.make({ draft }) },
      },
    });
  }

  // ------------------------------------------------------------ keeping it

  /** The level in the save, if there is a good one. A bad one is logged and left alone until the board changes. */
  #remembered() {
    const { services, data } = this;
    const raw = services.rewards.getSave(services.game.slug).extra.madeLevel;
    if (raw === undefined) return null;
    try {
      return readDraft(raw, data.worlds, { shape: 'draft' });
    } catch (error) {
      if (!(error instanceof GameError)) throw error;
      logError(error, 'robot-path:remembered-level');
      return null;
    }
  }

  #remember() {
    this.services.rewards.update(this.services.game.slug, (save) => { save.extra.madeLevel = this.#draft; });
  }

  #save() {
    try {
      saveTextFile(LEVEL_FILE, writeFile(this.#draft));
      this.#say(`Saved ${LEVEL_FILE}. Open it here to play it again, or give it to someone.`, 'good');
    } catch (error) {
      logError(error, 'robot-path:save-level');
      this.#say('The level could not be saved. Please try again.', 'bad');
    }
  }

  async #open(file) {
    let draft;
    try {
      if (file.size > MAX_FILE_BYTES) throw new GameError('BAD_LEVEL_FILE', `not a Robot Path level: the file is ${file.size} bytes`);
      draft = readFile(await file.text(), this.data.worlds);
    } catch (error) {
      logError(error, 'robot-path:open-level');
      if (this.#alive) this.#say(error instanceof GameError ? 'That file is not a Robot Path level. Nothing was changed.' : 'That file could not be read. Nothing was changed.', 'bad');
      return;
    }
    if (!this.#alive) return;
    const allowed = this.#inAllowedWorld(draft);
    this.#change(allowed, allowed === draft ? 'Level opened.' : 'Level opened. A grown-up has set which places can be used, so it is in another one.');
  }
}

/** What a tap on a square did, in words. */
function describeChange(tool, before, after) {
  if (tool === 'robot') return isRobot(before) ? `Robot turned to face ${facing(after)}.` : 'Robot moved.';
  if (tool === 'goal') return 'Battery moved.';
  if (tool === 'erase') return 'Square emptied.';
  const thing = tool === 'wall' ? 'Rock' : 'Gem';
  return after === '.' ? `${thing} taken off.` : `${thing} put down.`;
}
