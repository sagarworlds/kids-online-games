import { GameError } from '../../../engine/utils/errors.js';

/**
 * @typedef {'forward'|'left'|'right'|'pick'|'repeat'|'ifWall'|'callF'} CommandType
 * @typedef {{ type: CommandType, times?: number, body?: Command[] }} Command
 * @typedef {{ main: Command[], f: Command[] }} Program
 *   `main` is the program strip; `f` is the body of the child's Function F (World 3).
 *
 * @typedef {{ type: 'forward'|'left'|'right'|'pick'|'check', blockPath: string, ancestors: string[] }} Step
 *   `blockPath` identifies the block that produced the step ("main.2", "main.1.0" for the
 *   first block inside the repeat at index 1, "f.0" inside Function F); `ancestors` are the
 *   repeat, if and call blocks around it, outermost first, so the UI can light up the whole chain.
 *   A 'check' is the robot looking ahead for an "If wall ahead" block: it moves nothing.
 *
 * @typedef {'N'|'E'|'S'|'W'} Dir
 * @typedef {{
 *   step: number, x: number, y: number, dir: Dir,
 *   event: 'start'|'move'|'turn'|'bump'|'edge'|'pick'|'pick-empty'|'check',
 *   blockPath: string|null, ancestors: string[], collected: number, picked: [number, number]|null,
 *   blocked?: boolean
 * }} Frame One entry per executed step (plus the initial 'start' frame). `blocked` is set on 'check' frames only.
 *
 * @typedef {{
 *   status: 'empty'|'crashed'|'too-many-steps'|'missed-goal'|'success',
 *   stepCount: number, reachedGoal: boolean, collected: number, totalGems: number,
 *   crash: { kind: 'wall'|'edge', step: number, blockPath: string, ancestors: string[] }|null
 * }} Outcome
 */

/** Safety cap from the spec: a program that would take more steps than this is stopped. */
export const MAX_STEPS = 200;
/** How deeply Function F may call itself before we give up (guards against endless recursion). */
const MAX_CALL_DEPTH = 8;

export const DIRS = Object.freeze(['N', 'E', 'S', 'W']);
/** x grows to the right, y grows downward, so North is "up the screen". */
const DELTA = Object.freeze({ N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] });

/**
 * The key idea of the game: turns are relative to where the robot faces.
 * @param {Dir} dir Current facing.
 * @param {'left'|'right'} side Which way the robot turns.
 * @returns {Dir}
 */
export function turn(dir, side) {
  const i = DIRS.indexOf(dir);
  // Clockwise is +1; a left turn is three clockwise quarter-turns (-1 mod 4).
  return DIRS[(i + (side === 'right' ? 1 : 3)) % 4];
}

const LEAF_TYPES = new Set(['forward', 'left', 'right', 'pick']);

/**
 * Whether running these blocks would ever do anything (move, pick or look). A Repeat or a call that holds nothing but other
 * empty ones is skipped instead of looped through: nine nested Repeats of nothing are hundreds of millions of turns round
 * the loop with no step to count, which would freeze the page.
 *
 * @param {Command[]} commands
 * @param {Program} program
 * @param {boolean} [inF] True while looking inside Function F (a call there is left to the depth guard).
 * @returns {boolean}
 */
function canAct(commands, program, inF = false) {
  return commands.some((command) => {
    if (command.type === 'repeat') return canAct(command.body ?? [], program, inF);
    if (command.type === 'callF') return inF || canAct(program.f ?? [], program, true);
    // Everything else is an action, a look, or an unknown block that must still be reported.
    return true;
  });
}

/**
 * Walks a program and hands out its steps one at a time. An "If wall ahead" asks `wallAhead` only when it is reached, so
 * what it does depends on where the robot has got to by then.
 *
 * @param {Program} program
 * @param {{ wallAhead?: () => boolean }} senses What the robot can find out about its surroundings.
 * @param {{ truncated: boolean }} status Set to true if Function F called itself too deeply to carry on.
 * @returns {Generator<Step>}
 * @throws {GameError} 'BAD_PROGRAM' for an unknown command, an invalid repeat count, or an If with no `wallAhead`.
 */
function* walk(program, senses, status) {
  function* list(commands, prefix, ancestors, depth) {
    for (let i = 0; i < commands.length && !status.truncated; i++) {
      const command = commands[i];
      const id = `${prefix}.${i}`;
      if (LEAF_TYPES.has(command.type)) {
        yield { type: command.type, blockPath: id, ancestors };
      } else if (command.type === 'repeat') {
        const times = command.times;
        if (!Number.isInteger(times) || times < 1) {
          throw new GameError('BAD_PROGRAM', `repeat at ${id} needs a whole number of times (got ${times})`, { id });
        }
        const body = command.body ?? [];
        if (!canAct(body, program)) continue;
        for (let t = 0; t < times && !status.truncated; t++) yield* list(body, id, [...ancestors, id], depth);
      } else if (command.type === 'ifWall') {
        if (!senses.wallAhead) {
          throw new GameError('BAD_PROGRAM', `"If wall ahead" at ${id} can only be decided while the robot is on a board`, { id });
        }
        // Looking is a step of its own, so the child sees the block light up even when the answer is no.
        yield { type: 'check', blockPath: id, ancestors };
        if (senses.wallAhead()) yield* list(command.body ?? [], id, [...ancestors, id], depth);
      } else if (command.type === 'callF') {
        if (depth >= MAX_CALL_DEPTH) status.truncated = true;
        else yield* list(program.f ?? [], 'f', [...ancestors, id], depth + 1);
      } else {
        throw new GameError('BAD_PROGRAM', `unknown command "${command.type}" at ${id}`, { id });
      }
    }
  }

  yield* list(program.main ?? [], 'main', [], 0);
}

