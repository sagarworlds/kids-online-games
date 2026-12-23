# Handoff: where the work stands and what to do next

Written 2026-12-23 by the cloud Claude session that built most of this site, for whoever picks it up next (another Claude, or a person). It is
a working note, not part of the product: **update it when the state below changes, or delete it once nobody needs it.** It replaces the note of
2026-11-26.

Read first: `README.md`, `docs/SPEC.md` (rules, the original 16 games plus pointers to the other 3 READMEs, the 3D layer, accessibility),
`e2e/README.md` (the browser suite).

## 1. The project in one paragraph

"Kids Learning Games": a static site (vanilla ES2022 modules, no frameworks, no bundler, no CDNs, three.js vendored under `src/vendor/three/`)
with 19 games for ages 8 to 10 (12 of them also have a 3D version), Easy / Medium / Hard, tap targets of at least 48px and a strict same-origin
Content-Security-Policy. Repository `sagarworlds/kids-online-games`. The engine is in `src/engine/`, the home page in `src/hub/`, each game in
`src/games/<slug>/` with pure rules in `logic/` and tests in `tests/<slug>/`. Progress lives in the browser's localStorage (`RewardService`),
never on a server. It is deployed on Render, and `render.yaml` asks for a deploy on every commit to `main`. The cloud session did not check the
live site.

## 2. State right now

