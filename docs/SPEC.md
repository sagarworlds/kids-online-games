# Kids Learning Games — Development Spec (Pure JavaScript)

Oct 30, 2026 · @Sagar

## How to use this doc with Claude Code

This spec covers the 19 browser games listed in `src/hub/gamesRegistry.js` for children aged 8–10. Each one is built in plain HTML, CSS and JavaScript (ES modules), with no frameworks and no build step. All games share one small engine described in the next section, so build that first, then add games one at a time. The original 16 games have full sections below; Table Tower, Matra Mixer and Trace Trail were added later and are documented in their own `README.md` files under `src/games/<slug>/`.

**Suggested build order**

1. Shared engine and the game hub (menu that lists all games)
2. Number Ninja, Robot Path (they exercise the game loop, input and grid logic)
3. Hindi–English Match, Simon Says, Lights Out (state-heavy, little animation)
4. Pizza Fractions, Shop Keeper, Times-Table Racing, Word Builder Bubbles
5. Sentence Train, Pattern Detective, Flag & Capital Quest, Planet Hop
6. Food Chain Builder, Plant Grower, Spot the Difference
7. Table Tower, Matra Mixer, Trace Trail (added after the original 16; documented in their own `README.md` files)

**Prompt template for Claude Code** (one game per session)

```
Read docs/SPEC.md. Follow the "Shared architecture & conventions" section exactly.
Create branch SP/feature/<game-slug> from main.
Implement game <N>: <Game name> under src/games/<game-slug>/.
Meet every acceptance criterion in that game's section, add its unit tests,
register it in the hub, then run the tests and fix failures.
Commit with a clear message and no co-author trailer.
```

Save this doc as Markdown (`docs/SPEC.md`) in the repo so Claude Code can read it directly.

**Every game section follows the same layout:** learning goal, core loop, screens, rules, difficulty levels, data model, modules, feedback, edge cases, acceptance criteria, stretch ideas.

## Shared architecture & conventions

All games run on one tiny engine: a scene manager, a game loop, and injected services for input, audio, storage and rewards. Games depend only on interfaces (JSDoc typedefs), never on concrete services.

**Tech constraints**

- Vanilla JavaScript (ES2022 modules), HTML5, CSS3. No frameworks, no bundler, no external CDNs.
- One exception: the 3D versions use three.js, copied into `src/vendor/three/` and loaded only by 3D scenes (see "3D versions (Three.js)").
- Runs by opening `index.html` through any static server (`npx serve .`). Works offline (the home page after one visit, each game after it has been opened once; see "Offline" in the README), and can be installed as an app (`manifest.webmanifest` plus the icons in `icons/`, linked from every page).
- Target: Chrome, Edge, Safari, Firefox (latest 2 versions); tablets 768px+ and desktops. Portrait and landscape. The 3D versions also target phones from 360px wide.
- Canvas for action games; DOM + CSS for card, drag-and-drop and quiz games.
- Unit tests with Node's built-in runner (`node --test`), so no test dependencies either. Real-browser checks (Playwright) live in their own package, `e2e/`, so the site itself still has none.

**Folder structure**

```
/index.html                 Game hub (menu of all games)
/src/engine/
    Game.js                 Owns the loop; delegates to the active scene
    SceneManager.js         Push / pop / replace scenes
    Scene.js                Base class: enter(), exit(), update(dt), render(ctx)
    GameLoop.js             requestAnimationFrame loop, fixed dt clamp (max 50 ms)
    services/
        InputService.js     Unified pointer + keyboard events
        AudioService.js     Web Audio tones + short SFX, global mute
        StorageService.js   localStorage wrapper with try/catch + in-memory fallback
        RewardService.js    Stars, badges, streaks
        SpeechService.js    Optional speechSynthesis for read-aloud
    ui/
        Button.js, Modal.js, Confetti.js, ProgressBar.js, Hud.js
    utils/
        random.js (seeded RNG, shuffle), geometry.js, timer.js, errors.js, gridNav.js (arrow-key moves in a grid), recommendLevel.js (the level a child is ready for)
/src/games/<game-slug>/
    index.html              Thin page that boots the game
    main.js                 Composition root: wires services into scenes
    scenes/                 MenuScene, PlayScene, ResultScene (+ game-specific)
    logic/                  Pure rules (no DOM): generators, validators, scoring
    data/                   JSON content (words, flags, levels)
    assets/                 SVG / small PNG / audio
    style.css
/tests/<game-slug>/*.test.js  Tests for logic/ only
/docs/SPEC.md               This document
```

**Module responsibilities**

| Module | Single responsibility | Depends on |
| --- | --- | --- |
| `Game` | Run the active scene each frame | `SceneManager`, `GameLoop` |
| `SceneManager` | Hold the scene stack and transitions | `Scene` interface |
| `Scene` (base) | Lifecycle hooks; subclasses add behaviour (Open/Closed) | Services passed in constructor |
| `InputService` | Translate pointer/keyboard into `tap`, `drag`, `key` events | DOM |
| `AudioService` | Play named sounds; respect mute | Web Audio API |
| `StorageService` | Read/write JSON per game key | `localStorage` |
| `RewardService` | Award stars (1–3) and badges | `StorageService` |
| `logic/*` | Pure functions: generate question, check answer, score | Nothing (fully testable) |

**SOLID rules for every game**

- Logic files are pure: no DOM, no timers, no randomness except an injected RNG. This keeps them testable.
- Scenes receive services through their constructor (Dependency Inversion); `main.js` is the only place that creates concrete classes.
- New games extend `Scene`; they never edit engine files (Open/Closed). If the engine needs a feature, add it as a new service.
- Each scene does one job: menu, play, or results.

**Error handling**

- Define `GameError` (with `code` and `context`) in `utils/errors.js`. Throw it for invalid data (for example a malformed level JSON), never plain strings.
- Validate every JSON data file on load; on failure, log `console.error` with file name and field, then show a friendly "Oops, something went wrong — back to menu" screen. Never a blank page.
- `StorageService` and `AudioService` must never crash the game: catch, log once, fall back (in-memory store, silent audio).
- Wrap each frame's `update`/`render` in try/catch inside `GameLoop`; on error, stop the loop and show the error screen.

**Documentation**

- JSDoc on every exported class and function: purpose, `@param`, `@returns`, `@throws`.
- Comments explain *why* (game rules, difficulty formulas), not *what*.
- Each game folder gets a short `README.md`: how to play, learning goal, file map.

**UX rules for 8–10 year olds**

- Tap targets at least 48×48 px; font at least 20px for body text and 32px for questions.
- Rounds last 1–3 minutes. Instant feedback on every answer (sound + colour + animation in under 150 ms).
- No "Game Over". Mistakes show "Try again!" plus a hint after 2 wrong tries.
- Results screen always shows 1–3 stars and one positive message; stars save per level.
- Every game has three difficulty levels (Easy / Medium / Hard) and a parent settings panel: sound on/off, read-aloud on/off, difficulty lock, and "Save all games for offline play" (which games are saved for offline use, and a button that saves every one at once).
- A word or a name that has to fit a card of a fixed size is shrunk to fit, not left to break in the middle of a word: `fitTexts` in `engine/ui/fitText.js` measures each text where it is drawn (a hidden copy of it, so its font, its size at that screen and its language count: the same Devanagari word is wider in Marathi than in Hindi) and `fitScale` in `engine/utils/fitText.js` is the arithmetic. The caller says how small a text may become (`least`; the default is 70% of its size) and whether a card that is too tall counts as too small as well (`height`). Food Chain Builder and Hindi–English Match use it; run it again whenever the cards are laid out or a font arrives.
- A game's menu opens on the level the child is ready for, not always on Easy: the level after the highest one they have done well on (two stars or more), with a small "Suggested" under its name in the level picker. A child who has played nothing, or who is still working on Easy (one star), sees Easy and nothing extra; one who did well on Medium without ever finishing Easy is offered Hard; doing well on Hard stays on Hard. A grown-up's difficulty lock decides everything, and nothing is suggested then. The rule is `startingLevel` in `engine/utils/recommendLevel.js`; a game tells it how many stars the child has at a level with `starsByLevel(bestStars)` when it saves stars under the level's id, or its own `starsAtLevel` in `logic/` where it saves them under a plant, theme, mode, habitat or set (Table Tower, which has always opened where the child got to by floors cleared, passes that level on as the suggestion). Robot Path has numbered levels and no picker.
- No ads, no external links, no data leaves the device, no personal data collected.

**Accessibility**

- Keyboard play for every game (Tab/Enter/arrow keys). Visible focus rings.
- Colour contrast 4.5:1 for text; never use colour alone to signal right/wrong (add an icon ✔ / ✖ and a shape).
- `prefers-reduced-motion` turns off shakes, confetti and screen flashes.
- Read-aloud option via `speechSynthesis` for questions (helps early readers).
- One `<main>` on every screen. A game page's `#game-root` is that landmark and scenes are plain containers inside it, so a screen can never
  have two or none (a scene must not add its own `<main>`). The home page has its own.
- Text in Hindi or Marathi says so (WCAG 3.1.2, language of parts), because a screen reader reads unmarked Devanagari with its English voice,
  which is gibberish. An element that is all Devanagari carries `lang="hi"` or `lang="mr"`; Devanagari inside an English sentence is wrapped
  in `<span lang>` (Matra Mixer: `inLanguage` in `ui/inLanguage.js`). The language is the one the game is set to, and a language is named in
  its own. An `aria-label` cannot carry a language, so a control's name is left as it is.
- A control's accessible name contains the words written on it, in the same order (WCAG 2.5.3, "label in name"), and what the control cannot
  show (stars earned, locked, "Key 1") comes after them. Pieces built as separate spans get a space between them with `spaced()` from
  `engine/utils/dom.js`, or the words run together ("Forest3 living things"). A shortcut hint is drawn with CSS from a `data-key`
  attribute, not written as text, so it is not one of the words on the button.
- Whatever can take the keyboard focus can be seen when it does. A skip link appears when it has the focus; a screen-reader-only mirror of
  the picture (the Word Builder bubbles) is kept out of the Tab order with `tabindex="-1"`; controls laid over a 3D picture are painted above
  it. A bar fixed to an edge (Plant Grower's "Next day") or a sticky header (the Matra Mixer chart) never covers the control that has the
  focus: the scrolling area gets `scroll-padding` as big as the bar.
- When a screen replaces another (a menu opens a round, a round opens its results) the control that was pressed goes with the old screen, so
  the focus moves to the new screen's first visible heading (`<h1>`, else `<h2>`; one in a hidden part, like the "Paused" card, does not
  count): `focusScreenHeading` in `engine/ui/focusScreen.js`, which the `SceneManager` calls once the new scene has entered. The heading gets
  `tabindex="-1"` (a script can focus it, but it is not a Tab stop) and no ring, since it is not a control. A scene that puts the focus on a
  control itself keeps it, a screen with no visible heading leaves the focus where it is, and the first screen of a page does not take it at
  all (a page that has just loaded starts at its top).
- A control that is a checkbox or radio button is as big as its label, which is what a finger taps.
- A grid with many cells (the Matra Mixer chart has about 400) is one Tab stop, not hundreds: Tab brings the focus to one cell, and the
  arrow keys, Home, End and the page keys move it (`nextGridCell` in `engine/utils/gridNav.js`, the ARIA data-grid keys). The cell that
  last had the focus, by key or by click, is the one Tab comes back to.

**Shared game state shape**

```js
/** @typedef {{ level: 'easy'|'medium'|'hard', score: number, streak: number,
 *   correct: number, attempts: number, startedAt: number }} RoundState */
/** Saved per game under key `kidsgames:<slug>` */
/** @typedef {{ bestStars: Record<string, 1|2|3>, bestScore: number,
 *   badges: string[] }} SaveData  // global settings live in kidsgames:settings */
```

**Star rule (default, games may override):** accuracy ≥ 90% = 3 stars, ≥ 70% = 2 stars, otherwise 1 star.

**Git workflow**

- One branch per game, created from `main` before any change: `SP/feature/<game-slug>` (for example `SP/feature/number-ninja`). Fixes use `SP/bugfix/<short-name>`.
- Small commits with clear messages; no co-author trailers.
- Merge to `main` only when all acceptance criteria and tests pass.

**Definition of done (every game)**

- [ ] All acceptance criteria in the game section pass
- [ ] `node --test` passes for its `logic/` tests
- [ ] Playable with mouse, touch and keyboard
- [ ] No console errors during a full round
- [ ] Passes the accessibility checks on its first screen and a round, in 2D and 3D (`e2e/specs/a11y.e2e.mjs` runs them for every game in `e2e/support/games.mjs`)
- [ ] A game with an Easy / Medium / Hard picker opens on the level the child is ready for (`startingLevel`) and has an entry in `EASY_DONE` in `e2e/support/games.mjs` saying what its save looks like once Easy is done
- [ ] Listed in the hub with icon, name and learning tag

## Home page (game hub), player profile & local storage

All games are reached from one home page (`/index.html`). It greets the child by a randomly generated name they can edit, and it stores every bit of player and game data in the browser's `localStorage` only.

**Home page layout**

