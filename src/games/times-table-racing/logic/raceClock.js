import { createMachine } from '../../../engine/utils/stateMachine.js';
import { RACE_FLOW } from './raceFlow.machine.js';

/** "Ready, set, go" lasts this long; the clock starts at "Go!". */
export const COUNTDOWN_SECONDS = 2.2;
/** The celebration between crossing the line and the results screen. */
export const FINISH_SECONDS = 1.5;

/**
 * The timing of one race on screen, however many are racing: the countdown, the running clock, pausing, and the short celebration after
 * the finish. It holds no questions (that is `Race`) and no DOM, so the one-player and two-player screens share it.
 *
 * @param {{ countdownSeconds?: number, finishSeconds?: number }} [options]
 */
export function createRaceClock({ countdownSeconds = COUNTDOWN_SECONDS, finishSeconds = FINISH_SECONDS } = {}) {
  const flow = createMachine(RACE_FLOW);
  let countdown = countdownSeconds;
  let celebration = finishSeconds;
  let elapsedMs = 0;
  let paused = false;

  return {
    /** Time raced since "Go!", not counting pauses. */
    get elapsedMs() { return elapsedMs; },
    get paused() { return paused; },
    /** True from "Go!" until someone crosses the line, pause or not. */
    get racing() { return flow.is('racing'); },
    /** True once the results screen has been asked for. */
    get done() { return flow.is('done'); },
    get countingDown() { return flow.is('countdown'); },
    /** What the countdown says now, or null when it is over. */
    get banner() {
      if (!flow.is('countdown')) return null;
      return countdown > 1.2 ? 'Ready…' : countdown > 0.4 ? 'Set…' : 'Go!';
    },
    /**
     * @param {boolean} value
     * @returns {boolean} Whether anything changed: a race can only be paused before it is finished.
     */
    setPaused(value) {
      if (!flow.hasTag('pausable') || value === paused) return false;
      paused = value;
      return true;
    },
    /**
     * A racer crossed the line: the clock stops and the celebration starts.
     * @throws {import('../../../engine/utils/errors.js').GameError} if the race is not running.
     */
    finish() { flow.must('FINISH'); },
    /**
     * Moves time on by `dt` seconds. Nothing moves while paused.
     * @param {number} dt
     * @returns {'go'|'over'|null} 'go' the moment racing starts, 'over' when the celebration is finished.
     */
    tick(dt) {
      if (paused) return null;
      if (flow.is('countdown')) {
        countdown -= dt;
        if (countdown > 0) return null;
        flow.must('GO');
        return 'go';
      }
      if (flow.is('racing')) {
        elapsedMs += dt * 1000;
      } else if (flow.is('finishing')) {
        celebration -= dt;
        if (celebration > 0) return null;
        flow.must('END');
        return 'over';
      }
      return null;
    },
  };
}
