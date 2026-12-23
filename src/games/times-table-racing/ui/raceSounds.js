/**
 * The engine and tyre sounds of a race, synthesised like every other sound in the game.
 * @param {{ registerSound: (name: string, notes: object[]) => void }} audio
 */
export function registerRaceSounds(audio) {
  audio.registerSound('vroom', [
    { f: 110, ms: 55, type: 'sawtooth', volume: 0.1 }, { f: 170, ms: 55, type: 'sawtooth', volume: 0.1 }, { f: 260, ms: 90, type: 'sawtooth', volume: 0.1 },
  ]);
  audio.registerSound('squeak', [{ f: 1500, ms: 60, type: 'square', volume: 0.06 }, { f: 950, ms: 110, type: 'square', volume: 0.06 }]);
}
