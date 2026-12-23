/**
 * A body's name as it is said in a sentence: the Moon takes "the", the planets do not ("The Moon pulls", "on Mars").
 * @param {{ id?: string, name: string }} body
 * @param {{ startOfSentence?: boolean }} [options]
 * @returns {string}
 */
export function spokenName(body, { startOfSentence = false } = {}) {
  if (body.id !== 'moon') return body.name;
  return `${startOfSentence ? 'The' : 'the'} ${body.name}`;
}