- **Header:** avatar + greeting ("Hi, Brave Panda!") with a pencil button to edit the name, total stars earned across all games, and a gear button for settings.
- **Subject filter chips:** All, Math, Language, Logic, Science, Memory.
- **Continue card:** once the child has played, a full-width link under the chips, headed "Continue where you left off", shows the icon and name of the game played last and opens it. It opens the game's start page, not a level (no game keeps a position inside itself). It is not there for a visitor who has not played, after a reset, or for a record the page does not recognise; it is not one of the game cards below it, and the subject filter does not change it.
- **Game grid:** large cards (min 160 × 160 px), one per available game in `gamesRegistry.js` (currently 19), grouped by subject. Each card shows the icon, game name, learning tag (e.g. "Fractions"), stars earned so far, and a "New" badge if never played. Tapping a card opens `src/games/<slug>/index.html`.
- **Footer:** "Grown-ups" link to the parent area (the settings, a **Progress** summary, **Back up progress**, reset progress).
- **Progress (in the grown-ups' settings):** a grown-up sees what the child has done, read from what the games already save. One sentence gives the totals ("Brave Panda has earned 57 stars and 5 badges, playing 12 of 19 games."); under "Progress by game", folded away until opened, the same numbers for each subject and each game (stars, levels with stars, badges), "Not played yet" for a game with nothing saved. A child who has played nothing gets the sentence only. It is built when the dialog opens, and a reset with the dialog open brings it up to date. The game played last (the one the continue card offers) is marked "Played last". Nothing new is recorded and nothing leaves the device.
- **Back up progress (in the grown-ups' settings):** progress lives in one browser's storage, so a new tablet or cleared site data would lose every star. "Save a copy" downloads one JSON file (`kids-games-progress-<date>.json`) with the child's name, the settings, the game played last and each played game's save, and not the device record (how fast this tablet is says nothing about the child). "Restore from a copy" reads a file the grown-up picks, checks every entry as the storage service would and refuses the whole file if any entry, key or version is wrong (nothing is ever half-applied; a game this version does not list is skipped and said so), then shows a plain description of what the copy holds and asks before it replaces the progress on this device. The file stays with the grown-up: nothing is sent anywhere.
- Every game screen has a Home button that returns here, and results screens use the player name ("Great job, Brave Panda!").

**Game cards by subject**

| Subject | Games |
| --- | --- |
| Math | Number Ninja, Pizza Fractions, Shop Keeper, Times-Table Racing, Table Tower |
| Language | Word Builder Bubbles, Hindi–English Match, Sentence Train, Matra Mixer, Trace Trail |
| Logic | Robot Path, Pattern Detective, Lights Out |
| Science & world | Flag & Capital Quest, Planet Hop, Food Chain Builder, Plant Grower |
| Memory & focus | Simon Says, Spot the Difference |

**Random player name**

- On the first visit, generate a friendly name as *Adjective + Animal* from two word lists in `data/names.json` (at least 30 each), e.g. "Brave Panda", "Clever Tiger", "Happy Dolphin". The avatar is the matching animal icon.
- Save it at once so the same name appears on every visit.
- **Edit:** the pencil button turns the name into a text input with Save and Cancel. A "Shuffle" (🎲) button suggests a new random name.
- **Validation:** trim spaces; 2–20 characters; letters (any script, including Devanagari), numbers and spaces only (`/^[\p{L}\p{N} ]{2,20}$/u`); check a small blocklist of rude words. Invalid input shows a friendly message ("Names need 2 to 20 letters") and keeps the old name.
- No surname, age, email or photo is ever asked for.

**Hub modules**

- `src/hub/gamesRegistry.js` — one array of `{ slug, title, subject, icon, path, learningTag }`. The hub and the stars total read only from this list, so adding a game means adding one entry.
- `src/hub/nameGenerator.js` — `randomName(rng)` returns `{ name, avatar }`.
- `src/hub/continueGame.js` — `pickContinueGame(last, games)` returns the registry entry of the game played last when it is still available, else `null`. Only the registry entry is ever used, so nothing read from storage becomes text or a link on the page.
- `src/engine/services/LastPlayedService.js` — `record(slug)` and `current()` for the one record of the game played last. `createApp` records it the first time, in a game page, that one screen replaces another (the child went somewhere in the game); a game that is only opened and left records nothing.
- `src/hub/ProfileService.js` — `getProfile()`, `rename(name)` (validates, throws `GameError('INVALID_NAME')`), `shuffleName()`; depends on the `StorageService` interface.
- `src/hub/HubPage.js` — renders header, filters and cards; listens to the `storage` event so a rename in another tab updates the page.
- `src/hub/progressSummary.js` — `summarizeProgress({ games, subjects, saveOf, lastSlug })`, the pure part of the grown-ups' progress summary: totals per game, per subject and overall from the games' saves. A game counts as played by the same rule as the "New" badge; a game in a subject the home page does not list throws `GameError('UNKNOWN_SUBJECT')`. `progressText.js` has its words and `ProgressSection.js` its DOM. The section's CSS classes are `report*`: `.progress` belongs to the thin progress bar in `ui.css`.
- `src/hub/backup.js` — `createBackup`, `serializeBackup`, `parseBackup` (strict: it throws `GameError` with `BACKUP_TOO_BIG`, `BACKUP_NOT_JSON`, `BACKUP_NOT_OURS`, `BACKUP_NEWER`, `BACKUP_UNKNOWN_KEY` or `BACKUP_BAD_ENTRY`), `restoreBackup` (replaces what is stored, keeping the device record and a name the copy lacks) and `describeBackupProblem` (the words for each). `BackupSection.js` is the section of the settings dialog (buttons, the hidden file chooser, the confirmation).

**localStorage keys**

| Key | Holds | Shape |
| --- | --- | --- |
| `kidsgames:profile` | Player name and avatar | `{ version, name, avatar, createdAt }` |
| `kidsgames:settings` | Global settings for every game | `{ version, sound, readAloud, difficultyLock }` |
| `kidsgames:last-played` | The game played last (the home page's continue card) | `{ version, slug, at }` |
| `kidsgames:<slug>` | One game's progress (one key per game) | `SaveData` (see shared state shape above) |

**Storage rules**

- All reads and writes go through `StorageService`; games and the hub never touch `localStorage` directly.
- Every stored object has a `version` number; `StorageService` runs small migration functions when the version is older.
- Corrupted JSON in one key: log it with the key name, reset only that key to defaults, and carry on.
- `localStorage` missing, blocked (private mode) or full (`QuotaExceededError`): fall back to in-memory storage for the session and show a small notice: "Progress won't be saved on this device".
- Nothing is sent to a server; there are no cookies and no analytics.
- **Parent area:** "Reset all progress" clears every `kidsgames:*` key after a simple parent check (answer a question like 7 × 8) and a confirm dialog. The profile name is kept unless "Also reset name" is ticked.

**Acceptance criteria**

- [ ] Home page lists all games from `gamesRegistry.js`, and every link opens its game
- [ ] First visit creates and saves a random name; reloading shows the same name
- [ ] Name can be edited and shuffled; invalid names are rejected with a friendly message (unit-tested)
- [ ] Stars on each card and the total match each game's saved data
- [ ] After playing, the home page offers "Continue where you left off" with the game played last; a visitor who has not played, a game only opened and a reset show no card (unit- and browser-tested)
- [ ] Every game has a Home button and uses the player name on its results screen
- [ ] Works when `localStorage` is unavailable (in-memory fallback, no crash)
- [ ] The grown-ups' Progress section shows the stars and badges the games saved, in total, per subject and per game (the total agrees with the one on the home page), says so plainly when nothing has been played, and is brought up to date by a reset with the dialog open (unit- and browser-tested)
- [ ] A grown-up can save a copy of the progress as a file and restore it on another device or after a reset: the copy has the progress, the name, the settings and the game played last, and not the device record; a file that is not a copy, is damaged, has a key it should not hold or is from a newer version changes nothing and says so; the grown-up is told what a copy holds and asked before it replaces anything (unit- and browser-tested, the browser test downloads in one browser and restores in another)
- [ ] Reset clears only `kidsgames:*` keys

## 3D versions (Three.js)

Twelve games have a 3D version drawn with three.js. The 2D version of every game stays, and it is what a child gets when the device cannot do 3D, when 3D fails, or when they choose it. The rules and scoring are the same in both: a 3D version replaces scenes, never `logic/`.

**The one library**

- three.js r187 is copied into `src/vendor/three/` (MIT). It is the only third-party code in the site. No CDN, no npm install, no bundler: the site still works offline and the Content-Security-Policy stays same-origin.
- Games import it only through `src/engine/three/three.js`. To upgrade, follow `src/vendor/three/README.md`.
- The library is about 2 MB. A game loads its 3D scene with a dynamic `import()` only after choosing the 3D view, so the 2D version and the home page never download it. `tests/site.test.js` enforces this: static imports of three.js are allowed only in files under a `three/` folder or named `*3D.js`.

**Shared 3D layer (`src/engine/three/`)**

| Module | Responsibility |
| --- | --- |
| `three.js` | Re-exports the vendored library (single import point) |
| `support.js` | `hasWebGL2()`, `pickQuality(hints)`, `isWeakDevice(hints)`, `resolveViewMode()`; pure and unit-tested |
| `view.js` | `createViewChoice({ storage, slug })`: which view to show (the child's pick wins; with none, flat on a device that is weak or was too slow), saving the pick, falling back after an error |
| `viewPreference.js` | Reads and writes the pick in the game's own save data (`extra.viewMode`) |
| `Stage3D.js` | Renderer, scene, camera, resize, `pick()` for taps, lost-context handling, the speed check, `dispose()` |
| `frameWatch.js` | The speed check's decisions (fine, lower the resolution, give up) from the time between frames, and the resolution steps; pure and unit-tested |
| `deviceVerdict.js` | The device record (`kidsgames:device`): whether 3D was too slow here, and the developer switch that turns the speed check off |
| `OrbitInput.js` + `orbitMath.js` | Drag to turn, pinch or wheel to zoom, arrow keys and + / -; reports taps |
| `labels.js` | `makeLabel(text)`: text inside the scene as a camera-facing sprite |
| `ViewToggle.js` | `createViewToggle()`, the "3D view / 2D view" button, and `createViewSwitch({ view, notes, onChange })`, the toggle with a sentence about the current view that a game's menu shows |
| `openView.js` | `openScreen({ view, scenes, where, load, make, params, open2d, whileLoading })`: opens a screen in the chosen view, loading the 3D module on demand and falling back to the flat screen (logged, this visit only) when anything goes wrong; pure and unit-tested |

**How a game adds its 3D version**

1. Put 3D scenes in `src/games/<slug>/three/` (for example `three/Play3DScene.js`). They extend the engine `Scene`, build a `Stage3D` in `enter()`, call `stage.render()` from `render()` and `stage.dispose()` from `exit()`.
2. In `main.js`, create `const view = createViewChoice({ storage, slug })`. Where the 2D play scene is opened, call `openScreen({ view, scenes, where: '<slug>:3d', params, load: () => import('./three/Play3DScene.js'), make: ({ Play3DScene }) => new Play3DScene(services, routes), open2d: () => scenes.replace(new PlayScene(services, routes), params) })`.
3. `openScreen` already does what a game must: it loads the 3D module only for the 3D view, and on any error (the file will not load, the scene fails to start) it logs, calls `view.fallBack()` and opens the 2D scene, so a child never sees a blank screen. A scene that is already open handles a lost context or a view that is too slow itself, through `Stage3D`'s `onContextLost`, switching to its flat view in place, so a frozen or blank picture is never left on screen.
4. Show the view toggle (menu or play header) only when `view.supported` is true. Changing it calls `view.choose(mode)` and reopens the play scene.
5. Keep all rules in the existing `logic/` files. New pure maths for 3D (layouts, paths, camera positions) goes in `logic/` too, with tests. Menu and results scenes stay as they are.

**Mobile rules (phones from 360 px wide)**

- Touch first: one finger turns, two fingers zoom, a tap selects. Nothing depends on a mouse, hover or keyboard. Every game action also has a visible button at least 48 x 48 px.
- Layout: on a narrow portrait screen the 3D view goes on top (at least 45% of the height) with the controls below; in landscape the controls go beside it. No page scrolling during play.
- Light scenes: low-poly shapes built in code (no model files), `MeshLambertMaterial` or `MeshBasicMaterial`, at most 3 lights, no shadow maps (use a flat "blob" under objects if needed), textures drawn on a canvas at most 512 px. The one exception is a world-map texture (Flag & Capital Quest): a map with hundreds of countries needs 1024 px (weak devices) or 2048 px (capable ones), drawn once.
- `pickQuality()` decides pixel ratio and antialiasing; use `stage.quality.detail` to halve segment and object counts on weak devices.
- Slow devices are looked after by `Stage3D` itself, so a scene does nothing extra beyond passing `onContextLost`. It times its own animation frames: when the typical frame stays slower than about 22 frames a second it lowers the resolution (twice at most, to three quarters and then half), and when that is not enough, or the picture is under about 8 frames a second, it logs `STAGE_TOO_SLOW`, marks the device slow and calls `onContextLost`, so the game's in-place switch to its flat version runs. A device marked slow, and a very weak one (1 GB of memory or less, or two cores or fewer), opens games flat until the child chooses 3D; the child's own choice always wins. "Reset all progress" forgets the mark. To stop the check while developing on a slow machine, set `frameWatch` to `"off"` in the `kidsgames:device` record (the browser tests do).
- Free what you create: `stage.dispose()` on exit, and `disposeObject()` for anything removed during play.
- Respect `prefers-reduced-motion`: no camera shake, fly-throughs become cuts, spinning stops.
- The frame loop already stops in a hidden tab; do not add timers that keep running.

**Accessibility in 3D**

- Whatever the picture says must also be in the DOM: the question, the score, the state of the board, and feedback through a polite live region. The canvas gets a short `aria-label`.
- Full keyboard play, as in 2D. The orbit camera takes the arrow keys only while the canvas has focus.
- Colour is never the only signal, in 3D too (add a shape, icon or label).

**The twelve 3D versions**

| Game | 3D idea | What 3D adds to the learning |
| --- | --- | --- |
| Planet Hop | Solar system to turn and zoom; rocket hops between planets; a jump on each surface shows gravity; "real size" switch | Scale, order and gravity are seen, not read |
| Robot Path | Board seen from an angle that the child can turn; robot walks, turns and bumps in 3D | Left and right from the robot's point of view |
| Flag & Capital Quest | Globe to spin; the plane flies an arc to each country; visited countries are marked | Where countries are on a round Earth |
| Times-Table Racing | Track seen from behind the car; boost on a correct answer; see-through ghost car | Motivation; same facts |
| Table Tower | A tower that grows a floor per cleared table, camera climbing; products built from block slabs (17 x 6 = 10 x 6 + 7 x 6) | Splitting a product into parts |
| Plant Grower | A plant that grows in a pot to turn; the sun moves across the sky; rain and droop are visible | Cause and effect over days |
| Pizza Fractions | A pizza whose slices lift when chosen; toppings sit on slices | Parts of a whole |
| Lights Out | Lantern board in 3D; on Hard a cube whose lights wrap around the edges | Neighbour reasoning on a surface |
| Pattern Detective | Sequences of solids (cube, cone, sphere, cylinder) that can rotate | Shape names; rotation patterns |
| Number Ninja | Falling 3D stars that split when the answer is right | Motivation; same facts |
| Simon Says | Pads that press down and glow | Motivation; same sequence memory |
| Sentence Train | Toy train with word carriages that drives off when the sentence is right | Motivation; same word order |

Each game's README describes its 3D view, its controls and anything that differs from this table.

**Status:** all twelve are built. The differences from this table, each explained in the game's README: **Lights Out** has no cube on Hard (it would change the puzzle's rules, so 2D and 3D would no longer earn the same stars); **Pattern Detective** has no cylinder (no case uses a shape that would become one); **Number Ninja** and **Sentence Train** have a fixed camera (a falling game, and a game of dragging onto slots, must not be turned).

**Definition of done (3D version)**

- [ ] The 2D version still works unchanged and is reachable with the view toggle
- [ ] With WebGL 2 turned off, or after a simulated context loss, the game opens in 2D with no error screen (the same path handles a view that runs too slowly)
- [ ] Playable by touch on a 390 x 844 phone screen in portrait, and by keyboard on desktop
- [ ] No three.js download on the 2D path (static-import rule passes)
- [ ] Same stars and saved progress as the 2D version for the same play
- [ ] `npm test` passes, including tests for any new `logic/`
- [ ] The browser checks pass (`cd e2e && npm test`), with the game's 3D version listed in `e2e/support/games.mjs`

## Game 1 — Number Ninja (`number-ninja`)

Math problems fall from the sky as stars, and the child types each answer before it reaches the ground, building fast mental arithmetic.

**Learning goal:** fluency in addition, subtraction, multiplication and simple division (grades 3–5).

**Core loop:** a problem spawns at the top → it falls at speed *v* → the child types the answer + Enter (or taps an on-screen number pad) → a correct answer slices the star (+points) → a missed star costs one of 5 shields → the round ends after 20 problems or when shields reach 0.

**Screens:** Menu (choose operation + level; "Today's challenge" and, when there is something to practise, "Practise N missed sums") → Play (canvas + answer box + number pad + HUD: score, shields, streak) → Results (stars, accuracy, best streak, "hardest problem" replay; a practice round has its own short summary).

**Rules & mechanics**

- Up to 3 problems on screen at once. Typing an answer targets the lowest matching star first.
- Points = 10 + (streak × 2), capped at 30 per answer. A streak resets on a miss or a wrong answer.
- A wrong answer shakes the input and does not cost a shield; only a star hitting the ground does.
- Fall speed rises 5% every 5 correct answers; it never goes above the level's max.
- A star that lands shows its correct answer for 1.5 s (learning moment).
- **Boss star:** a round that gets through all 20 stars with a shield left ends with one more, a sum in two steps with the brackets first, "(3 × 4) + 5", made of the chosen kinds of sum. It falls at half the speed of the first stars, a wrong answer costs nothing (two give a hint saying which step to do first), and landing costs no shield. Beating it adds 50 points; it does not count towards accuracy, stars or the hardest problem.
- **Today's challenge:** an ordinary round (stars, boss and all) with every kind of sum the chosen level has, whose sums are fixed by the device's date and the level, so every go that day has the same sums in the same order and the child can try to beat their own best score. The best score of the day is kept per level; a new day starts again.
- **Practice:** the sum of every star that lands (not the boss's) goes on a list of at most 20, newest first. A practice round gives each sum on the list once, one star at a time and slowly (16 s), with no shields to lose, no boss and no stars earned. A sum answered there leaves the list; one that lands stays.

**Difficulty levels**

| Level | Operations | Number range | Fall time (top → ground) | Max on screen |
| --- | --- | --- | --- | --- |
| Easy | + − | 0–20, no negatives | 12 s → 9 s | 2 |
| Medium | + − × | +/− up to 100, × tables 2–5 | 10 s → 7 s | 3 |
| Hard | + − × ÷ | +/− up to 500, ×/÷ tables 2–12, exact division only | 8 s → 5 s | 3 |

**Data model**

```js
/** @typedef {{ id: number, a: number, b: number, op: '+'|'-'|'x'|'/',
 *   answer: number, x: number, y: number, speed: number,
 *   boss?: true, then?: { op: '+'|'-'|'x'|'/', n: number } }} Problem */
// Saved in the game's `extra`:
//   mistakes: { a, b, op }[]                          (the answers are worked out again when read)
//   daily:    { day: 'YYYY-MM-DD', best: { [level]: score } }
```

**Modules**

- `logic/problemGenerator.js` — `generateProblem(level, ops, rng)`; avoids repeating the same problem within 5 spawns.
- `logic/scoring.js` — `scoreAnswer(streak)`, `starsFor(accuracy)`.
- `logic/answerMatcher.js` — `findTarget(problems, value)` returns the lowest matching problem or null.
- `logic/boss.js` — `generateBoss(level, ops, rng)`: the two-step sum, whole and within the level's numbers.
- `logic/roundPlan.js` — `planRound()`: how an ordinary round, the daily challenge and a practice round set up the same `NinjaRound`.
- `logic/daily.js` — the day, its seed, and the day's best scores.
- `logic/mistakes.js` — the list of missed sums: reading it safely, adding and taking off.
- `scenes/PlayScene.js` — spawning, falling, collision with the ground, HUD.
- `ui/NumberPad.js` — on-screen 0–9, backspace, enter (48px+ keys).

**Feedback:** slice animation + rising "+12" text + "ding"; a miss gives a soft thud and the shield icon cracks. Every 5 streak shows "Ninja streak!".

**Edge cases**

- Leading zeros and empty input are ignored; max input length is 4 digits.
- Two stars with the same answer: the lowest one is cleared.
- Tab hidden (`visibilitychange`) pauses the game; a Resume button appears.
- Division always produces whole numbers; subtraction never goes negative on Easy.

**Acceptance criteria**

- [ ] Problems match the chosen level's ranges (unit-tested with 1,000 generated samples)
- [ ] Typing the right answer clears the correct star within one frame
- [ ] A landed star reduces shields by 1 and shows its answer
- [ ] Round ends after 20 problems or 0 shields and shows stars by accuracy
- [ ] After the 20th star a boss star with a two-step sum comes out if a shield is left; beating it adds 50 points, and missing it costs no shield and shows its sum on the results
- [ ] Today's challenge gives the same sums on every go of the same day and level, others the next day, and keeps the day's best score
- [ ] A sum whose star landed is offered for practice; a practice round costs no shields, and a sum answered in it leaves the list
- [ ] Playable fully by keyboard and fully by on-screen pad
- [ ] Pauses when the tab is hidden

**Stretch ideas:** none left: the daily challenge and practising missed sums are both done, above.

## Game 2 — Pizza Fractions (`pizza-fractions`)

The child runs a pizza counter and fills orders like "3/8 pepperoni" by tapping slices, so fractions become something they can see and count.

**Learning goal:** read fractions, link numerator/denominator to parts of a whole, recognise equivalent fractions (1/2 = 2/4 = 4/8) and compare fractions.

**Core loop:** a customer appears with an order ticket → the pizza is shown cut into *d* slices → the child picks a topping and taps slices to place it → taps "Serve" → the game checks the fraction → the customer reacts → next customer. 8 customers per round.

**Screens:** Menu → Kitchen (pizza canvas, topping tray, order ticket, Serve button, coins) → Results (stars, coins earned, list of orders with ✔/✖).

**Rules & mechanics**

- Tapping a slice toggles the selected topping on/off. One topping per slice.
- An order is correct when the topped-slice fraction equals the ordered fraction (compare with cross-multiplication, not floats).
- Equivalence orders (Medium+): the ticket says "1/2 olive" but the pizza has 8 slices, so 4 slices are needed.
- Multi-topping orders (Hard): "1/4 mushroom and 1/2 cheese" on the same pizza; slices may not overlap.
- Wrong serve: the customer shows a thought bubble with the ordered fraction drawn as a mini pizza, and the child can try again (max 2 retries).
- Coins: 10 per correct serve on the first try, 5 on a retry.

**Difficulty levels**

| Level | Slice counts | Order types |
| --- | --- | --- |
| Easy | 2, 4, 8 | Same denominator as the cut ("3/8" on an 8-slice pizza) |
| Medium | 4, 6, 8, 12 | Adds equivalent fractions ("1/3" on a 6-slice pizza) |
| Hard | 6, 8, 10, 12 | Two toppings per order + "Which is bigger?" bonus question |

**Data model**

```js
/** @typedef {{ num: number, den: number }} Fraction */
/** @typedef {{ topping: string, amount: Fraction }} OrderLine */
/** @typedef {{ id: number, customer: string, lines: OrderLine[], slices: number }} Order */
/** @typedef {(string|null)[]} PizzaState  // topping per slice, length = slices */
```

**Modules**

- `logic/fraction.js` — `simplify`, `equals(a, b)` (cross-multiply), `compare`, `fromSlices(count, total)`.
- `logic/orderGenerator.js` — creates orders that are always solvable with the given slice count.
- `logic/orderChecker.js` — `checkOrder(order, pizzaState)` returns `{ ok, perLine: [{ topping, expected, actual }] }`.
- `scenes/KitchenScene.js` — canvas pizza drawn with `ctx.arc`; hit test by angle from centre.
- `ui/OrderTicket.js` — shows the fraction stacked (numerator over denominator), large font.

**Feedback:** correct = customer smiles, "Yum!", coin sound; wrong = slices that are off pulse gently, with a hint such as "You have 2/8, the order is 3/8".

**Edge cases**

- Never generate impossible orders (for example 1/3 on an 8-slice pizza).
- Serving an empty pizza is blocked with "Add some toppings first!".
- A tap exactly on a slice border picks the slice under the angle, rounded down.

**Acceptance criteria**

- [ ] `fraction.equals` handles equivalents (2/4 = 1/2) and is unit-tested
- [ ] Generator never produces an unsolvable order (tested over 1,000 orders per level)
- [ ] Tap/click and keyboard (arrow keys move between slices, Space toggles) both work
- [ ] Wrong serve shows the visual hint and allows 2 retries
- [ ] Round of 8 customers ends on the Results screen with correct stars

**Cut it yourself** (a menu choice): each pizza arrives whole and the child picks how many slices to cut it into, from the level's slice counts, before topping it. Any cut that makes the fraction is right ("2 of 6 slices is 1/3"); a cut that cannot make it is explained ("4 equal slices cannot make 1/3. Pick a number of slices that 3 goes into."). Serving before cutting is blocked with "Cut the pizza first!" and costs no try; a new cut is a new, bare pizza. Coins, retries and the Hard bonus are the same. Stars are kept under `cut-<level>`.

- [ ] Every order can be cut with one of the level's slice counts, and any cut that makes each fraction is accepted (unit-tested on 1,000 orders per level)
- [ ] The pizza starts whole in both views and can be cut again on the same plate; a cut that cannot make the order gets the hint about the number of slices (browser check)
- [ ] Stars are kept apart (`cut-<level>`), the menu shows and suggests the ones for the choice, and the view switch, Play again and Change level keep cutting (browser check)

**Sharing** (a menu choice beside the pizza shop): "Share 3 pizzas between 4 friends." The child cuts every pizza into the same number of slices and the slices are dealt to the friends one each. A cut that does not come out even is explained and can be changed at no cost; a fair one asks what fraction of a pizza each friend gets, typed as two numbers. Any equal fraction is right (6/8 for 3 pizzas between 4); two more tries after a wrong answer, then the answer is shown. Six questions a round; coins and stars as for orders, stars kept under `share-<level>`. Easy shares between 2, 4 or 8 and Medium between 3, 4 or 6, less than one pizza each; Hard uses 3, 5 and 8, sometimes more than one pizza each. It is drawn flat in both view choices.

- [ ] Every sharing question needs cutting, can be shared out with one of the level's cuts, and a round's six are different (unit-tested)
- [ ] Slices are dealt one each, left-overs stay with the pizzas, any equal fraction is accepted and empty boxes cost no try (unit and browser checks)
- [ ] The keyboard alone can answer a question, and on a 360 x 640 phone the answer boxes and the hint are on screen together (browser check)

**Stretch ideas:** none left: cut it yourself and sharing problems are both done, above.

## Game 3 — Shop Keeper (`shop-keeper`)

The child runs a small shop: customers buy items, pay with notes, and the child drags coins and notes into the tray to give exact change.

**Learning goal:** money recognition, addition of prices, subtraction for change, and making an amount with the fewest coins/notes.

**Core loop:** a customer brings 1–3 items → the till shows the total (Easy) or the child adds it up (Medium+) → the customer pays → the child drags money from the cash drawer into the change tray → taps "Give change" → checked → next customer. 6 customers per round.

**Screens:** Menu → Shop (counter with items, price tags, customer, payment shown, cash drawer, change tray, running tray total) → Results (stars, "perfect change" count, coins saved).

**Currency:** Indian Rupee by default (₹1, ₹2, ₹5, ₹10 coins; ₹10, ₹20, ₹50, ₹100, ₹200, ₹500 notes). Put denominations in `data/currency.inr.json` so another currency file (USD, GBP) can be added without code changes.

**Rules & mechanics**

- Change is correct when the tray total equals payment − bill.
- Bonus "Smart change" star when the child uses the minimum number of pieces (computed with a greedy algorithm, which is exact for INR denominations).
- Medium+: total is hidden; the child first types the total, then gives change.
- Tapping money in the tray sends it back to the drawer.
- The tray shows a live total on Easy only; Medium+ shows it after "Give change".

**Difficulty levels**

| Level | Items per customer | Prices | Payment | Total shown |
| --- | --- | --- | --- | --- |
| Easy | 1 | ₹1–₹50, whole | Next note up (₹10/₹20/₹50/₹100) | Yes |
| Medium | 2 | ₹5–₹150 | Any larger note | No, child adds |
| Hard | 3 | ₹10–₹450 | Sometimes 2 notes (₹500 + ₹100) | No, child adds |

**Data model**

```js
/** @typedef {{ value: number, kind: 'coin'|'note', label: string, img: string }} Denomination */
/** @typedef {{ name: string, price: number, img: string }} Item */
/** @typedef {{ items: Item[], total: number, paid: number[], changeDue: number }} Sale */
```

**Modules**

- `logic/saleGenerator.js` — builds a sale where `paid > total` and change is possible.
- `logic/change.js` — `sum(pieces)`, `minPieces(amount, denominations)` (greedy), `checkChange(sale, tray)`.
- `ui/DragDrop.js` — pointer-event drag with snap-back; keyboard alternative: focus a piece, Enter adds it to the tray.
- `scenes/ShopScene.js` — renders the counter with DOM elements and CSS.
- `data/items.json` — 30+ friendly items (apple, pencil, ball, kite) with prices per level.

**Feedback:** correct change = till "ka-ching" and the customer waves; too much = "You gave ₹5 too much"; too little = "The customer needs ₹3 more".

**Edge cases**

- All money math in whole rupees (integers); never floats.
- Exact payment (no change due) occurs on Hard: the child must tap "No change needed".
- Drag released outside the tray snaps back to the drawer.

**Acceptance criteria**

- [ ] `minPieces` returns the true minimum for all amounts 1–999 (unit-tested)
- [ ] Drag-and-drop works with mouse, touch and keyboard
- [ ] Too much / too little messages show the exact difference
- [ ] Currency loads from JSON; swapping the file changes the coins with no code edits
- [ ] Round of 6 customers shows stars and "Smart change" count

**Sale day** (a menu choice): every item has a percent off (Easy: half price; Medium: 10%, 25% or 50%; Hard: also 20%). A tag shows the price before the discount and the percent off; the child takes the discount off each price, adds up the bill and types it (the till never shows it), then gives change from the bill. A wrong bill is helped with the discount (the second miss works the first tag out). Prices are whole rupees: the marked price is chosen so that its discount comes out whole (a multiple of 10 for a tenth, 5 for a fifth, 4 for a quarter, 2 for a half), never rounded. There are no exact payments, so no "No change needed". Stars are kept under `sale-<level>`.

- [ ] On Sale day every item's price is its marked price less a whole-rupee discount of one of the level's percents, the bill is their sum, and change is always due (unit-tested on 1,000 sales per level)
- [ ] Sale day's stars are kept apart from the other days' (`sale-<level>`), the menu shows and suggests the ones for the choice, and Play again stays on Sale day (browser check)
- [ ] The tags show the price before the discount and the percent off; a wrong bill gets a hint about the discount, the second miss works the first tag out (browser check)

**Shopper** (a menu choice, "Play as"): the child is the customer. Each trip (5 per round) has a shopping list, the money the child has (drawn as notes and coins) and two or three price tags for each thing on the shelf. The child picks one tag for each thing without spending more than they have ("Pay"), then types how much money is left. Easy adds the basket up as it is chosen; Medium and Hard leave the adding to the child; on Hard one thing is wanted two or three times. A basket that costs too much is refused with the difference; after two retries the cheapest one is bought. A wrong amount left is helped, and the third shows it. The cheapest tags always fit the money and the dearest never do, and the money is at most halfway between the two. Stars are kept under `shop-<level>`, and Sale day does not apply.

| Level | Things | Price tags | Prices | Basket total |
| --- | --- | --- | --- | --- |
| Easy | 2 | 2 each | ₹1–₹20 | Added up |
| Medium | 3 | 2 each | ₹5–₹60 | The child adds |
| Hard | 3, one of them 2 or 3 times | 3 each | ₹10–₹150 | The child adds |

- [ ] Every trip can be bought with the cheapest tags and not with the dearest, its money is a whole multiple of ₹5 (Easy) or ₹10, and tags are at least ₹3, ₹5 or ₹10 apart (unit-tested on 1,000 trips per level)
- [ ] The shopper is chosen on the menu, which hides Sale day and keeps the shopper's stars and suggestion apart (`shop-<level>`), and Play again and Change level stay with the shopper (browser check)
- [ ] A basket that costs too much says by how much, and the money left is asked after paying (browser check)

**Stretch ideas:** none left. (Done: Sale day and the shopper, above.)

## Game 4 — Times-Table Racing (`times-table-racing`)

Each correct multiplication answer pushes the child's car forward on a track, racing a ghost car that replays their own best run.

**Learning goal:** automatic recall of times tables 2–12, with a focus on the tables the child gets wrong most.

**Core loop:** a question appears (`7 × 8 = ?`) with 4 answer buttons → a correct tap boosts the car forward 1/20 of the track → a wrong tap makes the car wobble for 1 s and repeats the question later → the race ends when the car crosses the finish (20 correct) → the time is compared with the ghost.

**Screens:** Menu (pick tables or "Mixed", pick level, "Just me" or "Two players", pick the car's colour) → Race (side-view track canvas, question card, 4 big answer buttons, timer) → Results (time, ghost difference, stars, per-table accuracy heat strip). Two players: a race screen with both children's questions side by side, then who won.

**Rules & mechanics**

- The 3 wrong options are "near misses": the answer ± the table number, a swapped-digit answer (56 → 65), and answer ± 1. All distinct and positive.
- Ghost car: record a timestamp for each correct answer in the best run; replay those timestamps in the next race. The first race has a default ghost that gets one answer every 5 s.
- Adaptive practice: questions answered wrongly get a higher weight (×3) in future draws for that child; weights saved in storage.
- Stars by time vs ghost: beat ghost = 3, within +5 s = 2, finished = 1.
- Two players: two children on one screen, each with their own questions from the same level and tables and four buttons of their own (on Hard too, as a typing box cannot be shared). Player 1 is on the left (keys 1–4), Player 2 on the right (keys 7, 8, 9, 0), under the track; on a phone turned on its side the track is between them. Both touching at once must count. The first to 20 wins. It is just for fun: no ghost, and no stars, ghost or fact weights are saved. Player 2's car is blue, or red if Player 1's is blue. The race is always drawn side-on, so both cars are in sight.
- Car colours: Red from the start; Blue at 2 stars, Green at 4, Purple at 6 and Gold at 9, counting the best stars of Easy, Medium and Hard together (9 is every star there is). A colour that is not won yet cannot be picked and says how many stars it takes. The choice paints the child's car in both views and is kept with their data; the ghost is always grey. A race that passes a colour's stars says so on the results screen. A saved colour that is unknown or not won is ignored and the car is red.

**Difficulty levels**

| Level | Tables | Answer mode | Default ghost pace |
| --- | --- | --- | --- |
| Easy | 2, 5, 10 | 4 buttons | 1 answer / 5 s |
| Medium | 2–10 | 4 buttons | 1 answer / 4 s |
| Hard | 2–12, includes missing factor (`? × 6 = 42`) | Type the answer | 1 answer / 3 s |

**Data model**

```js
/** @typedef {{ a: number, b: number, answer: number, missing: 'answer'|'a'|'b' }} Question */
/** @typedef {{ table: string, times: number[] }} GhostRun  // ms since start per correct answer */
/** @typedef {Record<string, number>} FactWeights  // key "7x8" -> weight */
/** @typedef {{ id: string, label: string, hex: string, stars: number }} CarColour  // the chosen id is saved as extra.car */
```

**Modules**

- `logic/questionPicker.js` — weighted random pick using `FactWeights`; never the same fact twice in a row.
- `logic/distractors.js` — `makeOptions(question, rng)` returns 4 shuffled unique options.
- `logic/ghost.js` — `ghostProgressAt(run, elapsedMs)` returns 0–1.
- `logic/cars.js` — the car colours and the stars that unlock them.
- `logic/raceClock.js`, `logic/carMotion.js` — countdown, pause and finish; how a car glides, boosts and wobbles (shared by one and two players).
- `logic/duel.js` — two races side by side; the first across the line wins.
- `scenes/DuelScene.js`, `scenes/DuelResultScene.js` — the two-player race and its result.
- `scenes/RaceScene.js` — parallax background, two cars, smooth easing of car position.

**Feedback:** correct = engine "vroom" and speed lines; wrong = tyre squeak plus the right fact shown for 1 s (`7 × 8 = 56`).

**Edge cases**

- Treat 6×7 and 7×6 as the same fact for weights but show both forms.
- Ghost data corrupted or missing → fall back to the default ghost and log it.
- Car position never moves backward.

**Acceptance criteria**

- [ ] Options are always 4 unique positive numbers including the answer (unit-tested)
- [ ] Ghost replays the saved best run accurately (±50 ms)
- [ ] Missed facts appear more often in the next race
- [ ] Results show per-table accuracy
- [ ] Keyboard: keys 1–4 choose options; typing mode on Hard
- [ ] A car colour can be picked only once its stars are won; the choice is kept and paints the car in both views
- [ ] With two players, each answers on their own side, by touch (both at once) or their own keys; nothing saved changes

**Stretch ideas:** none left. (Done: car colours for stars and two players on one screen, above.)

## Game 5 — Word Builder Bubbles (`word-builder-bubbles`)

Letters float in bubbles around an underwater scene, and the child pops them in the right order to spell the word shown by a picture and clue. A Hindi pack builds words from akshars instead of letters.

**Learning goal:** spelling, letter order, phonics and vocabulary (picture → word link), in English and in Hindi.

**Core loop:** show a picture + clue ("It says meow") and empty letter slots → bubbles carrying the word's letters plus 2–4 decoy letters drift and bounce → the child pops the next correct letter → it flies into its slot → a wrong letter wobbles and floats away → the word completes with a celebration → next word. 10 words per round.

**Screens:** Menu (word pack + level) → Play (canvas with bubbles, picture card, letter slots, Hint button, speaker icon) → Results (stars, words learned, "tricky words" list to practise).

**Rules & mechanics**

- Letters must be popped in order. The next empty slot pulses.
- Bubbles move with simple physics: constant velocity, bounce off walls, gentle bob (sine wave). Bubbles do not collide with each other on Easy (simpler); they do on Hard.
- Hint (3 per round): the next correct bubble glows for 2 s.
- Speaker icon reads the word aloud with `speechSynthesis` (skip silently if unsupported).
- Repeated letters (for example "apple") each get their own bubble.
- Stars: 0–1 mistakes per word on average = 3, ≤ 2 = 2, otherwise 1.
- **Hindi pack:** a word is built from akshars, one bubble each. A consonant with its vowel sign or other mark is one akshar (क, मा, बैं), and so is a joined consonant (त्ता). The clue says which English word is wanted ("In Hindi: Tomato") and read-aloud uses a Hindi voice. Decoys are akshars that look or sound like ones in the word: the same consonant with another vowel sign, or a twin consonant (ब/व, घ/ध, भ/म).

**Difficulty levels**

| Level | Word length | Decoy letters | Bubble speed | Clue |
| --- | --- | --- | --- | --- |
| Easy | 3–4 letters (cat, sun) | 2 | Slow (40 px/s) | Picture + first letter filled |
| Medium | 5–6 letters (plant, rabbit) | 3 | 70 px/s | Picture only |
| Hard | 7–9 letters (elephant) | 4, similar-looking (b/d, m/n) | 100 px/s | Text clue only |

Hindi words are shorter in akshars than English words are in letters, so their lengths differ: Easy 2 akshars, Medium 3, Hard 4–6. Decoys, speed and help are as above.

**Data model**

```js
/** @typedef {{ word: string, clue: string, image: string, pack: string, level: string }} WordEntry */
/** @typedef {{ id: number, letter: string, x: number, y: number, vx: number, vy: number,
 *   r: number, isDecoy: boolean }} Bubble */
```

**Modules**

- `data/words.json` — packs: Animals, Food, Home, School, Nature, Sports, Transport (at least 25 words each), and Hindi (`"script": "devanagari"`, its words taken from the Hindi–English Match pairs).
- `logic/scripts.js` — what differs between Latin and Devanagari: how a word splits into units, the lengths of each level, the look-alikes for decoys, the voice and language tag, and whether units can be typed.
- `logic/bubbleFactory.js` — `createBubbles(word, decoyCount, bounds, rng)`; bubbles never spawn overlapping.
- `logic/physics.js` — `step(bubbles, dt, bounds)`, `circleCircle` collision for Hard.
- `logic/spellingState.js` — tracks filled slots, mistakes, `tryLetter(letter)` returns `'correct'|'wrong'|'complete'`.
- `scenes/BubbleScene.js` — render + pointer hit test (point in circle).

**Feedback:** pop sound + small sparkle; wrong letter = soft "boop" and the bubble drifts off; complete word = the picture animates and the word is read aloud.

**Edge cases**

- Words with repeated letters: popping any matching bubble counts.
- Keyboard play: typing a letter pops the nearest matching bubble. Akshars cannot be typed on most keyboards, so in the Hindi pack the arrow keys choose a bubble (it wears a ring) and Enter or Space pops it; this works in every pack.
- Resize/rotate keeps bubbles inside the new bounds.

**Acceptance criteria**

- [ ] All letters of the word plus decoys spawn with no overlap
- [ ] Only the next correct letter fills a slot; wrong letters never fill it
- [ ] Keyboard and touch both work
- [ ] Read-aloud works where supported and fails silently elsewhere
- [ ] Results list "tricky words" (words with 2+ mistakes)
- [ ] A Hindi word is built one akshar at a time (a consonant and its vowel sign stay together) and can be played with the arrow keys and Enter alone

**Stretch ideas:** a "make any word" free mode using a dictionary list.

## Game 6 — Hindi–English Match (`hindi-english-match`)

A memory card-flip game where each pair is a Hindi word and its English meaning (सेब ↔ Apple), so children build bilingual vocabulary while training memory. A child who cannot read Hindi or Marathi yet can match pictures with English words instead (🍎 ↔ Apple).

**Learning goal:** vocabulary in both languages, reading Devanagari, and working memory.

**Core loop:** a face-down grid of cards → the child flips two → if they are a Hindi–English pair they stay open (both words read aloud) → if not, they flip back after 1 s → the round ends when all pairs are found.

**Screens:** Menu (match English with Hindi, Marathi or pictures + topic + level + "Practice: show all cards for 5 s first") → Board (card grid, moves counter, timer, pairs found) → Results (stars, moves, time, list of all pairs with pictures for review).

**Rules & mechanics**

- A pair matches by `pairId`, not by text, so the same English word can be reused across topics.
- While 2 unmatched cards are open, further taps are ignored until they flip back.
- Cards can show a small picture under the word on Easy to help non-readers.
- Stars by moves: moves ≤ pairs × 1.5 = 3, ≤ pairs × 2.5 = 2, otherwise 1.
- Read-aloud: Hindi with `lang='hi-IN'`, English with `lang='en-IN'` (if a voice exists).

**Difficulty levels**

| Level | Grid | Pairs | Help |
| --- | --- | --- | --- |
| Easy | 3 × 4 | 6 | Pictures on cards, Hindi cards tinted orange and English blue |
| Medium | 4 × 4 | 8 | No pictures, same colour cards |
| Hard | 4 × 5 | 10 | Includes similar words (आम Mango / आँख Eye) |

**Data model**

```js
/** @typedef {{ pairId: string, hi: string, mr?: string, en: string, image?: string, topic: string }} WordPair */
/** @typedef {{ id: number, pairId: string, lang: 'hi'|'mr'|'pic'|'en', text: string, spoken: string,
 *   state: 'down'|'up'|'matched' }} Card */
```

**Modules**

- `data/pairs.json` — topics: Fruits, Animals, Colours, Body, Family, Numbers 1–10, Vegetables, Nature, Food, Home (at least 12 pairs each in each language, and at least six different pictures, so Easy can fill a round of one topic, with words or with pictures).
- `logic/deck.js` — `buildDeck(pairs, count, rng, { partner })` with Fisher–Yates shuffle; a pair with no word in the language (or no picture) is not used, and no two pairs of a round share a picture.
- `logic/languages.js` — Hindi and Marathi (name, voice, card tag), `wordIn` and the look-alike tags.
- `logic/partners.js` — what English is matched with (Hindi, Marathi or pictures): `faceOf`, `levelKey` (the key its stars are saved under), `readPartner` / `withPartner` (the saved choice), `canFill` (whether a topic can deal a level).
- `logic/matchState.js` — state machine: `idle → oneUp → twoUp → (matched | mismatch) → idle`; exposes `flip(cardId)`.
- `scenes/BoardScene.js` — CSS 3D flip (`transform: rotateY(180deg)`, `backface-visibility: hidden`).
- Font: a Devanagari-capable system font stack (`'Noto Sans Devanagari', 'Mangal', sans-serif`); bundle Noto Sans Devanagari locally for offline use.

**Feedback:** match = both cards glow green, chime, words spoken; mismatch = gentle shake and flip back.

**Edge cases**

- Double-tapping the same card does not count as two flips.
- Rapid tapping during the 1 s flip-back is ignored.
- A face-up card is tapped (or pressed) to hear its word, in the card's language; there is no speaker button on a card, which on a phone would cover the word. A 🔊 in the card's corner says so (✔ once it is matched). If `speechSynthesis` has no voice for the language, a Hindi or Marathi card shows no 🔊 and says nothing, and English cards still do.
- A card is never narrower than 72px (and so is at least 48px each way to tap). A screen that cannot hold the level's columns gets a grid with fewer columns and more rows instead: Hard on a phone is four columns of five rows, so no card is ever off the screen or needs the page slid sideways.

**Acceptance criteria**

- [ ] Deck always contains exactly 2 cards per pair (one hi, one en), shuffled
- [ ] State machine unit-tested for all transitions, including double taps
- [ ] Devanagari renders correctly offline
- [ ] Keyboard: arrow keys move focus on the grid, Enter flips
- [ ] Results show every pair for review
- [ ] The game can be played in Marathi: the language is chosen on the menu and remembered, Marathi cards carry `lang="mr"`, and Marathi stars are kept apart from Hindi's (unit and browser checks)
- [ ] Every card of every level is on the screen, at least 48px each way and clear of the others, on a desktop, a phone, a small phone and the smallest phone (browser check)
- [ ] Every word of the game, in every language, fits inside its card on those screens: it is shrunk to fit (never below 45% of its size) and not broken in the middle unless it is already that small; the tag, the word and the picture stay inside the card (browser check on every word of `pairs.json`)
- [ ] The only text on a card is its word (the tag, the picture, the "?" and the ✔ and 🔊 are drawn by the stylesheet), so a card's name holds all the text it shows (WCAG 2.5.3); the board passes axe with every card face up and with a pair matched
- [ ] A face-up card says its word when tapped or pressed; a card in a language with no voice shows no 🔊 and says nothing
- [ ] With pictures: each pair is its picture and its English word, the picture is large and clear of the corner mark, tapping it says the English word, no small picture sits under a word, no round deals the same picture twice, stars are kept under `pic-<level>`, and a topic with too few pictures for the level is greyed with the reason (unit and browser checks)

**Marathi:** the menu has a language choice, Hindi or Marathi (remembered in the save). Each pair has a `mr` word beside its `hi` word (145 of 147 do: Marathi has no separate words for the two maternal grandparents), the cards show "मरा" and the word with `lang="mr"`, speech uses `mr-IN`, and stars are kept per language (Hindi under the plain level ids, Marathi under `mr-<level>`). `logic/languages.js` holds what differs between languages, and `logic/partners.js` what languages and pictures share.

**Pictures:** the third choice beside Hindi and Marathi, for a younger sibling: a picture card (the pair's emoji, named "Picture card: 🍎") and an English card for each pair. Food and Home have fewer than eight pictured pairs, so they are offered only on Easy; Body, Family and Vegetables have fewer than ten, so not on Hard.

**Stretch ideas:** a Tamil option the same way as Marathi. (Done: English ↔ pictures, above.)

## Game 7 — Sentence Train (`sentence-train`)

Word carriages arrive scrambled on a platform, and the child drags them behind the engine in the right order so the train can leave the station.

**Learning goal:** sentence structure (subject–verb–object), capital letters and punctuation, word order in questions.

**Core loop:** the engine waits at the platform with empty couplings → 4–10 word carriages sit scrambled on a siding → the child drags carriages onto the track in order → taps the whistle → a correct sentence makes the train chug off (sentence read aloud) → a wrong one highlights the first misplaced carriage → 8 sentences per round.

**Screens:** Menu → Station (engine, track slots, siding with carriages, whistle button, picture hint) → Results (stars, sentences built, mistakes by type: order / punctuation).

**Rules & mechanics**

- The first word keeps its capital letter and the last carriage carries the punctuation (`.` `?` `!`), which gives useful clues.
- Accept more than one correct order when the sentence data lists alternatives ("Today I play" / "I play today").
- Carriages on the track can be dragged back out or swapped by dropping one on another.
- Hint button (2 per round) locks the next correct carriage into place.
- Stars: first-try correct sentences ≥ 7 = 3, ≥ 5 = 2, otherwise 1.

**Difficulty levels**

| Level | Words per sentence | Sentence types | Distractor carriage |
| --- | --- | --- | --- |
| Easy | 3–5 | Simple statements ("The cat is sleeping.") | None |
| Medium | 5–7 | Adds questions and adjectives | None |
| Hard | 7–10 | Adds clauses with "because/and/but" | 1 extra word that does not belong |

**Data model**

```js
/** @typedef {{ id: string, words: string[], alternatives?: string[][],
 *   distractor?: string, image?: string, level: string }} SentenceEntry */
/** @typedef {{ id: number, word: string, slot: number|null }} Carriage */
```

**Modules**

- `data/sentences.json` — at least 30 sentences per level, child-friendly topics.
- `logic/scrambler.js` — shuffles until the order differs from every accepted answer.
- `logic/sentenceChecker.js` — `check(slots, entry)` returns `{ ok, firstWrongIndex }`.
- `ui/DragDrop.js` (shared with Shop Keeper) — reuse, do not copy.
- `scenes/StationScene.js` — DOM layout; train exit uses CSS `transform: translateX` animation.

**Feedback:** correct = whistle + chug sound, train leaves, sentence spoken; wrong = the first wrong carriage bounces with a red outline and ✖ icon.

**Edge cases**

- The whistle is disabled until every slot is filled (except the distractor on Hard).
- Scramble must never show the correct sentence by chance.
- Long words shrink font to fit the carriage, minimum 18px; otherwise the carriage widens.

**Acceptance criteria**

- [ ] Checker accepts every listed alternative order (unit-tested)
- [ ] Scrambled order never equals a correct order
- [ ] Drag, swap and drag-back work with touch, mouse and keyboard
- [ ] Hard mode distractor must be left on the siding for success
- [ ] Results show mistakes by type

**Fix the sentence** (a second mode, chosen on the menu)

- The words stand on the track in order; every first letter is small and there is no end mark. Tapping a word changes its first letter; a punctuation
  carriage (`.` `?` `!`) is tapped or dragged to the last place.
- Easy, Medium and Hard use their own sentences; Hard also gives one ordinary word a capital it must lose.
- A wrong whistle crosses every wrong carriage and names what to look at, not the answer; the third wrong one shows it. Hints (2 per round) fix and lock one thing.
- Stars as for building, saved as `fix-<level>`; results list mistakes as capital letters and end mark.
- [ ] Every sentence makes a puzzle that is wrong, and solving it gives the sentence back (unit-tested)
- [ ] Tap, Enter and drag work; on a phone held sideways nothing covers the siding

**Stretch ideas:** Hindi sentence pack.

## Game 8 — Robot Path (`robot-path`)

The child plans a robot's route with command blocks (forward, turn, repeat), presses Run, and watches the robot follow the plan to the battery: a first taste of programming.

**Learning goal:** sequencing, debugging, directions (left/right relative to facing), loops, conditions and planning ahead.

**Core loop:** a grid level appears with robot, goal (battery), walls and gems → the child adds command blocks to a program strip → taps Run → the robot executes one command every 400 ms, highlighting the active block → success if it ends on the battery → failure stops at the problem block with a message → the child edits and runs again.

**Screens:** Level map (40 levels in 4 worlds, stars per level) → Puzzle (grid canvas, block palette, program strip, Run / Step / Reset buttons) → Level complete (stars, "blocks used vs best").

**Rules & mechanics**

- Commands: `Forward`, `Turn Left`, `Turn Right` (World 1); adds `Repeat N { }` (World 2); adds `Pick gem` and a `Function` block called `F` (World 3); World 4 has the moves, `Repeat` and `If wall ahead { }`.
- `If wall ahead` runs its blocks only when the robot could not drive forward: a wall, or the edge of the board. The robot looks first, and the board shows what it found (a solid red line for a wall, a dashed green one for a clear way; in 3D a red block or a flat green strip). Looking is a step of its own, played in half the time.
- The robot has a facing direction (N/E/S/W). Left/right turn relative to facing, which is the key learning point.
- Hitting a wall or leaving the grid stops the run: the robot bumps, the failing block turns red.
- Gems are optional; collecting all gives the 3rd star.
- Stars: reached goal = 1, used ≤ par blocks = +1, all gems = +1.
- Step button runs one command at a time for debugging.
- Max program length per level (for example 12 blocks) shown as empty slots.

**Difficulty (worlds)**

| World | Levels | Grid | New concept |
| --- | --- | --- | --- |
| 1 Garden | 1–10 | 5 × 5 | Sequence + turns |
| 2 Factory | 11–20 | 6 × 6 | Repeat loops |
| 3 Space | 21–30 | 7 × 7 | Functions + gems |
| 4 Cave | 31–40 | 8 × 8 | Conditions (`If wall ahead`) |

The grown-up difficulty lock plays Easy = World 1, Medium = World 2, Hard = Worlds 3 and 4.

**Data model**

```js
/** @typedef {{ type: 'forward'|'left'|'right'|'pick'|'repeat'|'ifWall'|'callF',
 *   times?: number, body?: Command[] }} Command */
/** @typedef {{ id: number, size: [number, number], start: { x: number, y: number, dir: 'N'|'E'|'S'|'W' },
 *   goal: { x: number, y: number }, walls: [number, number][], gems: [number, number][],
 *   par: number, maxBlocks: number, allowed: string[] }} Level */
```

**Modules**

- `data/levels.json` — 40 hand-made levels, each verified solvable by a test.
- `logic/interpreter.js` — `execute(level, program)` walks the program one step at a time (so `If wall ahead` is decided where the robot then is), with a 200-step safety cap, and yields a trace of `{ x, y, dir, event, blockPath }`; `compile(program)` flattens programs without conditions, and `run(level, steps)` plays such a list. Pure, so the scene only animates the trace.
- `tests/robot-path/solver.js` (tests only) — BFS to confirm each level can be reached, and an exact smallest-program search that proves each World 4 level needs `If wall ahead` and that its par cannot be beaten.
- `ui/ProgramEditor.js` — tap a palette block to append, drag to reorder, tap ✖ to remove; nested area for Repeat.
- `scenes/PuzzleScene.js` — grid render, robot sprite rotation, trace playback.

**Feedback:** each executed block lights up; success = robot dance + battery charge animation; failure = bump sound and the message "Robot hit a wall at step 4".

**Edge cases**

- Infinite or huge programs (nested repeats) hit the 200-step cap with the message "Too many steps!". Looks count as steps; Repeats that hold nothing are skipped, however deeply they are nested.
- Running with an empty program shows "Add some blocks first".
- Editing is locked while running; Reset stops playback.

**Acceptance criteria**

- [ ] Interpreter unit-tested: turns, walls, edges, nested repeats, functions, step cap
- [ ] Every level in `levels.json` is solvable within `maxBlocks` (solver test)
- [ ] No World 4 level can be finished without `If wall ahead`, and no program smaller than its par finishes it (solver test)
- [ ] Active block highlights in sync with robot movement
- [ ] Stars and unlocked levels persist across reloads
- [ ] Program can be built with keyboard only

**Make a level (built):** from the level map, the child puts rocks, gems, the robot and the battery on a 5 × 5 or 6 × 6 board in the look of an allowed world. It can be tried, or given to a friend, only once the robot can reach the battery and every gem in at most 20 blocks. Par is the shortest way with plain blocks. Nothing earned on a made level is saved. The board is remembered on the device and can be saved to and opened from a JSON file, which is checked before use. `logic/draft.js`, `logic/solve.js`, `logic/madeLevel.js`.

**Stretch ideas:** none left. (Done: the level editor, above.)

## Game 9 — Pattern Detective (`pattern-detective`)

The child is a detective solving "cases": each case is a sequence of shapes, colours or numbers with a missing piece, and they pick what comes next.

**Learning goal:** pattern recognition, number sequences (skip counting, doubling), and logical reasoning.

**Core loop:** a case file opens with a sequence like 🔴🔵🔴🔵🔴❓ or `3, 6, 9, 12, ?` → 4 answer cards appear → the child picks one → correct reveals the rule ("+3 each time") with an animation → wrong gives a magnifying-glass hint → 10 cases per round.

**Screens:** Menu → Case (sequence strip, answer cards, magnifier hint, case counter) → Results (stars, detective rank badge: Rookie / Sleuth / Master).

**Pattern types (procedurally generated)**

| Type | Example | Levels |
| --- | --- | --- |
| Repeating colour/shape (AB, ABC, AAB, ABB) | 🔴🔵🔴🔵 → 🔴 | Easy+ |
| Growing pattern | ⭐, ⭐⭐, ⭐⭐⭐ → 4 stars | Easy+ |
| Add a constant | 4, 8, 12, 16 → 20 | Easy+ |
| Subtract a constant | 50, 45, 40 → 35 | Medium+ |
| Multiply / doubling | 2, 4, 8, 16 → 32 | Medium+ |
| Two attributes change (shape and colour) | 🔴▲ 🔵■ 🔴▲ → 🔵■ | Medium+ |
| Alternating rule | +2, +3, +2, +3 | Hard |
| Missing middle item (not only the end) | 5, 10, ?, 20 | Hard |
| Rotation of a shape (0°, 90°, 180°) | Arrow turning | Hard |
| Grid of shapes, 3 × 3 with one place empty | rows keep a shape, columns a colour; on Hard each once per row and column | Medium+ |
| Number grid, 3 × 3 with one place empty | a step to the right adds one amount, a step down another | Medium+ |

**Rules & mechanics**

- Sequence length: 5–6 shown items, or the nine places of a grid. The missing item is the last one on Easy/Medium and can be anywhere on Hard.
- Distractors are plausible: wrong next item in the cycle, off-by-one-step number, right shape wrong colour.
- Hint (after 1 wrong pick): the repeating unit is circled, or the differences between numbers are shown (+4 +4 +4).
- Stars: first-try correct ≥ 9 = 3, ≥ 6 = 2, otherwise 1.

**Data model**

```js
/** @typedef {{ shape: 'circle'|'square'|'triangle'|'star'|'arrow', color: string, rotation?: number }} Token */
/** @typedef {{ type: string, items: (number|Token)[], missingIndex: number,
 *   answer: number|Token, options: (number|Token)[], ruleText: string, columns?: number }} Puzzle */
```

**Modules**

- `logic/generators/*.js` — one generator per pattern type, each implementing `{ id, levels, generate(rng) => Puzzle }`. Register new types without editing others (Open/Closed).
- `logic/generatorRegistry.js` — picks a type allowed for the level, avoids the same type twice in a row.
- `logic/equality.js` — compare numbers or tokens.
- `ui/TokenView.js` — draws tokens as SVG (shapes must also differ by outline, not only colour, for colour-blind players).

**Feedback:** correct = stamp "SOLVED!" on the case file and the rule text appears; wrong = magnifier wiggle and hint.

**Edge cases**

- Options must be unique and contain the answer exactly once.
- Numbers stay between 0 and 200.
- Token colours chosen from a colour-blind-safe palette.

**Acceptance criteria**

- [ ] Each generator unit-tested: answer matches the rule, options unique, ranges respected
- [ ] Adding a new generator file + registry entry needs no other change
- [ ] Hints differ by pattern type
- [ ] Keyboard keys 1–4 choose options
- [ ] Results show rank badge by stars
- [ ] Grid cases are laid out as rows and columns in 2D and 3D, and each place is named by its row and column

**Make a pattern for a friend**

- From the menu the child builds a pattern: a repeating part of two or three shapes that are not all alike, shown in six places, or five numbers that add, take away or double, all within 0 to 200.
- The child chooses the place to hide. One whole repeating part, or the two numbers a doubling needs, stays in front of the gap.
- A "pass it to your friend" screen comes between, which shows nothing of the pattern.
- The friend solves it like any case (2D or 3D, four cards, the hint for that kind of pattern). Nothing is counted or saved; the ways on are "Make one back" and the menu.
- Acceptance: whatever the child can build has exactly one right answer among the cards.

**Stretch ideas:** none left. ("Make your own pattern" for a friend and the 3 × 3 grid patterns are built, above.)

## Game 10 — Lights Out (`lights-out`)

A grid of lanterns: tapping one toggles it and its four neighbours, and the child must switch every lantern off in as few taps as possible.

**Learning goal:** logical reasoning, cause and effect, planning, and persistence (try, observe, adjust).

**Core loop:** a puzzle loads with some lanterns lit → the child taps a lantern → it and its up/down/left/right neighbours toggle → the move counter rises → all lanterns off = solved → next puzzle. 5 puzzles per round.

**Screens:** Menu (grid size) → Puzzle (lantern grid, moves, par, Undo, Restart, Hint) → Solved overlay (stars, moves vs par) → Results after 5 puzzles.

**Rules & mechanics**

- Puzzles are always solvable: start from all-off and apply *k* random distinct taps; *k* becomes the par.
- Stars per puzzle: moves ≤ par = 3, ≤ par + 3 = 2, solved = 1.
- Undo (unlimited) and Restart are always available; neither costs stars on Easy.
- Hint: highlight one lantern that belongs to a solution, computed from the remaining state (solve via Gaussian elimination over GF(2) on Medium/Hard; on Easy, the recorded taps that are still needed).
- Fun theme: lanterns are fireflies in jars; when solved, fireflies fly away.
- Ways to play, chosen on the menu, each with its own stars: **Lights Out** (turn everything off; `easy`, …), **Lights On** (light every jar;
  `on-easy`, …) and **Criss-cross** (turn everything off, but a tap flips the lantern and the four touching its corners; `cross-easy`, …).

**Difficulty levels**

| Level | Grid | Random taps (par) |
| --- | --- | --- |
| Easy | 3 × 3 | 2–3 |
| Medium | 4 × 4 | 4–6 |
| Hard | 5 × 5 | 7–10 |

**Data model**

```js
/** @typedef {boolean[][]} Board  // true = lit */
/** @typedef {{ variantId: 'out'|'on'|'cross', board: Board, par: number, solutionTaps: [number, number][], moves: number,
 *   history: [number, number][] }} PuzzleState */
```

**Modules**

- `logic/variants.js` — the ways to play: the offsets a tap flips, the goal (dark or lit), the words and the star keys.
- `logic/board.js` — `toggle(board, r, c, offsets)` returns a new board (immutable), `isSolved(board, goalLit)`.
- `logic/puzzleGenerator.js` — `generate(size, taps, rng, variantId)`; makes sure the result is not already solved.
- `logic/solver.js` — `solve(board, variant)` returns a minimal set of taps using linear algebra mod 2. Comment the maths clearly (each tap = a vector, XOR = addition).
- `scenes/PuzzleScene.js` — DOM grid of buttons, CSS glow for lit state.

**Feedback:** each tap = soft "click" and glow change; solved = all jars sparkle and fireflies scatter.

**Edge cases**

- Corner and edge cells toggle only the neighbours that exist.
- Fast double-taps register as two taps (that's valid game input), but animations must not desync from state.
- Lit and unlit look different by brightness *and* an icon (firefly vs empty jar), not colour alone.

**Acceptance criteria**

- [ ] `toggle` unit-tested for centre, edge and corner cells
- [ ] Every generated puzzle is solvable and the solver finds a solution of ≤ par taps
- [ ] Undo restores the exact previous board
- [ ] Keyboard: arrow keys move focus, Space/Enter taps
- [ ] Stars use moves vs par
- [ ] Every way of playing makes solvable puzzles that the hints solve, and keeps its own stars; Lights Out's saved stars are unchanged

**Stretch ideas:** (Done: the "Lights On" reverse mode and the X-shaped toggle variant, "Criss-cross", above.)

## Game 11 — Flag & Capital Quest (`flag-capital-quest`)

The child travels the world in a little plane: each correct flag or capital answer "visits" that country and colours it in on a world map they slowly complete.

**Learning goal:** recognise flags, link countries to capitals and continents, and locate countries on a map.

**Core loop:** pick a continent → a question appears (flag → country, country → capital, or "tap the country on the map") → 4 options or a map tap → correct colours the country and adds a passport stamp → wrong shows the right answer with the country highlighted → 10 questions per trip.

**Screens:** World map hub (continents, % explored, passport button) → Trip (question card + options or zoomed continent map) → Trip results (stars, new stamps) → Passport (all stamps collected, with one fun fact each).

**Rules & mechanics**

- Question types unlock by level (see table). A country counts as "explored" after 2 correct answers about it.
- Distractors come from the same continent so options are not too easy (e.g. flags of neighbours).
- Map tap answers accept a tap inside the country's SVG path; tiny countries get an enlarged invisible hit circle (min 24 px radius).
- Stars: 9–10 correct = 3, 7–8 = 2, otherwise 1.
- Fun fact card (1 sentence) appears after every correct answer, from data, not generated.

**Difficulty levels**

| Level | Countries | Question types |
| --- | --- | --- |
| Easy | \~40 well-known countries | Flag → country (4 options) |
| Medium | \~100 countries | + Country → capital |
| Hard | All \~195 | + Tap the country on the map, + capital → country |

**Data model**

```js
/** @typedef {{ code: string, name: string, capital: string[], continent: string,
 *   flag: string, fact: string, level: 'easy'|'medium'|'hard', svgPathId: string }} Country */
/** @typedef {Record<string, { correct: number, explored: boolean }>} Progress  // by country code */
```

**Modules**

- `data/countries.json` — ISO 3166 alpha-2 codes; capitals and facts verified before release (a task for the human, flag it in the README).
- `assets/flags/*.svg` — local SVG flags (use an MIT-licensed set such as `flag-icons`). Do not rely on flag emoji: Windows does not render them.
- `assets/world.svg` — simplified public-domain world map (Natural Earth based) with one `<path id="IN">` per country.
- `logic/questionFactory.js` — builds questions by type with same-continent distractors.
- `logic/progress.js` — updates explored state and % per continent.
- `scenes/MapScene.js` — SVG map with pan/zoom (pointer drag + pinch + buttons), colours explored countries.

**Feedback:** correct = plane flies to the country, stamp "thunk", country fills with colour; wrong = correct country pulses with its name label.

**Edge cases**

- Countries with multiple capitals (South Africa, Bolivia) accept any listed capital; store `capital` as an array.
- Disputed territories: leave out of questions; keep the map neutral.
- Missing flag file → skip that country and log the code once.

**Acceptance criteria**

- [ ] Every country in JSON has a flag file and a map path (validation test)
- [ ] Distractors are from the same continent and never duplicate the answer
- [ ] Map tap works on small countries via enlarged hit areas
- [ ] Explored map and passport persist across reloads
- [ ] Pan/zoom works with touch, mouse wheel and +/− buttons

**India states and capitals** (a quiz of its own, opened from the hub)

- 10 questions, each about a different state, four choices; keys 1–4; states not yet learnt come first.
- Easy: capitals of 12 well-known states. Medium: all 28. Hard: all 28, also "… is the capital of which state?" (never
  Chandigarh, which two states share).
- A state is learnt after 2 right answers; the menu lists the learnt ones. Stars as for a trip, saved as `india-<level>`.
- No map of the states (borders are disputed); union territories are not asked about.
- [ ] A round is answered from the state data, both ways round on Hard, and never has two right choices (unit tests)
- [ ] Learnt states persist across reloads and the world quiz's progress and stars are untouched

**Stretch ideas:** "guess the country from its outline".

## Game 12 — Planet Hop (`planet-hop`)

The child first drags the planets into order from the Sun, then hops between them in a rocket to see how heavy they would feel and what each planet is like.

**Learning goal:** order of the planets, relative size and distance, gravity ("you'd feel lighter on Mars"), one key fact per planet.

**Game modes**

1. **Line them up:** 8 planets float scrambled; the child drags each into its orbit slot from the Sun outward. Wrong slot = the planet drifts back with a hint ("Mars is the 4th planet, the red one").
2. **Weigh-in:** the child enters their weight (or picks a toy: "a 20 kg dog") and hops planet to planet; a cartoon scale shows the felt weight.
3. **Planet quiz:** 10 questions ("Which planet has the biggest rings?", "Which is closest to the Sun?") with picture options.

**Screens:** Menu (3 modes) → Mode scene → Results (stars, "Space Cadet → Astronaut → Commander" badge).

**Gravity data (relative to Earth = 1.00, approximate)**

| Body | Gravity × Earth |
| --- | --- |
| Mercury | 0.38 |
| Venus | 0.91 |
| Earth | 1.00 |
| Moon (bonus) | 0.17 |
| Mars | 0.38 |
| Jupiter | 2.53 |
| Saturn | 1.07 |
| Uranus | 0.90 |
| Neptune | 1.14 |

Verify these values against the NASA Planetary Fact Sheet before release, and keep them in `data/planets.json`, never hard-coded.

**Rules & mechanics**

- Felt weight = entered weight × gravity factor, rounded to 1 decimal. Explain in kid language: "Your body is the same, but the planet pulls on you less/more".
- Weight input accepts 10–150 kg; it is never saved (privacy), only used in the session.
- Line-up stars: 0–1 wrong drops = 3, 2–3 = 2, more = 1. Quiz stars use the default accuracy rule.
- Sizes on screen are relative but clamped (Mercury min 24 px so it stays tappable); a toggle "Show real size" shows the true scale to make the point.

**Data model**

```js
/** @typedef {{ id: string, name: string, order: number, gravity: number, color: string,
 *   radiusKm: number, distanceAU: number, fact: string, img: string }} Planet */
/** @typedef {{ q: string, answerId: string, optionIds: string[] }} QuizItem */
```

**Modules**

- `logic/lineup.js` — `isCorrectSlot(planetId, slotIndex)`, `allPlaced(state)`.
- `logic/weight.js` — `feltWeight(kg, gravity)` with input validation (throws `GameError` on invalid input; the UI catches and shows a friendly message).
- `logic/quiz.js` — picks 10 questions from `data/quiz.json`, shuffles options.
- `ui/DragDrop.js` — shared module.
- `scenes/LineupScene.js`, `WeighScene.js`, `QuizScene.js` — one scene per mode.

**Feedback:** correct slot = planet locks into orbit and starts circling slowly; rocket hop = short whoosh animation; scale needle springs to the new value.

**Edge cases**

- Non-numeric or out-of-range weight shows "Please enter a number between 10 and 150".
- Pluto question: answer "dwarf planet" with a friendly fact rather than ignoring it.
- `prefers-reduced-motion` stops orbit animation.

**Acceptance criteria**

- [ ] Planet order and gravity come only from JSON (test checks 8 planets, orders 1–8)
- [ ] `feltWeight` unit-tested, including invalid input
- [ ] Weight is not written to storage
- [ ] Drag-and-drop works with touch, mouse and keyboard
- [ ] All three modes reachable and each ends on Results
- [ ] Each level has at least twenty quiz questions, so a round of ten is not the same ten every time (unit test), and a full round at every level can be played in the browser

**Jump height (built):** after each hop in the weigh-in an astronaut jumps with the same push everywhere, so the height and the time go as 1 / gravity. Marks show how high it goes on Earth (30 cm) and here, and a sentence says it in words ("... about 1.8 m"). "Jump again" repeats it; with less motion asked for the astronaut is held at the top.

**Build your own solar system (built):** a free play screen from the menu. The child picks a planet (or "Take away") and taps one of eight orbits; any planet may go in any orbit, more than once. Planets go round at the speed of their orbit (`yearDays` in `planets.json`), and a status line says how long the year is there and how warm it would be. No levels, stars or saving; flat only.

## Game 13 — Food Chain Builder (`food-chain-builder`)

The child draws arrows between living things in a habitat (grass → rabbit → fox) to build food chains and webs, then sees what happens when one species disappears.

**Learning goal:** producers, consumers (herbivore, carnivore, omnivore), energy flow direction, habitats, interdependence.

**Core loop:** a habitat loads (Forest, Ocean, Pond, Grassland, Desert, and the Indian habitats, Sundarbans and Western Ghats) with 3–8 organism cards → the child drags from one organism to another to draw an arrow meaning "is eaten by" → taps Check → correct arrows turn green, wrong ones turn red with a reason → when all required links are present the chain "comes alive" (animation) → next habitat.

**Screens:** Habitat select → Builder (scene background, organism cards, arrow layer, Check, Eraser, Info button per card) → "What if?" challenge (Hard) → Results (stars, organisms learned).

**Rules & mechanics**

- Arrow direction follows energy flow: from food to eater (grass → rabbit). The info panel explains this before the first level.
- Each habitat lists required links and allowed links; extra correct links are fine, wrong links are marked.
- Wrong arrow message comes from data ("A rabbit doesn't eat a fox — check the arrow direction!" when reversed; "Frogs don't eat grass" when invalid).
- "What if?" (Hard): one organism is removed; the child predicts which others go up or down in number by tapping ↑ / ↓ on each card. Answers come from data, with simple 1-step rules.
- Stars: first Check with no wrong arrows = 3, ≤ 2 wrong = 2, otherwise 1.

**Difficulty levels**

| Level | Organisms | Structure | Extra |
| --- | --- | --- | --- |
| Easy | 3–4 | Single chain | Card labels show role (Producer / Herbivore) |
| Medium | 5–6 | Two chains sharing an organism | Roles hidden |
| Hard | 7–8 | Food web | "What if?" challenge |

**Data model**

```js
/** @typedef {{ id: string, name: string, role: 'producer'|'herbivore'|'carnivore'|'omnivore'|'decomposer',
 *   img: string, fact: string }} Organism */
/** @typedef {{ from: string, to: string }} Link  // from = food, to = eater */
/** @typedef {{ id: string, name: string, level: string, organisms: string[], required: Link[],
 *   allowed: Link[], whatIf?: { removed: string, effects: Record<string, 'up'|'down'|'same'> } }} Habitat */
```

**Modules**

- `data/organisms.json`, `data/habitats.json` — content reviewed for accuracy (flag for human review in README).
- `logic/linkChecker.js` — `check(userLinks, habitat)` returns `{ correct, wrong: [{ link, reason: 'reversed'|'invalid' }], missing }`.
- `logic/whatIf.js` — scores predictions against `effects`.
- `ui/ArrowLayer.js` — SVG overlay; pointer-drag draws a live line; drop on a card creates a link; tap an arrow + Eraser removes it.
- `scenes/BuilderScene.js` — card layout positions from habitat data.
- `ui/fitNames.js` — a card is a fixed size and names differ ("Fig tree", "Mudskipper"), so each name is measured in the browser and shrunk, never below 70%, until its longest word fits; the engine's `utils/fitText.js` (`fitScale`) is the arithmetic and `ui/fitText.js` (`fitTexts`) the measuring, shared with other games; `fitCardNames` runs on every layout.

**Feedback:** green arrows animate a flowing dot (energy moving); red arrows wiggle with a short reason; completed web plays a habitat ambient sound.

**Edge cases**

- Self-links and duplicate links are rejected silently.
- A long name is shrunk to fit its card, never broken in the middle of a word ("Mudskippe" / "r"); if the browser cannot measure text the problem is logged and the names stay as the stylesheet draws them.
- Arrow dropped on empty space is cancelled.
- Keyboard: select a source card with Enter, then a target card with Enter to create a link; Delete removes the focused arrow.

**Acceptance criteria**

- [ ] `linkChecker` unit-tested for correct, reversed, invalid, missing and duplicate links
- [ ] Every habitat's required links reference organisms in that habitat (data validation test)
- [ ] Arrows can be drawn and erased with touch, mouse and keyboard
- [ ] "What if?" works on Hard habitats
- [ ] Each card's Info shows role and fact
- [ ] No word on a card is broken in the middle, in any habitat, on a desktop, a phone or a small phone (browser check)
- [ ] The Sundarbans and the Western Ghats have an Easy, Medium and Hard habitat each, and every habitat of every place can be solved in the browser
- [ ] No step of a food chain has more living things than fit across a phone (data validation test)

**Clean-up crew bonus (built):** after a habitat, "Close the loop": the child taps, in order, the steps of one of its food chains and what follows (the top animal dies, decomposers break it down, the goodness returns to the ground, plants grow). Each place names two decomposers in `data/cleanup.json`. No stars.

(Done: the Indian habitats pack, Sundarbans and Western Ghats, 6 more puzzles and 14 more living things.)

## Game 14 — Plant Grower (`plant-grower`)

The child grows a plant from seed to flower over 7 in-game days by balancing water, sunlight and soil nutrients; too much or too little of anything makes it droop.

**Learning goal:** what plants need to grow, life cycle (seed → sprout → plant → flower → seed), cause and effect, and that "more" is not always better.

**Core loop:** pick a seed (sunflower, cactus, tomato, rice) → each day the child sets 3 sliders (Water, Sunlight, Fertiliser: 0–10) → taps "Next day" → the simulation updates health and growth → the plant animates its new stage with a status bubble ("I'm thirsty!") → after 7 days: flower + seeds if healthy.

**Screens:** Seed picker → Garden (pot with plant, 3 sliders, day counter, health meter, "Next day") → Day summary card (what changed and why) → Results (stars, plant journal with a drawing per day).

**Simulation rules (pure, deterministic)**

- Each plant type has an ideal range per need, e.g. sunflower water 5–7, cactus water 1–2, rice water 8–10.
- Daily need score = 1 if the slider is inside the ideal range, 0.5 if within 2 of it, 0 otherwise.
- Health (0–100) changes by: +10 × (sum of need scores − 2), clamped to 0–100. Start at 70.
- Growth stage advances when health ≥ 60 at the end of a day; stays if 30–59; plant wilts (visual) if < 30 but can recover.
- After day 7: health ≥ 80 = 3 stars, ≥ 60 = 2, otherwise 1. A plant never "dies"; at worst it says "Let's try again".
- Weather events (Medium+): a rainy day adds +3 water automatically; a cloudy day caps sunlight at 4. Shown in the morning so the child can adjust.

**Difficulty levels**

| Level | Seeds | Weather | Feedback detail |
| --- | --- | --- | --- |
| Easy | Sunflower | None | Ideal range marked on sliders |
| Medium | + Tomato, Cactus | Rain / cloud events | Hint bubble only |
| Hard | + Rice | Events + heat wave (needs more water) | No hints; journal explains after |

**Data model**

```js
/** @typedef {{ id: string, name: string, ideal: { water: [number, number],
 *   sun: [number, number], food: [number, number] }, stages: string[], fact: string }} PlantType */
/** @typedef {{ day: number, health: number, stage: number, history: DayLog[] }} PlantState */
/** @typedef {{ day: number, inputs: { water: number, sun: number, food: number },
 *   weather: string, healthChange: number, message: string }} DayLog */
```

**Modules**

- `data/plants.json` — plant types, ranges, stage images.
- `logic/simulation.js` — `nextDay(state, inputs, plantType, weather)` returns a new state + `DayLog`. Document the formula in comments.
- `logic/weather.js` — seeded weather for the 7 days.
- `logic/messages.js` — maps the worst-scoring need to a kid-friendly message.
- `scenes/GardenScene.js` — SVG plant with CSS transitions between stages; sliders are native `<input type="range">` styled large.

**Feedback:** happy plant sways and smiles; thirsty plant droops with a water-drop thought bubble; over-watered shows a puddle; too much sun shows a sweat drop.

**Edge cases**

- Health is always clamped 0–100.
- Sliders keep yesterday's values by default so the child adjusts instead of resetting.
- Same seed + same inputs always give the same result (deterministic for tests).

**Acceptance criteria**

- [ ] `nextDay` unit-tested for in-range, near-range, out-of-range and clamping
- [ ] Each plant type can reach 3 stars with ideal inputs (test)
- [ ] Weather is shown before the child sets sliders
- [ ] Journal shows one entry per day with the reason for change
- [ ] Sliders operable by keyboard (arrow keys) and touch

**Garden of three (built):** at Medium and Hard, "Grow three at once": the level's three newest plants share one sky; each keeps its own sliders; the garden's stars are the weakest plant's. Flat only. `logic/trio.js`.

**How plants make food (built):** from the menu, five steps add water, carbon dioxide, sunlight, sugar and oxygen to a picture of a plant, one sentence each, ending with the whole in one line. Still with less motion.

## Game 15 — Simon Says: Colours & Sounds (`simon-says`)

Four coloured pads light up and play notes in a growing sequence; the child repeats it, and each success adds one more step.

**Learning goal:** working memory, attention, auditory and visual sequencing, and basic music (the pads are notes of a scale).

**Core loop:** the game plays a sequence of length *n* (starting at 3) → input unlocks → the child taps the pads in order → correct full sequence = *n* + 1 and a new note is added → a wrong tap replays the sequence once ("Listen again!") → a second wrong tap ends the round, and the score is the longest sequence completed.

**Screens:** Menu (mode + level) → Play (4 large pads in a circle or 2 × 2, centre display with current length, Replay button) → Results (longest sequence, personal best, stars).

**Rules & mechanics**

- Pads: Red = C4, Blue = E4, Green = G4, Yellow = C5 (a major chord, so any sequence sounds pleasant).
- Each pad also has a unique shape (circle, square, triangle, star) and a number 1–4 for colour-blind players and keyboard play.
- Playback timing: note on 500 ms + gap 150 ms on Easy; speeds up 5% every 3 rounds, down to 250 ms min.
- Input timeout: 5 s between taps on Easy/Medium, 3 s on Hard. A timeout counts as a wrong tap.
- Replay button (1 per round) plays the sequence again without penalty.
- Stars by longest sequence: Easy 8+ / 5+ / any; Medium 10+ / 7+ / any; Hard 12+ / 9+ / any.

**Modes**

| Mode | Description |
| --- | --- |
| Classic | Sequence grows by one each round |
| Reverse (Hard) | Repeat the sequence backwards |
| Music Maker | Free play: tap pads to compose, record up to 16 notes, play back (no score) |
| Learn a song | "Twinkle, Twinkle" a line at a time on the pads as a scale (C D E F G A); no score (below) |

**Difficulty levels**

| Level | Start length | Pads | Note duration |
| --- | --- | --- | --- |
| Easy | 3 | 4 | 500 ms |
| Medium | 4 | 4 | 400 ms |
| Hard | 4 | 6 (adds Purple = A4, Orange = D5) | 350 ms, Reverse mode unlocked |

**Data model**

```js
/** @typedef {{ id: number, color: string, shape: string, freqHz: number, key: string }} Pad */
/** @typedef {{ sequence: number[], inputIndex: number, phase: 'playing'|'input'|'retry'|'over',
 *   lives: number, best: number }} SimonState */
```

**Modules**

- `logic/simonState.js` — pure state machine: `start()`, `addStep(rng)`, `press(padId)` returns `'ok'|'roundComplete'|'retry'|'gameOver'`.
- `services/AudioService.js` (engine) — add a `playTone(freqHz, ms)` method using an `OscillatorNode` with a short attack/release envelope to avoid clicks.
- `logic/sequencePlayer.js` — async playback with `await sleep(ms)`; cancellable via `AbortController` when the player leaves the scene.
- `scenes/SimonScene.js` — pads as large DOM buttons; lit state via CSS class.

**Feedback:** each pad flashes bright and plays its note; round complete = rising arpeggio; retry = soft "hmm" tone and the centre says "Listen again!".

**Edge cases**

- Input is blocked during playback; taps are ignored, not queued.
- Browsers need a user gesture before audio: start the `AudioContext` on the Start button tap.
- Muted mode still works with visuals only.
- Leaving the scene mid-playback cancels timers (no sounds after exit).

**Acceptance criteria**

- [ ] State machine unit-tested: correct input, wrong once, wrong twice, timeout, reverse mode
- [ ] Notes play without clicks on Chrome and Safari (iPad)
- [ ] Keyboard 1–4 (1–6 on Hard) plays pads
- [ ] Personal best persists
- [ ] Playback stops cleanly when leaving the game

**Learn a song (built):** "Twinkle, Twinkle, Little Star" on six pads tuned C D E F G A. Each of the six lines is played to the child, who plays it back; a wrong note costs nothing. The level sets the speed and the help: Easy rings the next pad, Medium shows the note cards, Hard is from memory (the ring appears after a wrong note). After the last line the whole song plays.

**Stretch ideas:** an animal sounds pack. (Done: the song-learning mode, above.)

## Game 16 — Spot the Difference (`spot-the-difference`)

Two scenes sit side by side and the child taps the differences. Scenes are built from SVG objects, and the differences are generated by code, so there are endless puzzles and no hand-drawn image pairs are needed.

**Learning goal:** visual attention, observation, and vocabulary for describing changes (colour, size, missing, flipped, moved).

**Core loop:** a scene pair loads → the child taps a spot on either picture → a hit circles the difference on both pictures and names it ("The bird changed colour") → a miss shows a small ✖ and costs 3 s from the timer bonus → find all differences to finish → 5 scenes per round.

**Screens:** Menu (theme + level) → Play (two canvases/SVGs side by side in landscape, stacked in portrait; found counter; Hint; timer) → Results (stars, time, difference types found).

**How scenes and differences are generated**

- A theme (Park, Kitchen, Beach, Classroom, Space) defines a background and a pool of 20–30 object templates (tree, bird, cup, cloud) drawn as SVG `<g>` groups.
- `sceneBuilder` places 12–18 objects at non-overlapping positions (seeded RNG).
- `differenceMaker` picks *k* objects and applies one mutation each: `recolor`, `remove`, `add`, `resize` (±30%), `flip`, `move` (≥40 px), or `rotate` (≥25°).
- Each difference stores its bounding box; the hit area is that box + 16 px padding (and at least 48 × 48 px).
- Mutations must be clearly visible: recolor picks a hue at least 90° away and different in lightness; tiny objects (< 30 px) are not used.

**Rules & mechanics**

- Tap either picture; hit testing uses the same coordinates on both.
- Hint (2 per round): a soft spotlight pulses over the region of one unfound difference.
- Stars per scene: found all with ≤ 1 miss and under target time = 3; ≤ 3 misses = 2; otherwise 1.
- A cooldown of 300 ms after a miss stops random spam-tapping from finding things.

**Difficulty levels**

| Level | Differences | Objects in scene | Mutations used | Target time |
| --- | --- | --- | --- | --- |
| Easy | 3 | 12 | recolor, remove, add | 60 s |
| Medium | 5 | 15 | + resize, flip | 90 s |
| Hard | 7 | 18 | + move, rotate, subtle recolor | 120 s |

**Data model**

```js
/** @typedef {{ id: string, template: string, x: number, y: number, scale: number,
 *   color: string, flip: boolean, rotation: number }} SceneObject */
/** @typedef {{ objectId: string, type: 'recolor'|'remove'|'add'|'resize'|'flip'|'move'|'rotate',
 *   box: { x: number, y: number, w: number, h: number }, label: string, found: boolean }} Difference */
/** @typedef {{ left: SceneObject[], right: SceneObject[], differences: Difference[] }} PuzzlePair */
```

**Modules**

- `data/themes/*.json` — background + object template list per theme; `assets/objects/*.svg` templates.
- `logic/sceneBuilder.js` — non-overlapping placement (rejection sampling with a max-attempts guard that throws `GameError`).
- `logic/mutations/*.js` — one file per mutation type, each `{ type, canApply(obj), apply(obj, rng) }` (Open/Closed: add mutations without touching others).
- `logic/differenceMaker.js` — chooses objects and mutations for the level; difference boxes never overlap.
- `logic/hitTest.js` — `findDifferenceAt(point, differences)`.
- `scenes/SpotScene.js` — renders both sides from data with the same renderer.

**Feedback:** hit = circle draws itself on both pictures + "ding" + label text; miss = small ✖ fades out; all found = confetti and both pictures do a little bounce.

**Edge cases**

- Both pictures scale together on resize; hit areas use scene coordinates, not screen pixels.
- A difference already found cannot be counted twice.
- If placement fails (too crowded), regenerate with a new seed; after 3 failures show the error screen and log the theme.

**Acceptance criteria**

- [ ] Generated pairs always have exactly *k* non-overlapping, visible differences (tested over 500 seeds per level)
- [ ] Each mutation type unit-tested
- [ ] Tapping either picture works; hit areas are at least 48 × 48 px
- [ ] Same seed produces the same puzzle (daily puzzle support)
- [ ] Keyboard: a movable crosshair (arrow keys) and Enter to tap

**Make one for a friend (built):** the child changes things in a picture of a place (tap a thing, or move between things with the arrow keys, then choose new colour, take away, change size, flip, move, turn, or add a thing), 1 to 7 changes that stay as far apart as in a generated puzzle. A handover screen keeps how it was made out of sight, the friend plays that one pair like any picture, and the result shows their time and misses with a "Make one back" button. Nothing about it is saved.

**Today's puzzle (built):** under the level picker, a card starts a round of five pictures (the mix of places) made from the device's date and the level, so everyone who plays that day at that level gets the same ones, with no server. The best stars of the day are kept in the save (`extra.daily: { day: 'YYYY-MM-DD', stars: { [level]: 1–3 } }`), the menu says when today's is done, and the round also counts as a round of the mix. A new day starts again.

**Stretch ideas:** none left: the daily puzzle and making a puzzle for a friend are both done, above.

## Games added after the original 16

Three games were added after the original 16-game spec above; each is documented in its own `README.md` so the details stay in one place:

- **Table Tower (`table-tower`)** — Times tables from 1 to 30, built as a tower where each floor uses mental splitting, a ladder, a timed challenge and spaced revision (2D and 3D). See [`src/games/table-tower/README.md`](../src/games/table-tower/README.md).
- **Matra Mixer (`matra-mixer`)** — Devanagari syllables (बाराखडी / बारहखड़ी and चौदाखडी) in Hindi or Marathi, with a chart, matra station, Build the sound, Bubble pop and Read words. See [`src/games/matra-mixer/README.md`](../src/games/matra-mixer/README.md).
- **Trace Trail (`trace-trail`)** — Guided stroke-order tracing for pre-writing strokes, numbers, English letters, Devanagari letters and short words, with printable worksheets. See [`src/games/trace-trail/README.md`](../src/games/trace-trail/README.md).
