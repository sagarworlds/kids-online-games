// Test-only solvers, never shipped with the game.
// - `shortestCommands` / `shortestCollectingLength`: breadth-first search over (x, y, facing) using forward / left / right.
//   Used to prove a level can be reached at all, and to give the exact par for levels without loops (World 1), where the
//   shortest command list IS the smallest program.
// - `smallestProgram`: the smallest program with Repeat and "If wall ahead" (World 4).
import { turn, DIRS } from '../../src/games/robot-path/logic/interpreter.js';

const DELTA = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };

/**
 * @param {import('../../src/games/robot-path/logic/levels.js').Level} level
 * @returns {('forward'|'left'|'right')[]|null} The shortest list of commands that ends on the goal, or null.
 */
export function shortestCommands(level) {
  const [cols, rows] = level.size;
  const walls = new Set(level.walls.map(([x, y]) => `${x},${y}`));
  const key = (x, y, d) => `${x},${y},${d}`;
  const start = level.start;
  const queue = [{ x: start.x, y: start.y, dir: start.dir, path: [] }];
  const seen = new Set([key(start.x, start.y, start.dir)]);

  for (let head = 0; head < queue.length; head++) {
    const { x, y, dir, path } = queue[head];
    if (x === level.goal.x && y === level.goal.y && path.length > 0) return path;
    const moves = [['left', x, y, turn(dir, 'left')], ['right', x, y, turn(dir, 'right')]];
    const [dx, dy] = DELTA[dir];
    const nx = x + dx;
    const ny = y + dy;
    if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && !walls.has(`${nx},${ny}`)) moves.push(['forward', nx, ny, dir]);
    for (const [cmd, mx, my, md] of moves) {
      const k = key(mx, my, md);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push({ x: mx, y: my, dir: md, path: [...path, cmd] });
    }
  }
  return null;
}

/**
 * Shortest *plain* program (no loops, no function) that picks up every gem and ends on the goal.
 * If this is longer than a level's `maxBlocks`, the level cannot be finished with plain blocks, so a
 * Repeat or Function F is genuinely required for the 3-star result.
 *
 * @param {import('../../src/games/robot-path/logic/levels.js').Level} level
 * @returns {number|null} Number of blocks, or null if the goal cannot be reached with every gem.
 */
export function shortestCollectingLength(level) {
  const [cols, rows] = level.size;
  const walls = new Set(level.walls.map(([x, y]) => `${x},${y}`));
  const gemBit = new Map(level.gems.map(([x, y], i) => [`${x},${y}`, 1 << i]));
  const all = (1 << level.gems.length) - 1;
  const queue = [{ x: level.start.x, y: level.start.y, dir: level.start.dir, mask: 0, n: 0 }];
  const seen = new Set([`${level.start.x},${level.start.y},${level.start.dir},0`]);

  for (let head = 0; head < queue.length; head++) {
    const c = queue[head];
    if (c.x === level.goal.x && c.y === level.goal.y && c.mask === all && c.n > 0) return c.n;
    const next = [
      { ...c, dir: turn(c.dir, 'left') },
      { ...c, dir: turn(c.dir, 'right') },
    ];
    const [dx, dy] = DELTA[c.dir];
    const nx = c.x + dx;
    const ny = c.y + dy;
    if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && !walls.has(`${nx},${ny}`)) next.push({ ...c, x: nx, y: ny });
    const bit = gemBit.get(`${c.x},${c.y}`);
    if (bit && !(c.mask & bit)) next.push({ ...c, mask: c.mask | bit });
    for (const state of next) {
      const key = `${state.x},${state.y},${state.dir},${state.mask}`;
      if (seen.has(key)) continue;
      seen.add(key);
      queue.push({ ...state, n: c.n + 1 });
    }
  }
  return null;
}

/**
 * The squares and facings a robot can ever be in on this level: everything reachable from the start by driving and turning.
 * Numbered from 0, so a program can be summarised as a short table.
 */
