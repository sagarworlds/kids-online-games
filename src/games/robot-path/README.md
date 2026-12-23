# Robot Path (`robot-path`)

The child plans a robot's route with command blocks, presses **Run**, and watches the robot follow
the plan to the battery: a first taste of programming.

**Learning goal:** sequencing, debugging, directions (left and right *relative to the way the robot
faces*), loops, functions, conditions and planning ahead.

## How to play

1. Pick a level on the map. Level *n* opens when level *n − 1* has at least one star.
2. Tap blocks in the palette to add them to your program. Drag a block by its grip (⠿) to move it,
   or use ◀ ▶ to reorder and ✖ to remove it.
3. **Run** plays the program at one block every 400 ms. **Step** runs one block at a time (and **Run**
   carries on from there). **Reset** stops and returns the robot to the start; **Clear** empties the program.
4. A wall or the edge of the board stops the robot ("Robot hit a wall at step 4") and the block that
   caused it turns red with "✖ Stopped here". After two failed runs you get a hint.
5. In the Cave world, **If wall ahead** runs the blocks inside it only when the robot could not drive on
   (a rock, or the edge of the board). The robot looks first: the side it looks at gets a solid red line
   (wall) or a dashed green one (clear), and stepping by hand also says "Wall ahead: yes" or "no".
   Looking is a step of its own, played at double speed.

## Make a level

