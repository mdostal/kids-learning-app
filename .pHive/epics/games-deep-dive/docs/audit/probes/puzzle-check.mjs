// A puzzle round = the whole piece (story 03 AC2). Today's noteRound keeps the worst answer of the round
// (ActivityScene.ts 1146-1149), so the round is 'first' only when no piece had a wrong try.
function upWithin(p, K, W, N) { let st = new Map([['', 1]]), up = 0;
  for (let n = 1; n <= N; n++) { const nx = new Map();
    for (const [s, pr] of st) for (const [b, q] of [['1', p], ['0', 1 - p]]) { const t = (s + b).slice(-W);
      if ([...t].filter((c) => c === '1').length >= K) up += pr * q; else nx.set(t, (nx.get(t) ?? 0) + pr * q); }
    st = nx; } return up; }
const pc = (x) => (100 * x).toFixed(1) + '%';
for (const per of [0.8, 0.9, 0.95]) for (const pieces of [4, 9, 16]) {
  const first = per ** pieces;
  console.log(`right on a piece ${per}, ${pieces} pieces: round 'first' ${pc(first)}; up by 4 of 5 within 5 sittings ${pc(upWithin(first, 4, 5, 5))}, within 10 sittings ${pc(upWithin(first, 4, 5, 10))}`);
}
