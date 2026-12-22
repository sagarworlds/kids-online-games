import { format } from './fraction.js';

/** What the child is told while sharing. Plain words, no DOM, so it can be tested. */

const many = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** @param {import('./sharing.js').Problem} problem */
export const questionFor = ({ pizzas, friends }) => `Share ${many(pizzas, 'pizza')} between ${friends} friends.`;

/**
 * A cut that does not come out even. It is not a wrong answer: trying cuts is how the child finds the fair one.
 * @param {{ each: number, left: number }} shared From `shareOut`, with `left` above 0.
 * @param {number} friends
 */
export const unfairMessage = ({ each, left }, friends) => (each === 0
  ? `${many(left, 'slice')} ${left === 1 ? 'is' : 'are'} not enough for ${friends} friends. Cut the pizzas into more slices.`
  : `${many(left, 'slice')} left over. Everyone should get the same, so cut the pizzas a different way.`);

/** @param {number} each */
export const fairMessage = (each) => `Fair! Each friend has ${many(each, 'slice')}.`;

/**
 * "1 and 1/4" for 5/4; only asked of shares bigger than one pizza.
 * @param {number} num
 * @param {number} den
 */
const wholeAndPart = (num, den) => `${Math.floor(num / den)} and ${num % den}/${den}`;

/**
 * @param {ReturnType<typeof import('./sharing.js').answerShare>} outcome
 * @param {{ cut: number, each: number, answer: { num: number, den: number } }} shared How it was cut and what the child typed.
 * @returns {string}
 */
export function answerMessage({ kind, attempt, retriesLeft }, { cut, each, answer }) {
  const { pizzas, friends } = attempt.problem;
  const share = { num: pizzas, den: friends };
  if (kind === 'wrong') {
    const hint = retriesLeft === 2
      ? 'Top: the slices one friend has. Bottom: the slices in one whole pizza.'
      : `Each friend has ${many(each, 'slice')}, and a whole pizza is ${cut} slices.`;
    return `Not quite. ${hint} You have ${retriesLeft === 1 ? '1 try' : `${retriesLeft} tries`} left.`;
  }
  if (kind === 'revealed') {
    const slices = { num: each, den: cut };
    const same = format(slices) === format(share) ? '' : `, which is the same as ${format(share)}`;
    return `Each friend gets ${format(slices)} of a pizza${same}.`;
  }
  const typed = format(answer) === format(share) ? '' : ` ${format(answer)} is the same as ${format(share)}.`;
  const mixed = pizzas > friends ? ` That is ${wholeAndPart(pizzas, friends)} pizzas.` : '';
  return `Yes! ${many(pizzas, 'pizza')} shared by ${friends} friends is ${format(share)} each.${typed}${mixed}`;
}
