// Draft 3: the bar judged in recorded rounds, not sittings. Same exact model as grill2/bars2.mjs.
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
const f = (x) => x.toFixed(1).padStart(5) + '%';
console.log('bar     | knows 8/10 up within 9 / 10 / 12 rounds | knows 9/10 within 10 | blind 1/3 within 18 / 24 | blind 1/4 within 18 / 24 | one miss in 4 (0.75) within 12');
for (const [K, W] of [[4, 5], [5, 6], [6, 8], [5, 7]]) {
  console.log(`${K} of ${W} | ${f(shareUp(.8, K, W, 9))} ${f(shareUp(.8, K, W, 10))} ${f(shareUp(.8, K, W, 12))} | ${f(shareUp(.9, K, W, 10))} | ${f(shareUp(1 / 3, K, W, 18))} ${f(shareUp(1 / 3, K, W, 24))} | ${f(shareUp(1 / 4, K, W, 18))} ${f(shareUp(1 / 4, K, W, 24))} | ${f(shareUp(.75, K, W, 12))}`);
}