**✏️ Make a level** on the level map opens a board of 5 × 5 or 6 × 6 squares, in the look of any world the child may play
(a grown-up's difficulty lock applies). Choose Rock, Gem, Robot, Battery or Eraser, then tap a square, or move with the
arrow keys and press Enter. A rock or a gem tapped again is taken off; the robot tapped again turns. There can be five
gems. A level with gems gets the Pick gem block, whichever world it is in.

The board is checked after every change: **Try it** and **Give it to a friend** work only when the robot can reach the
battery and every gem in at most 20 blocks, and otherwise a sentence says what to change.

- **Try it** opens the puzzle for the level, in 2D or 3D, with **Back to my level**. Solving it goes back to the board and
  says how many blocks were used.
- **Give it to a friend** shows a "pass it on" screen, then the puzzle. The friend gets stars as on a numbered level, but
  nothing is saved, so saved stars cannot come from a level a child made.
- The board is **remembered** on this device. **Save to a file** and **Open a file** keep it, or move it to another
  device, as `robot-path-level.json`:

```json
{ "app": "kids-learning-games", "kind": "robot-path-level", "version": 1, "world": 1, "size": 5,
  "map": ["....G", ".#...", ".....", ".....", "^...."] }
```

The map uses the characters of `data/levels.json` (below). A file is checked like the levels themselves before it is used;
anything else is refused and the board stays as it was.

**Par** is the shortest way with plain blocks (Forward, Turn left, Turn right, Pick gem), found by a search, so three
stars are always possible; Repeat, If and Function F can only make a program shorter. The level allows four blocks more
than par, at least 8 and at most 20.

## 3D view

On a device that can do WebGL 2 the puzzle opens in 3D by default. A **3D view / 2D view** button on the level map, and
inside every 3D puzzle, switches and remembers the choice (the blocks you have built come with you). The rules, the
blocks, running, stepping, hints, stars and saved progress are the same code as 2D, so the same play earns the same stars;
only the board changes.

- **The board** is the same grid, rocks, battery, gems and robot, seen at an angle. One finger or the mouse turns it, two
  fingers or the wheel zoom, the arrow keys and + / − do both while the picture has focus, and **Whole board** glides back.
- **The robot walks** to the next square, **turns on the spot** (right is clockwise seen from above), **leans into a rock
  or the edge and bounces back** (the block that caused it still turns red with "✖ Stopped here"), **hops to pick up a
  gem**, and dances when it reaches the battery. The nose and eyes show which way it faces.
- **Robot's view** puts the camera behind the robot, looking the way it looks, and carries it along. Then a *turn left*
  bends the picture to the left and a *turn right* to the right: the point of the game, since left and right in a program
  are the robot's own, whichever way the board is turned. Switch it off to get your map view back.
- **On a phone** the picture is at least 46% of the height with the run buttons pinned at the top of the controls, and the
  blocks scroll below them (beside the picture in landscape). Every button is at least 48 px. With "less motion" turned on
  the robot is simply where each step leaves it, the camera cuts instead of gliding, and nothing spins.
- **If 3D cannot run** (no WebGL 2, the 3D file failing to load, the scene failing to start, or the graphics being lost
  mid-puzzle) the 2D puzzle opens with no error screen, with your blocks. That only lasts for the visit; it does not change
  the saved choice.

## Worlds and blocks

| World | Levels | Board | New blocks |
| --- | --- | --- | --- |
| 1 Garden | 1–10 | 5 × 5 | Forward, Turn left, Turn right |
| 2 Factory | 11–20 | 6 × 6 | Repeat ×2–9 (can be nested) |
| 3 Space | 21–30 | 7 × 7 | Pick gem, and **Function F** (build it once, call it with *Call F*) |
| 4 Cave | 31–40 | 8 × 8 | **If wall ahead** (can hold any blocks, another If too), with the moves and Repeat |

The grown-up difficulty lock maps onto the worlds: Easy = World 1, Medium = World 2, Hard = Worlds 3
and 4, and the first level of the locked worlds is always open.

In the Cave world the shortest programs are often neat rules that work at every corner, such as
"turn left, and while there is a wall, turn right" (keeping a hand on the wall). A child does not need
to find them: each level allows a few blocks more than par.

## Stars

Reached the battery = 1, used at most **par** blocks = +1, collected every gem = +1. "Every gem" is
automatically met on levels with no gems (Worlds 1, 2 and 4), so there a solved level earns 2 stars and
a solution within par earns 3. This reading of the spec is flagged in the pull request.

"Blocks used" counts every block you place: nested blocks and the body of Function F included.

## Data: `data/levels.json`

Levels are hand-editable ASCII maps, validated on load (the error names the file and the field):

```
"map": ["..#.G", "....#", "...#.", ".#...", ".#..^"]
```

`.` empty · `#` rock · `*` gem · `G` battery · `^ > v <` the robot's start square and which way it faces.
Rows run top to bottom. Each level also has `par`, `maxBlocks` (the number of slots shown), a `title` and a `tip`.
Gems are only allowed in worlds that have the Pick gem block.

## File map

```
index.html, main.js, style.css   Page, composition root (loads and validates levels, builds `routes`), styles
data/levels.json                 4 worlds, 40 levels
logic/                           Pure rules, no DOM (all unit-tested)
  draft.js                       A board being made: putting things on it, turning the robot, changing its size
  solve.js                       Whether a made level can be solved, and in how few blocks
  madeLevel.js                   A made board as a level, and to and from its JSON file (everything read is checked)
  interpreter.js                 execute() walks the program as the robot goes (200-step cap) and returns a frame trace;
                                 compile() flattens Repeat and Function F for programs without If
  program.js                     Add / remove / move / set-repeat on the program, block limit, "F cannot call itself"
  levels.js                      Parses and validates levels.json
  scoring.js, progress.js        Stars and which levels are open
  messages.js                    Run messages and hints
  board3d.js                     3D geometry: where squares are, which way the robot faces and turns, what each step looks
                                 like, the robot's-view camera (unit-tested)
scenes/                          MapScene (level map), PuzzleScene (board + editor + playback), CompleteScene,
                                 EditorScene (make a level), HandoverScene, FriendDoneScene
ui/BoardView.js                  SVG board: tiles, rocks, battery, gems, the robot
ui/LevelGrid.js                  The board being made: the SVG board with a button over each square
ui/ResultParts.js                Stars and checklist, shared by the two result screens
ui/ProgramEditor.js              Palette, program strips, drag and drop, keyboard buttons
three/                           The 3D view, loaded with import() only when a puzzle opens in 3D (the 2D game and the
                                 home page never download three.js): Puzzle3DScene (the puzzle scene with a 3D board and
                                 layout), BoardView3D (the board and its camera), boardModels (rocks, battery, gem, robot),
                                 boardTheme (the world colours)
```

Tests are in `tests/robot-path/`. `solver.js` (BFS, and the smallest-program search) and `solutions.js` (a reference
program for every level in Worlds 2 to 4) live there, not in the shipped game, so the answers are not downloaded by the
browser. The browser checks for the Cave world are in `e2e/specs/robot-path-cave.e2e.mjs`, and those for making a level
in `e2e/specs/robot-editor.e2e.mjs`.

## What the tests guarantee

- The 3D geometry (`tests/robot-path/board3d.test.js`): a right turn is clockwise seen from above and a left turn anticlockwise
  from every heading, the robot never turns the long way round, the robot's-view camera sits behind the robot for every
  heading, and playing every level's reference solution step by step ends where the rules say.
- Every level can be reached (BFS) and is solvable within `maxBlocks`.
- In World 1, `par` is the exact shortest route.
- In World 4, no program without `If wall ahead` fits in `maxBlocks`, and no program smaller than `par` finishes a
  level. The search keeps one program per distinct effect on the board, so it is exhaustive without trying every program.
- Every reference solution runs in the real interpreter and earns 3 stars.
- Levels meant to need a Repeat (World 2) or Repeat / Function F (levels 22–30) really do: a plain program
  that collects every gem would not fit in `maxBlocks`.
- Made levels (`tests/robot-path/made.test.js`): the search for the shortest way agrees with the test solver on all 40
  shipped levels, a made level can be finished by the real interpreter within par, and a file that is not a level is
  refused.

## Notes

- The board is SVG, not canvas: it stays sharp at any size and the robot moves and turns with CSS transitions.
  The robot's "nose" triangle shows which way it faces, so direction never depends on colour.
- A run that will hit the 200-step cap fast-forwards after the first 10 blocks, instead of making the child wait 80 s.
- Buttons that cannot act right now because the program is full, or because F cannot call itself, stay tappable and
  explain why; only the run-time lock is a true `disabled`.
- With `prefers-reduced-motion` the robot jumps from square to square and the dance and bump animations are off.

## Stretch ideas

None left: the level editor that saves to JSON is built ("Make a level", above).
