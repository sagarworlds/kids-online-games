import { turn } from './interpreter.js';

/**
 * Can a level be solved, and how many plain blocks does it take? Used for the levels a child makes: shipped levels are
 * proven by the tests, but a made one has to be checked before a friend gets it.
 */

const DELTA = Object.freeze({ N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] });

/** The square next to (x, y) towards `dir` if the robot could drive there, else null. */
function ahead(level, walls, x, y, dir) {
  const [cols, rows] = level.size;
  const [dx, dy] = DELTA[dir];
  const nx = x + dx;
  const ny = y + dy;
  return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !walls.has(`${nx},${ny}`) ? [nx, ny] : null;
}

/**
 * Every square the robot can drive to from its start (turning is free, so only rocks and the edge matter).
 * @param {import('./levels.js').Level} level
 * @returns {Set<string>} Squares as "x,y".
 */
export function reachableSquares(level) {
  const walls = new Set(level.walls.map(([x, y]) => `${x},${y}`));
  const seen = new Set([`${level.start.x},${level.start.y}`]);
  const queue = [[level.start.x, level.start.y]];
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    for (const dir of Object.keys(DELTA)) {
      const next = ahead(level, walls, x, y, dir);
      if (next && !seen.has(next.join(','))) {
        seen.add(next.join(','));
        queue.push(next);
      }
    }
  }
  return seen;
}

/**
 * The fewest plain blocks (Forward, Turn left, Turn right, Pick gem) that pick up every gem and finish on the battery.
 * A breadth-first search over where the robot is, which way it faces and which gems it has. Repeat, If and Function F can
 * only make a program shorter, so a level this solves is certainly solvable.
 *
 * @param {import('./levels.js').Level} level
 * @returns {number|null} Null when the battery, or a gem, cannot be reached.
 */
export function fewestPlainBlocks(level) {
  const walls = new Set(level.walls.map(([x, y]) => `${x},${y}`));
  const gemBit = new Map(level.gems.map(([x, y], i) => [`${x},${y}`, 1 << i]));
  const all = (1 << level.gems.length) - 1;
  const key = (s) => `${s.x},${s.y},${s.dir},${s.gems}`;
  const first = { x: level.start.x, y: level.start.y, dir: level.start.dir, gems: 0, blocks: 0 };
  const queue = [first];
  const seen = new Set([key(first)]);

  for (let head = 0; head < queue.length; head++) {
    const here = queue[head];
    if (here.x === level.goal.x && here.y === level.goal.y && here.gems === all) return here.blocks;
    const steps = [{ ...here, dir: turn(here.dir, 'left') }, { ...here, dir: turn(here.dir, 'right') }];
    const forward = ahead(level, walls, here.x, here.y, here.dir);
    if (forward) steps.push({ ...here, x: forward[0], y: forward[1] });
    const bit = gemBit.get(`${here.x},${here.y}`);
    if (bit && !(here.gems & bit)) steps.push({ ...here, gems: here.gems | bit });
    for (const step of steps) {
      if (seen.has(key(step))) continue;
      seen.add(key(step));
      queue.push({ ...step, blocks: here.blocks + 1 });
    }
  }
  return null;
}
