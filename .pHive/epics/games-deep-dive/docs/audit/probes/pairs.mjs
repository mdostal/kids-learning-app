// Exact chance of moving up under "K of the last W right first time" (window = last W rounds at this level,
// or all of them while fewer), for a per-round chance p, within N rounds. Used for pair levels and puzzle rounds.
function upWithin(p, K, W, N) {
  // state: string of last up-to-W results
  let states = new Map([['', 1]]);
  let up = 0;
  for (let n = 1; n <= N; n++) {
    const next = new Map();
    for (const [s, pr] of states) {
      for (const [bit, q] of [['1', p], ['0', 1 - p]]) {
        const t = (s + bit).slice(-W);
        const ones = [...t].filter((c) => c === '1').length;
        if (ones >= K) up += pr * q;
        else next.set(t, (next.get(t) ?? 0) + pr * q);
      }
    }
    states = next;
  }
  return up;
}
const pct = (x) => (100 * x).toFixed(1) + '%';
const rows = [
  ['pair, knows it 0.8 a question (0.64 a pair)', 0.64],
  ['pair, knows it 0.9 a question (0.81 a pair)', 0.81],
  ['pair, blind (0.25 a pair)', 0.25],
  ['one question, knows it (0.8)', 0.8],
  ['one question of three, blind (0.333)', 1 / 3],
];
for (const [K, W] of [[4, 5], [5, 6], [3, 4]]) {
  console.log(`\nbar ${K} of the last ${W}`);
  for (const [name, p] of rows) console.log(`  ${name}: within 10 ${pct(upWithin(p, K, W, 10))}, 15 ${pct(upWithin(p, K, W, 15))}, 24 ${pct(upWithin(p, K, W, 24))}`);
}
// puzzle round: `first` when wrong tries <= allow(pieces); a piece is placed right first time with chance q
function binomLE(n, k, q) { let s = 0; for (let i = 0; i <= k; i++) { let c = 1; for (let j = 0; j < i; j++) c = c * (n - j) / (j + 1); s += c * (1 - q) ** i * q ** (n - i); } return s; }
console.log('\npuzzle round: first when wrong tries <= pieces/4 (at least 1); bar 4 of 5; one round a sitting');
for (const n of [4, 6, 9, 12, 16]) {
  const allow = Math.max(1, Math.floor(n / 4));
  for (const q of [0.9, 0.8, 0.5]) {
    const p = binomLE(n, allow, q);
    console.log(`  ${n} pieces, allow ${allow}, piece right ${q}: round first ${pct(p)}; up within 10 rounds ${pct(upWithin(p, 4, 5, 10))}, within 24 ${pct(upWithin(p, 4, 5, 24))}`);
  }
}
