// A blind child just moved up. Down rule (skills.ts adapt): 3 'glow' in the last 5 rounds at this level.
// P(down within N rounds), ignoring the small chance she moves up again first.
function downWithin(g, N, K = 3, W = 5) {
  let states = new Map([['', 1]]); let down = 0;
  for (let n = 1; n <= N; n++) { const next = new Map();
    for (const [s, pr] of states) for (const [bit, q] of [['1', g], ['0', 1 - g]]) {
      const t = (s + bit).slice(-W);
      if ([...t].filter((c) => c === '1').length >= K) down += pr * q; else next.set(t, (next.get(t) ?? 0) + pr * q);
    }
    states = next; }
  return down;
}
const pc = (x) => (100 * x).toFixed(1) + '%';
const cases = [
  ['4 answers, may tap a wrong one again: glow = (3/4)^2', 9 / 16],
  ['4 answers, each tried once: glow = 3/4 * 2/3', 0.5],
  ['3 answers, may tap again: glow = (2/3)^2', 4 / 9],
  ['3 answers, each tried once: glow = 2/3 * 1/2', 1 / 3],
  ['a pair (glow = both questions missed)', 1 / 4],
];
for (const [name, g] of cases) console.log(name.padEnd(58), 'down within 9 rounds:', pc(downWithin(g, 9)), ' within 6:', pc(downWithin(g, 6)));
// card frequency for a blind child
console.log('\nblind child meets a card (2 or more wrong tries on a question): 3 answers', pc(4/9), ' 4 answers', pc(9/16), ' 5 answers', pc(16/25));
// longest wait, from the plan's own sizes (seconds)
const line = [2, 4], grow = 2, cardFull = [5, 8], cardShort = 3, question = [1, 3];
console.log('\nthird wrong try, first card ever: line', line, '+ card', cardFull, '+ question again', question, '=', line[0] + cardFull[0] + question[0], 'to', line[1] + cardFull[1] + question[1], 's; with one growth step +2, two +4');
console.log('without the try-again line: card + question =', cardFull[0] + question[0], 'to', cardFull[1] + question[1]);
