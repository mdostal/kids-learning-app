#!/usr/bin/env node
/*
 * The listening cue's review page (backlog t-117; docs/dev.md "The listening cue").
 *
 * Makes one short page a person can open to judge the built cue: what it is, playable clips of it
 * in the situations a child meets (each with one line on what to look for), "your turn" to hear,
 * the picture from before, then folded away every game's contact sheet from the sweep and what the
 * cue costs a frame, round by round, and at the bottom the design round's scores. The page links to
 * the files beside it and asks nothing of the network.
 *
 *   node tools/listen-cue/page.mjs [--review /pantheon/scratch/kids-learning-app/listen-cue/review]
 *
 * `--review` gets index.html, and holds what the page shows:
 *   capture/   the capture tool's --out (capture.json, clips/, stills/)
 *   sweep/     the sweep's sweep.json, not-answers.txt and sheets/ (its stills can stay where the sweep wrote them)
 *   cost/      the cost tool's cost.json
 *   before/    before.webm and before.jpg: the game before the cue, if they were kept
 * The page's words and the notes of "your turn" are in tools/listen-cue/page.json.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { arg } from './lib.mjs';

const review = resolve(arg('review', '/pantheon/scratch/kids-learning-app/listen-cue/review'));
const here = resolve(new URL('.', import.meta.url).pathname);
const words = JSON.parse(readFileSync(join(here, 'page.json'), 'utf8'));
const read = (rel) => (existsSync(join(review, rel)) ? JSON.parse(readFileSync(join(review, rel), 'utf8')) : null);
const cap = read('capture/capture.json') ?? { clips: [] };
const sweep = read('sweep/sweep.json');
const cost = read('cost/cost.json');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// The clips -------------------------------------------------------------------------------------
const clips = cap.clips.filter((c) => existsSync(join(review, 'capture', c.file)));
const clipCards = clips
  .map((c) => `<figure class="clip"><video controls muted playsinline preload="none"${c.poster && existsSync(join(review, 'capture', c.poster)) ? ` poster="capture/${c.poster}"` : ''} src="capture/${c.file}"></video><figcaption><b>${esc(c.title)}</b><br>${esc(c.look)}</figcaption></figure>`)
  .join('\n');
const clipGames = new Set(clips.map((c) => c.game));
const stills = (cap.stills ?? []).filter((s) => existsSync(join(review, 'capture', s.file)));
const soundOff = stills.length
  ? `<h3>The sound off, in ${stills.length} games</h3>
<p>Nothing is said, so taps wait one second. That second shows the same curtains in their short form.</p>
<div class="clips">${stills.map((s) => `<figure class="clip"><img loading="lazy" src="capture/${s.file}" alt=""><figcaption>${esc(s.note)}</figcaption></figure>`).join('\n')}</div>`
  : '';

// Every game ------------------------------------------------------------------------------------
const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
const MEANING = {
  a: 'Every thing that takes a tap has a curtain, or lies under one; and nothing a view marked "not an answer" is judged as one when it is tapped',
  b: 'Nothing that is not an answer has one (the bar, the speaker picture, a kept-free spot, a marked thing; no curtain on nothing)',
  c: 'Nothing seen that takes no tap (the question) lies under an answer\'s curtain',
  d: 'After taps open nothing of the cue is left, by the marks and by counting the scene',
  e: 'The bar\'s buttons are free: a finger on each lands on the button',
  f: 'No solid part of the cue lies on an answer, the question or anything read: at no point is more than half of what is under the cue covered (measured from the pixels of the cue\'s own pictures)',
  g: 'Half a second after taps count, on the game\'s own clock, no piece of the cue is drawn',
};
const WAITS = { first: 'The first hearing', wrong: 'A wrong try', ask: 'A round\'s question', other: 'A wait in the middle of a round', drag: 'A wrong try made by a drag', replay: 'A tap on the question\'s own picture', miss: 'Pairs games: a miss (nothing is held, so nothing of the cue may show)', look: 'Pairs games: the look-help (the cards show it: the lit guide, no curtain)', glow: 'Pairs games: the glow for a turn (drawn above the cloth)' };
const sheets = existsSync(join(review, 'sweep', 'sheets')) ? readdirSync(join(review, 'sweep', 'sheets')).filter((f) => f.endsWith('.jpg')).sort() : [];
const sweepBlock = sweep
  ? `<p>${sweep.games} games were opened. The waits looked at, each frozen in its middle, pictured and measured:</p>
<table><thead><tr><th>Wait</th><th>Games it was reached in</th><th>Of those, started by the scene's own call</th></tr></thead><tbody>${Object.entries(WAITS)
      .filter(([w]) => sweep.reached[w])
      .map(([w, label]) => `<tr><th>${esc(label)}</th><td class="num">${sweep.reached[w].games}</td><td class="num">${sweep.reached[w].called}</td></tr>`)
      .join('')}</tbody></table>
<p class="small">A wait is reached the way a child reaches it (a tap, a drag). Where no tap leads to one, it is started with the call a view itself uses, and counted in the last column.</p>
<table><thead><tr><th>Check</th><th>What it means</th><th>Passed</th></tr></thead><tbody>${LETTERS.map((k) => `<tr><th>${k}</th><td>${esc(MEANING[k])}</td><td class="num">${sweep.totals[k].checked - sweep.totals[k].failed} of ${sweep.totals[k].checked}</td></tr>`).join('')}</tbody></table>
<p>At the slowest the cue was gone ${sweep.slowestLift.ms} ms after taps counted (${esc(sweep.slowestLift.game)}); ${sweep.liftsTimed} lifts were timed.${existsSync(join(review, 'sweep', 'not-answers.txt')) ? ' Every thing a view marked "not an answer", and what a tap on it did: <a href="sweep/not-answers.txt">the list</a>.' : ''}</p>
${words.text.special ?? ''}
<h3>Every game, by kind</h3>
<p class="small">One sheet per kind of game. Each row is a game: the wait and the moment after it for the first hearing, a wrong try and a round's question, then the other waits it has.</p>
<div class="sheets">${sheets.map((f) => `<a href="sweep/sheets/${f}"><img loading="lazy" src="sweep/sheets/${f}" alt=""><span>${esc(f.replace('.jpg', ''))}</span></a>`).join('')}</div>`
  : '<p>No sweep yet.</p>';

// What it costs ----------------------------------------------------------------------------------
const most = cost ? Math.max(...cost.runs.map((r) => r.rounds.length)) : 0;
const costTable = cost?.runs.length
  ? `<table><thead><tr><th>Drawn with</th><th>Game</th><th>Cue pieces</th>${Array.from({ length: most }, (_, i) => `<th>Round ${i + 1}</th>`).join('')}<th>Mean</th><th>Worst round</th><th>Within the limit</th></tr></thead><tbody>${cost.runs
      .map(
        (r) =>
          `<tr><th>${esc(r.renderer ?? r.run)}</th><td>${esc(r.game)}</td><td class="num">${r.rounds[0]?.pieces ?? ''}</td>${Array.from({ length: most }, (_, i) => `<td class="num">${r.rounds[i] ? r.rounds[i].costMs.toFixed(2) : ''}</td>`).join('')}<td class="num"><b>${r.meanMs === null ? '' : r.meanMs.toFixed(2)}</b></td><td class="num">${r.worstMs === null ? '' : r.worstMs.toFixed(2)}</td><td>${r.kept === null ? 'no limit set' : r.kept ? 'yes' : '<b>no</b>'}</td></tr><tr class="small"><td colspan="3">whole frame, with less without</td>${Array.from({ length: most }, (_, i) => `<td class="num">${r.rounds[i] ? r.rounds[i].switchedMs.toFixed(2) : ''}</td>`).join('')}<td class="num">${r.meanSwitchedMs === null ? '' : r.meanSwitchedMs.toFixed(2)}</td><td></td><td></td></tr>`,
      )
      .join('\n')}</tbody></table>`
  : '<p>No cost run yet.</p>';

const before = existsSync(join(review, 'before', 'before.webm'))
  ? `<div class="two"><figure class="clip"><video controls muted playsinline preload="metadata" src="before/before.webm"></video><figcaption><b>Before: Find the letter, the first time</b><br>${esc(words.text.before)}</figcaption></figure>${existsSync(join(review, 'before', 'before.jpg')) ? '<figure class="clip"><img src="before/before.jpg" alt=""><figcaption>The same moment as a still: the guide is speaking, taps wait, and nothing on the screen says so.</figcaption></figure>' : ''}</div>`
  : `<p>${esc(words.text.before)}</p>`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>The listening cue: curtains</title>
<style>
:root{--ink:#2b3a55;--cream:#fff3d6;--wood:#a0643a;--paper:#fffaf0;--lilac:#b99cff;--leaf:#4a9e35;--sun:#ffd34d}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:17px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1240px;margin:0 auto;padding:28px 22px 80px}
h1{font-size:34px;margin:0 0 6px}h2{font-size:26px;margin:44px 0 8px;padding-top:18px;border-top:3px solid var(--wood)}h3{font-size:20px;margin:26px 0 8px}
p{margin:8px 0;max-width:78ch}.small{font-size:14px;opacity:.82}.lead{font-size:20px}
.clips{display:grid;grid-template-columns:repeat(auto-fill,minmax(380px,1fr));gap:18px}.two{display:grid;grid-template-columns:repeat(auto-fit,minmax(380px,1fr));gap:18px;max-width:1000px}
figure{margin:0}.clip{background:#fff;border:2px solid var(--wood);border-radius:16px;overflow:hidden}.clip video,.clip img{width:100%;height:auto;display:block;background:#000}
.clip figcaption{padding:10px 14px 12px;font-size:15px}
button.hear{font:inherit;font-weight:700;color:var(--ink);background:var(--sun);border:3px solid var(--wood);border-radius:999px;padding:10px 20px;margin:6px 10px 6px 0;cursor:pointer}
table{border-collapse:collapse;margin:10px 0;font-size:15px}th,td{border:1px solid #d9c9a3;padding:6px 10px;text-align:left;vertical-align:top}thead th{background:var(--cream)}
.num{text-align:right;white-space:nowrap}tr.all th,tr.all td{background:var(--cream)}.min{opacity:.7}
.sheets{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:12px}.sheets a{display:block;color:var(--ink);font-weight:700;text-decoration:none;border:2px solid var(--wood);border-radius:12px;overflow:hidden;background:#fff}
.sheets img{width:100%;height:150px;object-fit:cover;object-position:top left;display:block}.sheets span{display:block;padding:6px 12px}
.note{background:#fff;border:2px dashed var(--wood);border-radius:14px;padding:10px 18px;margin:14px 0;max-width:86ch}
details{margin:10px 0;border:2px solid var(--wood);border-radius:14px;background:#fff;padding:4px 16px}summary{cursor:pointer;font-weight:700;padding:8px 0}details[open]{padding-bottom:14px}
ul{max-width:82ch}li{margin:4px 0}code{background:#f3e9cf;padding:1px 5px;border-radius:5px;font-size:.92em}
</style></head><body><main>
<h1>The listening cue: curtains</h1>
<p class="lead">${words.text.what}</p>

<h2>See it</h2>
<p>${clips.length} short clips of the real game, in ${clipGames.size} games. Press play on each. The recordings have no sound (the test browser is muted); the voice was playing, and "your turn" is below to hear.</p>
<p><button class="hear" data-tune="full">Hear "your turn" (a game's opening)</button><button class="hear" data-tune="short">Hear "your turn" (a question, a hint)</button><span class="small">A soft rising pair from the game's own tone player; a third note after an opening. Listen for: is it soft enough to hear every round?</span></p>
<div class="clips">${clipCards}</div>
${soundOff}

<h2>Before</h2>
${before}

<h2>Every game, and what it costs</h2>
<p>${sweep ? `All ${sweep.games} games were opened and checked by a tool; ` : ''}the pictures and the numbers are folded away here so the page stays short.</p>
<details><summary>Every game: the checks, and a sheet of pictures for each kind of game</summary>
${sweepBlock}
</details>
<details><summary>What the cue costs a frame, round by round</summary>
${words.text.cost ?? ''}
${costTable}
</details>

<h2>How the curtains were picked</h2>
<div class="note">${words.text.judges}</div>
<p class="small">Made ${esc(new Date().toISOString().slice(0, 16).replace('T', ' '))} UTC. Branch <code>feat/listen-cue</code>.</p>
</main>
<script>
// "Your turn", played as the game plays it (src/core/sound.ts): one oscillator a note, a quick rise and a fall to nothing.
const TUNES = ${JSON.stringify(words.yourTurn)};
let ctx = null;
for (const b of document.querySelectorAll('button.hear'))
  b.addEventListener('click', () => {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    let t = ctx.currentTime + 0.03;
    for (const n of TUNES[b.dataset.tune]) {
      const end = t + n.ms / 1000;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.wave;
      osc.frequency.setValueAtTime(n.freq, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(${words.peakGain} * n.vol, t + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(end + 0.02);
      t = end;
    }
  });
</script></body></html>`;
writeFileSync(join(review, 'index.html'), html);
const size = (dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true }).reduce((s, f) => s + (statSync(join(dir, f)).isFile() ? statSync(join(dir, f)).size : 0), 0) : 0);
const total = html.length + size(join(review, 'capture', 'clips')) + size(join(review, 'capture', 'stills')) + size(join(review, 'sweep', 'sheets')) + size(join(review, 'before'));
console.log(`wrote ${join(review, 'index.html')}: ${clips.length} clips in ${clipGames.size} games, ${sheets.length} sheets; the page and what it shows are ${(total / 1048576).toFixed(1)} MB`);
