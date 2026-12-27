#!/usr/bin/env node
/*
 * The listening cue's review page (backlog t-117; docs/dev.md "The listening cue").
 *
 * Makes one short page a person can open to judge the built cue: what it is, playable clips of it
 * in the situations a child meets (each with one line on what to look for), "your turn" to hear,
 * the picture from before, then folded away every game's contact sheet from the sweep and what it
 * costs, and at the bottom the design round's scores. The page links to the files beside it and asks nothing of the
 * network.
 *
 *   node tools/listen-cue/page.mjs [--review /pantheon/scratch/kids-learning-app/listen-cue/review]
 *
 * `--review` gets index.html, and holds what the page shows:
 *   capture/   the capture tool's --out (capture.json, clips/, stills/)
 *   sweep/     the sweep's sweep.json and sheets/ (its stills can stay where the sweep wrote them)
 *   before/    before.webm and before.jpg: the game before the cue, if they were kept
 * The words and the scores are in tools/listen-cue/round.json.
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { arg } from './lib.mjs';

const review = resolve(arg('review', '/pantheon/scratch/kids-learning-app/listen-cue/review'));
const here = resolve(new URL('.', import.meta.url).pathname);
const round = JSON.parse(readFileSync(join(here, 'round.json'), 'utf8'));
const read = (rel) => (existsSync(join(review, rel)) ? JSON.parse(readFileSync(join(review, rel), 'utf8')) : null);
const cap = read('capture/capture.json') ?? { clips: [], fps: [] };
const sweep = read('sweep/sweep.json');
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const one = (v) => (Math.round(v * 10) / 10).toFixed(1);
const mean = (list) => list.reduce((s, v) => s + v, 0) / Math.max(1, list.length);
const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0;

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
const LETTERS = ['a', 'b', 'c', 'd', 'e'];
const MEANING = {
  a: 'Every thing that takes a tap has a curtain, or lies under one',
  b: 'Nothing that is not an answer has one (the bar, the speaker picture, a marked thing; no curtain on nothing)',
  c: 'Nothing seen that takes no tap (the question) lies under an answer\'s curtain',
  d: 'After taps open nothing of the cue is left, by the marks and by counting the scene',
  e: 'The bar\'s buttons are free: a finger on each lands on the button',
};
const sheets = existsSync(join(review, 'sweep', 'sheets')) ? readdirSync(join(review, 'sweep', 'sheets')).filter((f) => f.endsWith('.jpg')).sort() : [];
const sweepBlock = sweep
  ? `<p>${sweep.games} games were opened. Waits looked at: ${sweep.reached.first} first hearings, ${sweep.reached.ask} round's questions, ${sweep.reached.wrong} wrong tries (a game of dragging or drawing has no wrong try a tap can reach).</p>
<table><thead><tr><th>Check</th><th>What it means</th><th>Passed</th></tr></thead><tbody>${LETTERS.map((k) => `<tr><th>${k}</th><td>${esc(MEANING[k])}</td><td class="num">${sweep.totals[k].checked - sweep.totals[k].failed} of ${sweep.totals[k].checked}</td></tr>`).join('')}</tbody></table>
${round.text.special ?? ''}
<h3>Every game, by kind: the wait, and after it</h3>
<p class="small">One sheet per kind of game. Each row is a game; for each situation the left picture is the wait and the right one is after the cue has left.</p>
<div class="sheets">${sheets.map((f) => `<a href="sweep/sheets/${f}"><img loading="lazy" src="sweep/sheets/${f}" alt=""><span>${esc(f.replace('.jpg', ''))}</span></a>`).join('')}</div>`
  : '<p>No sweep yet.</p>';

// What it costs ----------------------------------------------------------------------------------
const fpsRows = [];
for (const run of [...new Set(cap.fps.map((f) => f.run))])
  for (const game of [...new Set(cap.fps.filter((f) => f.run === run).map((f) => f.game))])
    for (const moment of ['speaking', 'after']) {
      const rows = cap.fps.filter((f) => f.run === run && f.game === game && f.moment === moment);
      const none = rows.filter((f) => f.which === 'none');
      const cue = rows.filter((f) => f.which === 'cue');
      if (!none.length || !cue.length) continue;
      const diff = median(cue.map((f) => f.workMs)) - median(none.map((f) => f.workMs));
      fpsRows.push(
        `<tr><th>${esc(cue[0].renderer ?? run)}</th><td>${esc(game)}</td><td>${moment === 'speaking' ? 'while the guide speaks' : 'after taps open'}</td><td class="num">${median(none.map((f) => f.workMs)).toFixed(2)}</td><td class="num">${median(cue.map((f) => f.workMs)).toFixed(2)}</td><td class="num"><b>${diff >= 0 ? '+' : ''}${diff.toFixed(2)}</b></td><td class="num">${one(median(none.map((f) => f.fps)))}</td><td class="num">${one(median(cue.map((f) => f.fps)))}</td><td class="num">${median(cue.map((f) => f.things))}</td></tr>`,
      );
    }
const fpsTable = fpsRows.length
  ? `<table><thead><tr><th>Drawn with</th><th>Game</th><th>When</th><th>Work per frame, no cue (ms)</th><th>With the cue (ms)</th><th>The cue adds (ms)</th><th>Frames a second, no cue</th><th>With the cue</th><th>Cue pieces</th></tr></thead><tbody>${fpsRows.join('\n')}</tbody></table>`
  : '<p>No frame-rate run yet.</p>';

// The design round's scores ------------------------------------------------------------------------
const shown = round.variants.map((v) => v.id);
const name = Object.fromEntries(round.variants.map((v) => [v.id, v.name]));
const scoresOf = (variant, cohort = null) =>
  round.personas.filter((p) => cohort === null || p.cohort === cohort).flatMap((p) => round.scores[variant]?.[String(p.n)]?.slice(0, round.criteria.length) ?? []);
const cell = (variant, cohort) => {
  const s = scoresOf(variant, cohort);
  return s.length ? `<td class="num"><b>${one(mean(s))}</b> <span class="min">(${Math.min(...s)})</span></td>` : '<td>–</td>';
};
const cohortTable = `<table><thead><tr><th>Cohort (5 written judges each)</th>${shown.map((v) => `<th>${esc(name[v])}</th>`).join('')}</tr></thead><tbody>
${round.cohorts.map((c) => `<tr><th>${c.id}. ${esc(c.name)}</th>${shown.map((v) => cell(v, c.id)).join('')}</tr>`).join('\n')}
<tr class="all"><th>All 30</th>${shown.map((v) => cell(v, null)).join('')}</tr></tbody></table>`;
const byCriterion = `<table><thead><tr><th>What was scored</th>${shown.map((v) => `<th>${esc(name[v])}</th>`).join('')}</tr></thead><tbody>
${round.criteria
  .map((c, i) => `<tr><th>${esc(c.label)}</th>${shown.map((v) => `<td class="num"><b>${one(mean(round.personas.map((p) => round.scores[v][String(p.n)][i])))}</b></td>`).join('')}</tr>`)
  .join('\n')}</tbody></table>`;

const before = existsSync(join(review, 'before', 'before.webm'))
  ? `<div class="two"><figure class="clip"><video controls muted playsinline preload="metadata" src="before/before.webm"></video><figcaption><b>Before: Find the letter, the first time</b><br>${esc(round.text.before)}</figcaption></figure>${existsSync(join(review, 'before', 'before.jpg')) ? '<figure class="clip"><img src="before/before.jpg" alt=""><figcaption>The same moment as a still: the guide is speaking, taps wait, and nothing on the screen says so.</figcaption></figure>' : ''}</div>`
  : `<p>${esc(round.text.before)}</p>`;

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
<p class="lead">${round.text.what}</p>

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
<details><summary>What the cue costs on a slow tablet</summary>
${round.text.cost ?? ''}
${fpsTable}
</details>

<h2>The scores from the design round</h2>
<div class="note"><b>These are written judges, not real children.</b> ${round.text.judges}</div>
<h3>By cohort: mean, and the lowest single score in brackets</h3>
${cohortTable}
<h3>By what was scored</h3>
${byCriterion}
<p class="small">Made ${esc(new Date().toISOString().slice(0, 16).replace('T', ' '))} UTC. Branch <code>feat/listen-cue</code>.</p>
</main>
<script>
// "Your turn", played as the game plays it (src/core/sound.ts): one oscillator a note, a quick rise and a fall to nothing.
const TUNES = ${JSON.stringify(round.yourTurn)};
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
      gain.gain.exponentialRampToValueAtTime(${round.peakGain} * n.vol, t + 0.01);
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
