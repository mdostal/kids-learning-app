// Share of made-up children who move up within S sittings, for a bar "K of the last W right first time".
// Rounds are independent; each is right first time with chance p. Only rounds at this level count (as skills.ts adapt()).
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function share(p, K, W, roundsPerSitting, sittings, trials = 200000) {
  const r = rng(12345); let up = 0, sumRounds = 0;
  for (let t = 0; t < trials; t++) { const h = []; let done = false; for (let i = 0; i < roundsPerSitting * sittings && !done; i++) { h.push(r() < p ? 1 : 0); const last = h.slice(-W); if (last.reduce((a, b) => a + b, 0) >= K) { done = true; sumRounds += i + 1; } } if (done) up++; }
  return [100 * up / trials, up ? sumRounds / up : 0];
}
const out = [];
const bars = [['today 4 of 5', 4, 5], ['7 of 8', 7, 8], ['5 of 6', 5, 6]];
for (const rps of [3, 4]) {
  out.push(`\n${rps} rounds a sitting`);
  for (const [name, K, W] of bars) {
    const row = [];
    for (const [who, p] of [['blind 2 answers', 0.5], ['blind 3 answers', 1 / 3], ['blind 4 answers', 0.25], ['knows it 7 in 10', 0.7], ['knows it 8 in 10', 0.8], ['knows it 9 in 10', 0.9]]) {
      const six = share(p, K, W, rps, 6)[0], two = share(p, K, W, rps, 2)[0], three = share(p, K, W, rps, 3)[0];
      row.push(`${who}: ${two.toFixed(0)}% in 2 sittings, ${three.toFixed(0)}% in 3, ${six.toFixed(1)}% in 6`);
    }
    out.push(`  bar ${name}\n    ` + row.join('\n    '));
  }
}
console.log(out.join('\n'));
