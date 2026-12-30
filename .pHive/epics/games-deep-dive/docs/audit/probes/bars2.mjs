// Grill round 2. Share of made-up children who move up, for a bar "K of the last W recorded rounds right first time".
// Model as round 1 (bars.mjs): each recorded round is right first time with chance p, rounds independent,
// only rounds at the current level count, the rule is asked after every recorded round (skills.ts adapt()).
// Exact by dynamic programming over the last W-1 results, so no sampling noise.
function shareUp(p, K, W, rounds) {
  // state: bitmask of the last min(n, W-1) results + how many are held
  let states = new Map([['0|0', 1]]); // key "len|mask" -> prob
  let up = 0;
  for (let i = 0; i < rounds; i++) {
    const next = new Map();
    for (const [key, pr] of states) {
      const [len, mask] = key.split('|').map(Number);
      for (const [bit, q] of [[1, p], [0, 1 - p]]) {
        const m = ((mask << 1) | bit) & ((1 << W) - 1);
        const l = Math.min(len + 1, W);
        let ones = 0; for (let b = 0; b < l; b++) if (m >> b & 1) ones++;
        if (ones >= K) { up += pr * q; continue; }
        const k = `${l}|${m}`; next.set(k, (next.get(k) ?? 0) + pr * q);
      }
    }
    states = next;
  }
  return 100 * up;
}
const pct = (x) => x.toFixed(1).padStart(5) + '%';
const out = [];
const who = [['blind, 3 answers', 1 / 3], ['blind, 4 answers', 1 / 4], ['blind, 5 answers', 1 / 5], ['knows it 7 in 10', 0.7], ['knows it 8 in 10', 0.8], ['knows it 9 in 10', 0.9]];
out.push('A. Bar 5 of the last 6 (draft 2, Rule 5), by recorded rounds in a sitting');
out.push('   targets: knows-it 8 in 10 up within TWO sittings >= 80%; blind up within SIX sittings < 20%');
out.push('rounds/sitting | ' + who.map(([n]) => n.padEnd(17)).join('| '));
out.push('               | ' + who.map(([n, p]) => (p < 0.5 ? 'six sittings' : 'two sittings').padEnd(17)).join('| '));
for (const r of [1, 2, 3, 4, 5, 6]) {
  out.push(`${String(r).padStart(14)} | ` + who.map(([n, p]) => pct(shareUp(p, 5, 6, r * (p < 0.5 ? 6 : 2))).padEnd(17)).join('| '));
}
out.push('');
out.push('B. Every bar "K of the last W" with 3 <= K <= W <= 10: does it meet BOTH targets with three answers?');
for (const r of [2, 3, 4, 5]) {
  const ok = [];
  let best = null;
  for (let W = 3; W <= 10; W++) for (let K = 3; K <= W; K++) {
    const know = shareUp(0.8, K, W, 2 * r), blind = shareUp(1 / 3, K, W, 6 * r), blind4 = shareUp(1 / 4, K, W, 6 * r);
    if (know >= 80 && blind < 20) ok.push(`${K} of ${W} (knows ${know.toFixed(0)}%, blind3 ${blind.toFixed(1)}%, blind4 ${blind4.toFixed(1)}%)`);
    const gap = Math.max(0, 80 - know) + Math.max(0, blind - 20);
    if (!best || gap < best.gap) best = { gap, K, W, know, blind };
  }
  out.push(`  ${r} recorded rounds a sitting: ${ok.length ? ok.join('; ') : `none. Nearest: ${best.K} of ${best.W} (knows ${best.know.toFixed(0)}%, blind ${best.blind.toFixed(1)}%)`}`);
}
out.push('');
out.push('C. Today (4 of 5) beside 5 of 6, three answers');
for (const [name, K, W] of [['4 of 5', 4, 5], ['5 of 6', 5, 6]]) for (const r of [3, 4, 5]) {
  out.push(`  ${name}, ${r} rounds a sitting: knows 8/10 up in two sittings ${pct(shareUp(0.8, K, W, 2 * r))}, in three ${pct(shareUp(0.8, K, W, 3 * r))}; blind 3 answers in six ${pct(shareUp(1 / 3, K, W, 6 * r))}; blind 4 answers ${pct(shareUp(1 / 4, K, W, 6 * r))}`);
}
console.log(out.join('\n'));
