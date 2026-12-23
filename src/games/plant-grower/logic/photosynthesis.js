/**
 * How plants make their food, as the steps the explainer walks through. Each step adds its `part` to the picture and says what it
 * does, in words a child of 8 to 10 can follow. Pure data: the screen and the picture only read it.
 *
 * @typedef {{ id: 'water'|'air'|'light'|'sugar'|'oxygen', icon: string, text: string }} Step `id` also names the part of the picture.
 */

/** @type {readonly Readonly<Step>[]} */
export const STEPS = Object.freeze([
  Object.freeze({ id: 'water', icon: '💧', text: 'The roots drink water from the soil, and it travels up the stem to the leaves.' }),
  Object.freeze({ id: 'air', icon: '🌬️', text: 'The leaves take in carbon dioxide, a gas in the air. You breathe it out!' }),
  Object.freeze({ id: 'light', icon: '☀️', text: 'Sunlight shines on the leaves and gives them energy.' }),
  Object.freeze({ id: 'sugar', icon: '🍬', text: "In the green leaves (a cactus uses its green stem), that energy turns water and carbon dioxide into sugar: the plant's food." }),
  Object.freeze({ id: 'oxygen', icon: '🫧', text: 'The leaves let out oxygen, a gas that we need to breathe.' }),
]);

/** Shown with the last step: the whole of it in one line, and what the game's fertiliser is (and is not). */
export const SUMMARY = 'Water + carbon dioxide + sunlight → sugar (food) + oxygen. This is called photosynthesis.';
export const FERTILISER_NOTE = 'And fertiliser? It is not food. It gives the plant minerals it needs to build its leaves and roots.';