function reachableStates(level) {
  const [cols, rows] = level.size;
  const walls = new Set(level.walls.map(([x, y]) => `${x},${y}`));
  const free = (x, y) => x >= 0 && y >= 0 && x < cols && y < rows && !walls.has(`${x},${y}`);
  const states = [{ x: level.start.x, y: level.start.y, dir: level.start.dir }];
  const index = new Map([[`${level.start.x},${level.start.y},${level.start.dir}`, 0]]);
  const add = (s) => {
    const key = `${s.x},${s.y},${s.dir}`;
    if (!index.has(key)) {
      index.set(key, states.length);
      states.push(s);
    }
    return index.get(key);
  };
  const moves = [];
  for (let i = 0; i < states.length; i++) {
    const { x, y, dir } = states[i];
    const [dx, dy] = DELTA[dir];
    const ahead = free(x + dx, y + dy);
    moves.push({
      forward: ahead ? add({ x: x + dx, y: y + dy, dir }) : -1,
      left: add({ x, y, dir: turn(dir, 'left') }),
      right: add({ x, y, dir: turn(dir, 'right') }),
      ahead,
    });
  }
  return { states, moves };
}

/**
 * The smallest program that finishes a level, using forward, turn left, turn right, Repeat and (optionally) "If wall
 * ahead". Gems are not considered.
 *
 * Instead of trying every program, this keeps one entry per distinct *effect*: where each square-and-facing ends up (or that
 * the robot bumps). Programs that do the same thing are the same entry, which keeps the search small. The 200-step limit is
 * ignored, which can only find more solutions, so "nothing smaller than n" stays a safe proof.
 *
 * @param {import('../../src/games/robot-path/logic/levels.js').Level} level
 * @param {{ ifWall?: boolean, maxBlocks: number }} options `ifWall` allows the condition block.
 * @returns {{ size: number, program: object[] }|null} The smallest program (as main-strip commands) that ends on the
 *   battery, or null if none exists up to `maxBlocks`.
 */
export function smallestProgram(level, { ifWall = false, maxBlocks }) {
  const { states, moves } = reachableStates(level);
  const crash = states.length;
  const onGoal = states.map((s) => s.x === level.goal.x && s.y === level.goal.y);
  const identity = Uint16Array.from({ length: crash }, (_, i) => i);
  const leaf = (name) => Uint16Array.from({ length: crash }, (_, i) => (moves[i][name] < 0 ? crash : moves[i][name]));
  const then = (a, b) => a.map((to) => (to === crash ? crash : b[to]));
  const seen = new Set([String.fromCharCode(...identity)]);
  /** `bySize[n]` holds the effects that first need exactly n blocks, each with one program that has that effect. */
  const bySize = [[]];

  for (let n = 1; n <= maxBlocks; n++) {
    const found = [];
    let solution = null;
    const keep = (effect, commands) => {
      const key = String.fromCharCode(...effect);
      // An effect that bumps from every square can never be part of a solution.
      if (seen.has(key) || effect.every((to) => to === crash)) return;
      seen.add(key);
      const entry = { effect, commands: commands() };
      found.push(entry);
      if (!solution && effect[0] !== crash && onGoal[effect[0]]) solution = entry.commands;
    };
    if (n === 1) for (const type of ['forward', 'left', 'right']) keep(leaf(type), () => [{ type }]);
    // A container costs one block plus its body. An empty one does nothing, so it never helps.
    for (const body of bySize[n - 1]) {
      let effect = body.effect;
      for (let times = 2; times <= 9; times++) {
        effect = then(effect, body.effect);
        keep(effect, () => [{ type: 'repeat', times, body: body.commands }]);
      }
      if (ifWall) keep(body.effect.map((to, i) => (moves[i].ahead ? i : to)), () => [{ type: 'ifWall', body: body.commands }]);
    }
    // Two programs one after the other cost the sum of their blocks.
    for (let k = 1; k < n; k++) {
      for (const a of bySize[k]) for (const b of bySize[n - k]) keep(then(a.effect, b.effect), () => [...a.commands, ...b.commands]);
    }
    if (solution) return { size: n, program: solution };
    bySize.push(found);
  }
  return null;
}

export { DIRS };
