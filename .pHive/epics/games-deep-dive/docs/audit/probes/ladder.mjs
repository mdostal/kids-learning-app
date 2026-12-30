// Grill round 2. The ladder of draft 2 (section 2, Rule 2; story 07 AC1, AC2) played by made-up children.
// Rules taken from the plan:
//   - misses are counted across rounds; the count goes back to nothing after a round right first time, or after the card;
//   - the card plays on the third counted miss;
//   - a wrong answer cannot be tapped twice in one round (the audits' "eliminates": true for most choice games);
//   - a recorded round is first / hint / glow; up on 5 of the last 6 "first", down on 3 "glow" in the last 5,
//     only rounds at the current level count (skills.ts adapt(), progress.ts recordRound()).
// The plan does not say two things, so both readings are run:
//   reading A: "two or more misses" means misses inside this round;
//   reading B: it means the counted misses (the count that runs across rounds).
//   count kept from one sitting to the next, or started again at each sitting.
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// A child gives the number of wrong taps in a round with `n` answers.
const children = {
  'taps blind, a wrong answer can be tapped again (brief line 67: the wrong answer stays)': (n, r) => { let m = 0; while (r() >= 1 / n) m++; return m; },
  'tries each answer in turn': (n, r) => Math.floor(r() * n),
  'knows it 8 in 10; a miss is a slip, right next tap 8 in 10': (n, r) => { let m = 0; if (r() < 0.8) return 0; m = 1; while (m < n - 1 && r() >= 0.8) m++; return m; },
  'knows it 8 in 10; after a miss she guesses': (n, r) => { if (r() < 0.8) return 0; let m = 1; let left = n - 1; while (left > 1 && r() >= 1 / left) { m++; left--; } return m; },
  'knows it 6 in 10; after a miss she guesses': (n, r) => { if (r() < 0.6) return 0; let m = 1; let left = n - 1; while (left > 1 && r() >= 1 / left) { m++; left--; } return m; },
  'always right on her second tap': () => 1,
};

function play(child, n, roundsPerSitting, sittings, { reading, keepCount, startLevel }, r) {
  let count = 0, level = startLevel, sinceRounds = [];
  const res = { rounds: 0, first: 0, hint: 0, glow: 0, cards: 0, cardOnFirstTap: 0, cardSittings: 0, up: false, down: false, sittingsWithCard: 0 };
  for (let s = 0; s < sittings; s++) {
    if (!keepCount) count = 0;
    let cardThisSitting = false;
    for (let i = 0; i < roundsPerSitting; i++) {
      const misses = child(n, r);
      let card = false, peak = 0;
      for (let k = 1; k <= misses; k++) {
        count++; peak = Math.max(peak, count);
        if (count >= 3) { card = true; res.cards++; if (k === 1) res.cardOnFirstTap++; count = 0; }
      }
      if (misses === 0) count = 0;
      let result;
      if (misses === 0) result = 'first';
      else if (card) result = 'glow';
      else if (reading === 'A') result = misses >= 2 ? 'glow' : 'hint';
      else result = peak >= 2 ? 'glow' : 'hint';
      res.rounds++; res[result]++;
      if (card) cardThisSitting = true;
      if (!res.up && !res.down) {
        sinceRounds.push(result);
        const up = sinceRounds.slice(-6).filter((x) => x === 'first').length >= 5;
        const down = sinceRounds.slice(-5).filter((x) => x === 'glow').length >= 3;
        if (up) res.up = true; else if (down && level > 0) res.down = true;
      }
    }
    if (cardThisSitting) res.sittingsWithCard++;
  }
  return res;
}

const out = [];
const T = 100000;
for (const n of [3, 4]) for (const rps of [3, 5]) {
  out.push(`\n=== ${n} answers, ${rps} recorded rounds a sitting, six sittings, child starts at the second level (so she can move down) ===`);
  for (const [name, child] of Object.entries(children)) {
    out.push(`  ${name}`);
    for (const reading of ['A', 'B']) for (const keepCount of [false, true]) {
      const r = rng(20261225);
      const sum = { rounds: 0, first: 0, hint: 0, glow: 0, cards: 0, cardOnFirstTap: 0, sittingsWithCard: 0, up: 0, down: 0, anyCard: 0, firstSittingCard: 0 };
      for (let t = 0; t < T; t++) {
        const res = play(child, n, rps, 6, { reading, keepCount, startLevel: 1 }, r);
        for (const k of ['rounds', 'first', 'hint', 'glow', 'cards', 'cardOnFirstTap', 'sittingsWithCard']) sum[k] += res[k];
        if (res.up) sum.up++; if (res.down) sum.down++; if (res.cards) sum.anyCard++;
      }
      const p = (a, b) => (100 * a / b).toFixed(1) + '%';
      out.push(`    reading ${reading}, count ${keepCount ? 'kept between sittings' : 'starts again each sitting'}: ` +
        `first ${p(sum.first, sum.rounds)} hint ${p(sum.hint, sum.rounds)} glow ${p(sum.glow, sum.rounds)}; ` +
        `card in ${p(sum.sittingsWithCard, 6 * T)} of sittings (${(100 * sum.cards / sum.rounds).toFixed(1)} per 100 rounds; ${p(sum.cardOnFirstTap, Math.max(1, sum.cards))} of cards come on a round's first tap); ` +
        `never met the card in six sittings ${p(T - sum.anyCard, T)}; moved DOWN within six sittings ${p(sum.down, T)}; moved up ${p(sum.up, T)}`);
    }
  }
}
// Story 10 AC3: of blind players who moved up, at least 9 in 10 are back down within three more sittings.
out.push('\n=== A blind player just moved up to a level with 4 answers (Rule 4: three, then four). Back down within three more sittings? ===');
for (const who of ['tries each answer in turn', 'taps blind, a wrong answer can be tapped again (brief line 67: the wrong answer stays)']) for (const rps of [3, 4, 5]) for (const reading of ['A', 'B']) {
  const r = rng(7); let down = 0, upAgain = 0;
  for (let t = 0; t < T; t++) { const res = play(children[who], 4, rps, 3, { reading, keepCount: false, startLevel: 1 }, r); if (res.down) down++; if (res.up) upAgain++; }
  out.push(`  ${who.slice(0, 24)}; ${rps} rounds a sitting, reading ${reading}: back down ${(100 * down / T).toFixed(1)}%, up again ${(100 * upAgain / T).toFixed(1)}%`);
}
out.push('\n=== The same, where the next level still has 3 answers ===');
for (const who of ['tries each answer in turn', 'taps blind, a wrong answer can be tapped again (brief line 67: the wrong answer stays)']) for (const rps of [3, 4, 5]) for (const reading of ['A', 'B']) {
  const r = rng(7); let down = 0;
  for (let t = 0; t < T; t++) { const res = play(children[who], 3, rps, 3, { reading, keepCount: false, startLevel: 1 }, r); if (res.down) down++; }
  out.push(`  ${who.slice(0, 24)}; ${rps} rounds a sitting, reading ${reading}: back down ${(100 * down / T).toFixed(1)}%`);
}
console.log(out.join('\n'));