`main` was `f22ad46` (the merge of PR #113) when this was written. Every pull request is merged, none is open, and CI on that commit is green.
There are 1473 unit tests. CI runs them and the build ("Test and build"), then the browser suite in two halves side by side (10 and 15 minutes
on the last run); "Browser tests" reports both halves as one result.

Built since the last note (#65 to #113): Shop Keeper Sale day and shopper; Pizza Fractions "cut it yourself" and sharing problems; Number Ninja
boss star, daily challenge and practice of missed sums; India's states and capitals; Sentence Train "Fix the sentence"; Pattern Detective 3 x 3
grids and "Make your own pattern"; Lights Out "Lights On" and "Criss-cross"; racing car colours and two players; Hindi–English Match topics,
English ↔ pictures and look-alike groups; a Hindi word pack in Word Builder; Robot Path "If wall ahead", World 4 and a level editor; Planet Hop
jump heights and a solar system builder; the Food Chain clean-up crew; Plant Grower's garden of three and "How plants make food"; Simon Says
"Learn a song"; Spot the Difference "Make one for a friend"; and many layout fixes for sideways phones and 320px screens.

## 3. What to do next

Nothing is half-done on GitHub. What is left needs the owner's decision first.

1. **Spot the Difference "Today's puzzle"** (a puzzle seeded by the date). A start on it was lost before it was committed, when the cloud
   container was replaced. Ask the owner before building it again.
2. **The other stretch ideas in `docs/SPEC.md` that are not built:** a "make any word" mode in Word Builder (needs a dictionary list), a Tamil
   option in Hindi–English Match, a Hindi sentence pack in Sentence Train, "guess the country from its outline" in Flag Quest and an animal
   sounds pack in Simon Says.
3. **Hindi UI strings were deliberately not started.** The interface is English (the games teach Hindi and Marathi words). Translating it is a
   scope decision for the owner (every string, 19 games and the hub) and needs a native speaker's review: do not start it without asking.
4. **Deliberately not built:** the wrap-round cube for Lights Out and the cylinder for Pattern Detective. Their READMEs say why.

## 4. Content a person must check before children rely on it

The game READMEs hold the details, mostly under "Needs a human check": Flag & Capital Quest (above all the Indian capitals, Andhra Pradesh
first), Food Chain Builder, Hindi–English Match (every Hindi and Marathi spelling, and the pictures), Matra Mixer, Planet Hop, Plant Grower,
Spot the Difference, Table Tower, Trace Trail and Word Builder Bubbles. Also listen to Simon Says' "Learn a song": the tunes are generated tones
that nobody in a cloud session can hear.

## 5. How to run things, and what cost the most time

```bash
npm test                                   # unit tests, repository root, nothing to install (Node 20 or newer)

cd e2e
npm ci && npx playwright install chromium  # once
npm test                                   # builds dist/ and runs every browser check
npm test -- a11y                           # only spec files whose name contains "a11y"
E2E_GAMES=hindi-english-match npm test -- match-cards   # one game, one spec
E2E_SKIP_BUILD=1 npm test -- a11y          # reuse dist/ that is already built
E2E_RETRIES=1 npm test                     # a failed check gets one more go with fresh state (CI does this)
E2E_CHROMIUM_ARGS=--font-render-hinting=full npm test -- match-cards   # draw text as CI does (see below)
E2E_ROOT=dist-mut npm test -- match-cards  # test another build folder (a copy you changed, see below)
```

The browser checks drive Chromium with software WebGL, serve `dist/` with the production headers read from `render.yaml`, use a fresh browser
context per check, and fail on any unexpected console error, warning, page error, failed request or 4xx/5xx. A failed check keeps a screenshot
and the page's log in `e2e/artifacts/` (ignored by git; CI uploads it).

- **Prove every new check can fail.** Build, copy `dist` to `dist-mut`, break one thing in the copy, run the check with `E2E_ROOT=dist-mut`, delete
  `dist-mut` (it is not git-ignored: never commit it). Do it for each way the behaviour could break; this found a hole in a check more than once.
- **The CI machine draws text differently from most machines, and a check of text widths must be run both ways.** It draws DejaVu Sans where a
  laptop has Inter or similar, and it draws with hinting, which rounds every glyph's width to whole pixels, so a word's width is not in
  proportion to its font size (a word 83px at 25px is 67px at 19.6px). Reproduce CI with `E2E_CHROMIUM_ARGS=--font-render-hinting=full` and a
  copy of the build whose `--font` in `src/engine/ui/ui.css` is `'DejaVu Sans', sans-serif`. The shared fit (`src/engine/ui/fitText.js`)
  measures again at the size it picks for that reason.
- **Check new screens at 320 x 568 and 568 x 320.** That is where the late layout bugs were: names split in the middle or spilling out of their
  buttons. A closed `<select>` cuts its text off without anything to measure, so compare it with a copy left to size itself
  (`e2e/specs/hub.e2e.mjs`).
- **Canvas `measureText` does not know an element's `lang`**: the same Devanagari word is wider in Marathi than in Hindi. Measure text in a
  hidden copy of the element in the page (as `fitTexts` does), with `width: max-content` (a box sized "to fit" is held to the room it has).
- **axe only judges what shows inside a page's frame.** `problemsOnScreen` (`e2e/support/a11y.mjs`) makes the window 3600px tall while it runs.
  A name has to contain the words written on a button, in order (WCAG 2.5.3); axe counts every text node in the button, including ones in
  `aria-hidden` children, so a decoration that is text (a tag, a "?", a picture) belongs in CSS `content` instead.
- **Playwright will not click an element that has `aria-disabled="true"`**; use `click({ force: true })` when a test means to prove a tap does
  nothing. Practice in Hindi–English Match lasts five seconds, so a check that needs every card face up reads everything in one call first
  (`faces()` in `e2e/support/matchBoard.mjs`).
- **Two open PRs often touch neighbouring rows of the table in `e2e/README.md`.** When that conflicts, merge `main` into the branch and keep
  both rows.

## 6. Working rules (the owner's, as they were given)

- **Branch first.** Before any change create a branch from `main`: `SP/feature/<slug>` (fixes: `SP/bugfix/<slug>`; docs: `SP/docs/<slug>`).
- **No `Co-Authored-By` trailer on any commit, ever.** The owner's explicit rule; it overrides any attribution your tool offers to add.
  Check with `git log -1 --format=%B | grep -ci co-authored` (must print 0). Commits are authored by the owner's git identity as configured on the
  machine. (The `Claude-Session:` trailer on my commits was added by my cloud environment; yours is optional.)
- **Code:** SOLID; no silent failures (catch specific errors, log them with context through `logError`, throw `GameError` with a `code` and
  `context`); readable over clever; small, pure functions where possible; JSDoc on every public class and function; comments explain the why,
  not the what. Pure rules live in `logic/` and never touch the DOM, timers or `Math.random`.
- **Pull requests** follow `.github/pull_request_template.md` (Summary, Game / area, Definition of done, Notes for reviewers). Every PR needs
  unit tests for new logic and a browser check for new behaviour, and proof that the check can fail.
- **Merging.** Merge only when every CI job is green on the PR's current head, with the **merge commit** method (never squash, never rebase),
  without typing a custom commit title or message, and pass the head sha you checked so a push in between is refused. Afterwards verify:
  `git fetch origin main`, `git merge-base --is-ancestor <PR head sha> origin/main`, the merge commit's parents, and the co-author check above.
  Never push to `main`. Never weaken a test or the workflow to get green.
- **The owner's standing instruction to me**, in their own words: "go with flow. implement all feature one by one. Don't wait me to say yes or
  no or merge pr. develop->pr->CI green then merge (keep agent for this so main thread start next work)->next tsk". That was said to me, not to
  you: **confirm with the owner that it applies to your session before you merge anything on your own.** Until then, open the PR and say it is
  ready.
