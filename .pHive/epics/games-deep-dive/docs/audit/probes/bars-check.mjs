// Independent re-derivation. Model taken from src/core/skills.ts adapt() and progress.ts recordRound():
// after each recorded round, look at the last W rounds played at this level (fewer if fewer exist);
// up when at least K of them are 'first'. Rounds are independent, P(first)=p. No down at a first level.
// Exact: enumerate the state = tuple of the last W-1 results (bitmask) and the count of rounds so far (capped).
function upWithin(p, K, W, N) {
  // state: array of last up-to-W results as string of 0/1; probability map
  let states = new Map([['', 1]]);
  let up = 0;
  for (let n = 1; n <= N; n++) {
    const next = new Map();
    for (const [s, pr] of states) {
      for (const [bit, q] of [['1', p], ['0', 1 - p]]) {
        const t = (s + bit).slice(-W);
        const firsts = [...t].filter((c) => c === '1').length;
        if (firsts >= K) up += pr * q;
        else next.set(t, (next.get(t) ?? 0) + pr * q);
      }
    }
    states = next;
  }
  return up;
}
const pc = (x) => (100 * x).toFixed(1) + '%';
const rows = [['4 of 5', 4, 5], ['5 of 6', 5, 6], ['6 of 8', 6, 8]];
console.log('bar | knows 0.8 within 10 | blind 1/3 within 24 | blind 1/4 within 24');
for (const [name, K, W] of rows) console.log(name, pc(upWithin(0.8, K, W, 10)), pc(upWithin(1 / 3, K, W, 24)), pc(upWithin(1 / 4, K, W, 24)));
console.log('\n5 of 6, a pair is one round, knows-it right 0.8 on each question -> P(first)=0.64');
for (const N of [10, 12, 15, 20, 24]) console.log('  within', N, pc(upWithin(0.64, 5, 6, N)));
console.log('4 of 5 with p=0.64 within 10:', pc(upWithin(0.64, 4, 5, 10)));
console.log('\n5 of 6: knows-it 0.8 within N rounds');
for (const N of [5, 6, 8, 9, 10, 12]) console.log('  within', N, pc(upWithin(0.8, 5, 6, N)));
console.log('\nToday\'s bar 4 of 5 (what story 07 runs under, before story 10): blind 1/3 within 24:', pc(upWithin(1/3, 4, 5, 24)), ' blind 1/4:', pc(upWithin(1/4,4,5,24)));
console.log('\nOne-side child where the answer place is not even: P(first)=0.375 ->', pc(upWithin(0.375, 5, 6, 24)), '; 0.4 ->', pc(upWithin(0.4,5,6,24)), '; 0.35 ->', pc(upWithin(0.35,5,6,24)));
// largest p that keeps blind under 20% within 24 rounds for 5 of 6
let lo = 0.2, hi = 0.6; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (upWithin(m, 5, 6, 24) < 0.2) lo = m; else hi = m; }
console.log('5 of 6: P(first) at which 20% move up within 24 rounds:', lo.toFixed(4));
lo = 0.5; hi = 0.95; for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (upWithin(m, 5, 6, 10) < 0.8) lo = m; else hi = m; }
console.log('5 of 6: P(first) needed for 80% up within 10 rounds:', lo.toFixed(4));
// sampling: 300 made-up children, the sweep fails at >= 20 in 100 (>= 60 of 300), or right-first share > 1/3
function binomTail(n, p, k) { // P(X >= k)
  let logf = [0]; for (let i = 1; i <= n; i++) logf[i] = logf[i - 1] + Math.log(i);
  let s = 0; for (let x = k; x <= n; x++) s += Math.exp(logf[n] - logf[x] - logf[n - x] + x * Math.log(p) + (n - x) * Math.log(1 - p));
  return s;
}
const p3 = upWithin(1 / 3, 5, 6, 24);
console.log('\nSweep of 300 blind children, true share', pc(p3), ': chance that 60 or more of 300 move up (check c fails):', pc(binomTail(300, p3, 60)));
const pk = upWithin(0.8, 5, 6, 10);
console.log('300 knows-it children, true share', pc(pk), ': chance fewer than 240 move up (check d fails):', pc(1 - binomTail(300, pk, 240)));
// check (b): share of rounds right first time > 1/3 for a 3-answer game. rounds per child unknown; take 300 children x 24 rounds = 7200 rounds
for (const n of [300 * 3, 300 * 24]) console.log('check (b), 3 answers, true 1/3, measured over', n, 'rounds: chance the measured share is over 1/3:', pc(binomTail(n, 1 / 3, Math.floor(n / 3) + 1)));
