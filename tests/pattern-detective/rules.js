// Shared by the tests of generated and of made patterns: what "there is only one right answer" is checked against.

/** Does a whole sequence follow one of the simple rule families: same jump, jumps that take turns, or same ratio? */
export function followsSimpleRule(seq) {
  const d = seq.slice(1).map((x, i) => x - seq[i]);
  if (d.every((x, i) => x === d[i % 2])) return true; // same jump (both parities equal) or jumps taking turns
  return seq[0] > 0 && seq.every((x, i) => i === 0 || i === seq.length - 1 || seq[i + 1] * seq[i - 1] === x * x);
}
