// Grill round 2. The child who always taps the same side of a comparing game that has "the same" as a third answer.
// She is right first time whenever the answer is on her side. If "the same" is the answer in a share s of rounds
// and the two sides split the rest evenly, her chance is (1 - s) / 2. Bar: 5 of the last 6 (exact, as bars2.mjs).
function shareUp(p, K, W, rounds) {
  let states = new Map([['0|0', 1]]); let up = 0;
  for (let i = 0; i < rounds; i++) {
    const next = new Map();
    for (const [key, pr] of states) {
      const [len, mask] = key.split('|').map(Number);
      for (const [bit, q] of [[1, p], [0, 1 - p]]) {
        const m = ((mask << 1) | bit) & ((1 << W) - 1); const l = Math.min(len + 1, W);
        let ones = 0; for (let b = 0; b < l; b++) if (m >> b & 1) ones++;
        if (ones >= K) { up += pr * q; continue; }
        const k = `${l}|${m}`; next.set(k, (next.get(k) ?? 0) + pr * q);
      }
    }
    states = next;
  }
  return 100 * up;
}
const out = ['Share of one-side tappers who move up within six sittings, bar 5 of the last 6'];
out.push('"the same" is right in | her chance a round | 3 rounds a sitting | 4 | 5');
for (const s of [1 / 3, 0.25, 0.2, 0.1, 0]) {
  const p = (1 - s) / 2;
  out.push(`${(100 * s).toFixed(0).padStart(21)}% | ${(100 * p).toFixed(0).padStart(17)}% | ${shareUp(p, 5, 6, 18).toFixed(1).padStart(17)}% | ${shareUp(p, 5, 6, 24).toFixed(1)}% | ${shareUp(p, 5, 6, 30).toFixed(1)}%`);
}
console.log(out.join('\n'));