/**
 * Flattens a program into a plain list of steps, for programs without "If wall ahead" (whose steps depend on the board; use
 * {@link execute} for those). Stops (and reports `truncated`) as soon as the list would exceed `cap`, so a huge or endless
 * program never builds a huge array.
 *
 * @param {Program} program
 * @param {{ cap?: number }} [options]
 * @returns {{ steps: Step[], truncated: boolean }}
 * @throws {GameError} 'BAD_PROGRAM' for an unknown command, an invalid repeat count, or an "If wall ahead" block.
 */
export function compile(program, { cap = MAX_STEPS } = {}) {
  /** @type {Step[]} */
  const steps = [];
  const status = { truncated: false };
  for (const step of walk(program, {}, status)) {
    if (steps.length >= cap) {
      status.truncated = true;
      break;
    }
    steps.push(step);
  }
  return { steps, truncated: status.truncated };
}

/**
 * The robot on a level: applies steps one at a time and records what happened. It knows the rules (walls, the edge, gems)
 * and nothing about programs, drawing or timing.
 *
 * @param {import('./levels.js').Level} level
 */
function createRobot(level) {
  const [cols, rows] = level.size;
  const walls = new Set(level.walls.map(([x, y]) => `${x},${y}`));
  const gems = new Set(level.gems.map(([x, y]) => `${x},${y}`));
  const picked = new Set();

  let { x, y, dir } = level.start;
  /** @type {Frame[]} */
  const frames = [{ step: 0, x, y, dir, event: 'start', blockPath: null, ancestors: [], collected: 0, picked: null }];
  let crash = null;

  /** The square the robot is looking at, and what is there: 'edge' of the board, a 'wall', or null for open floor. */
  function lookAhead() {
    const [dx, dy] = DELTA[dir];
    const nx = x + dx;
    const ny = y + dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) return { nx, ny, obstacle: 'edge' };
    return { nx, ny, obstacle: walls.has(`${nx},${ny}`) ? 'wall' : null };
  }

  return {
    /** The edge of the board counts as a wall: either way the robot cannot drive on. */
    wallAhead: () => lookAhead().obstacle !== null,

    get crashed() {
      return crash !== null;
    },

    /** @param {Step} step */
    apply(step) {
      const number = frames.length;
      let event;
      let pickedAt = null;
      let blocked;

      if (step.type === 'left' || step.type === 'right') {
        dir = turn(dir, step.type);
        event = 'turn';
      } else if (step.type === 'forward') {
        const { nx, ny, obstacle } = lookAhead();
        if (obstacle) {
          event = obstacle === 'edge' ? 'edge' : 'bump';
          crash = { kind: obstacle, step: number, blockPath: step.blockPath, ancestors: step.ancestors };
        } else {
          x = nx;
          y = ny;
          event = 'move';
        }
      } else if (step.type === 'check') {
        blocked = lookAhead().obstacle !== null;
        event = 'check';
      } else {
        const key = `${x},${y}`;
        if (gems.has(key) && !picked.has(key)) {
          picked.add(key);
          pickedAt = [x, y];
          event = 'pick';
        } else {
          event = 'pick-empty';
        }
      }
      frames.push({
        step: number, x, y, dir, event, blockPath: step.blockPath, ancestors: step.ancestors, collected: picked.size, picked: pickedAt,
        ...(event === 'check' ? { blocked } : {}),
      });
    },

    /**
     * @param {boolean} truncated Whether the program was stopped before its end.
     * @returns {{ frames: Frame[], outcome: Outcome }}
     */
    result(truncated) {
      const stepCount = frames.length - 1;
      const reachedGoal = x === level.goal.x && y === level.goal.y;
      let status;
      if (stepCount === 0) status = 'empty';
      else if (crash) status = 'crashed';
      else if (truncated) status = 'too-many-steps';
      else status = reachedGoal ? 'success' : 'missed-goal';

      return {
        frames,
        outcome: {
          status, stepCount, reachedGoal: reachedGoal && !crash && !truncated,
          collected: picked.size, totalGems: gems.size, crash,
        },
      };
    },
  };
}

/**
 * Plays an already flattened list of steps on a level and records what the robot did.
 *
 * Rules: a wall or the edge of the grid stops the run (the robot "bumps");
 * the run only counts as a success if the robot *ends* on the battery;
 * `pick` collects a gem on the robot's square and is harmless elsewhere.
 *
 * @param {import('./levels.js').Level} level
 * @param {{ steps: Step[], truncated?: boolean }} compiled
 * @returns {{ frames: Frame[], outcome: Outcome }}
 */
export function run(level, { steps, truncated = false }) {
  const robot = createRobot(level);
  for (const step of steps) {
    if (robot.crashed) break;
    robot.apply(step);
  }
  return robot.result(truncated);
}

/**
 * Runs a program on a level, deciding each "If wall ahead" by where the robot is when it gets there.
 *
 * @param {import('./levels.js').Level} level
 * @param {Program} program
 * @param {{ cap?: number }} [options] The most steps to take before giving up.
 * @returns {{ frames: Frame[], outcome: Outcome }}
 * @throws {GameError} 'BAD_PROGRAM' for an unknown command or an invalid repeat count.
 */
export function execute(level, program, { cap = MAX_STEPS } = {}) {
  const robot = createRobot(level);
  const status = { truncated: false };
  let taken = 0;
  for (const step of walk(program, { wallAhead: robot.wallAhead }, status)) {
    if (taken >= cap) {
      status.truncated = true;
      break;
    }
    robot.apply(step);
    taken += 1;
    if (robot.crashed) break;
  }
  return robot.result(status.truncated);
}
