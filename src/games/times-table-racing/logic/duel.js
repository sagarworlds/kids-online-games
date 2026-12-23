import { GameError } from '../../../engine/utils/errors.js';
import { Race } from './race.js';
import { RACE_LENGTH } from './levels.js';

export const PLAYERS = 2;

/**
 * Two children racing each other on one screen: each has their own race, with their own questions from the same level and tables, and
 * the first to cross the line wins.
 *
 * It is for fun only. Nothing here reads or writes saved data, so a friend's answers never change the child's stars, ghost or practice
 * list. Every answer is a choice of four, on Hard too, because two children cannot share a typing box.
 */
export class Duel {
  #racers;
  #winner = null;

  /**
   * @param {{ levelId: 'easy'|'medium'|'hard', tables?: readonly number[], rng: () => number, length?: number }} options
   */
  constructor({ levelId, tables, rng, length = RACE_LENGTH }) {
    this.#racers = Array.from({ length: PLAYERS }, () => new Race({ levelId, tables, rng, length, mode: 'choice' }));
  }

  /** @returns {number|null} The player (0 or 1) who crossed the line first, or null while both are racing. */
  get winner() { return this.#winner; }

  /**
   * @param {number} player 0 or 1.
   * @returns {Race}
   * @throws {GameError} 'UNKNOWN_PLAYER'
   */
  racer(player) {
    const racer = this.#racers[player];
    if (!racer) throw new GameError('UNKNOWN_PLAYER', `There is no player ${player}`, { player });
    return racer;
  }

  /**
   * @param {number} player
   * @param {number|string} value
   * @param {number} elapsedMs
   * @returns {import('./race.js').AnswerResult}
   * @throws {GameError} 'RACE_FINISHED' once someone has won.
   */
  answer(player, value, elapsedMs) {
    if (this.#winner !== null) throw new GameError('RACE_FINISHED', 'The race is already over', { winner: this.#winner });
    const result = this.racer(player).answer(value, elapsedMs);
    if (result.finished) this.#winner = player;
    return result;
  }
}
