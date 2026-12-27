#!/usr/bin/env node
/*
 * The listening cue's review page (backlog t-117; docs/dev.md "The listening cue").
 *
 * Makes one page a person can open to judge the options of the design round: the stills, the
 * clips as videos, the strips frame by frame, the panel's scores and the recommendation. It reads
 * what tools/listen-cue/capture.mjs kept (capture.json and the pictures beside it) and the round's
 * own words and scores (tools/listen-cue/round.json: the 30 personas, what each scored and why,
 * the frictions, the recommendation). The page links to the pictures beside it and asks nothing
 * of the network.
 *
 *   node tools/listen-cue/page.mjs [--review /pantheon/scratch/kids-learning-app/listen-cue/review]
 *
 * `--review` holds capture/ (the capture tool's --out) and gets index.html.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const arg = (name, dflt) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : dflt;
};
const review = resolve(arg('review', '/pantheon/scratch/kids-learning-app/listen-cue/review'));
const here = resolve(new URL('.', import.meta.url).pathname);
const round = JSON.parse(readFileSync(join(here, 'round.json'), 'utf8'));
const cap = JSON.parse(readFileSync(join(review, 'capture', 'capture.json'), 'utf8'));
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const has = (rel) => existsSync(join(review, 'capture', rel));
const name = Object.fromEntries(round.variants.map((v) => [v.id, v.name]));
const shown = round.variants.map((v) => v.id);

// The scores ----------------------------------------------------------------------------------

const mean = (list) => list.reduce((s, v) => s + v, 0) / Math.max(1, list.length);
const one = (v) => (Math.round(v * 10) / 10).toFixed(1);
/** Every score of a variant from the personas of a cohort (null: all of them). */
const scoresOf = (variant, cohort = null) =>
  round.personas.filter((p) => cohort === null || p.cohort === cohort).flatMap((p) => round.scores[variant]?.[String(p.n)]?.slice(0, round.criteria.length) ?? []);
const cell = (variant, cohort) => {
  const s = scoresOf(variant, cohort);
  return s.length ? `<td><b>${one(mean(s))}</b> <span class="min">(${Math.min(...s)})</span></td>` : '<td>–</td>';
};
for (const v of shown) {
  const rows = round.scores[v] ?? {};
  for (const p of round.personas) {
    const r = rows[String(p.n)];
    if (!r || r.length < round.criteria.length + 1 || r.slice(0, round.criteria.length).some((n) => !(n >= 1 && n <= 10))) throw new Error(`round.json: persona ${p.n} has no full row of scores for "${v}"`);
  }
}
const cohortTable = `<table class="scores"><thead><tr><th>Cohort (5 each)</th>${shown.map((v) => `<th>${esc(name[v])}</th>`).join('')}</tr></thead><tbody>
${round.cohorts.map((c) => `<tr><th>${c.id}. ${esc(c.name)}</th>${shown.map((v) => cell(v, c.id)).join('')}</tr>`).join('\n')}
<tr class="all"><th>All 30</th>${shown.map((v) => cell(v, null)).join('')}</tr></tbody></table>`;
const byCriterion = `<table class="scores"><thead><tr><th>What was scored</th>${shown.map((v) => `<th>${esc(name[v])}</th>`).join('')}</tr></thead><tbody>
${round.criteria
  .map((c, i) => `<tr><th>${esc(c.label)}</th>${shown.map((v) => {
    const s = round.personas.map((p) => round.scores[v][String(p.n)][i]);
    return `<td><b>${one(mean(s))}</b> <span class="min">(${Math.min(...s)})</span></td>`;
  }).join('')}</tr>`)
  .join('\n')}</tbody></table>`;
const personaRows = round.cohorts
  .map(
    (c) => `<h4>${c.id}. ${esc(c.name)}</h4><p class="small">Was: ${esc(c.was)}. ${esc(c.how)}</p>
<table class="people"><thead><tr><th>Who</th>${shown.map((v) => `<th>${esc(name[v])}</th>`).join('')}</tr></thead><tbody>
${round.personas
  .filter((p) => p.cohort === c.id)
  .map((p) => `<tr><th><b>${p.n}. ${esc(p.name)}</b><br><span class="small">${esc(p.lens)}</span></th>${shown.map((v) => {
    const r = round.scores[v][String(p.n)];
    return `<td><span class="six">${r.slice(0, round.criteria.length).join(' ')}</span><br><span class="small">${esc(r[round.criteria.length])}</span></td>`;
  }).join('')}</tr>`)
  .join('\n')}</tbody></table>`,
  )
  .join('\n');

// The pictures --------------------------------------------------------------------------------

const still = (s) => `<figure><a href="capture/${s.file}"><img loading="lazy" src="capture/${s.file}" alt=""></a><figcaption>${esc(s.game)}: ${esc(s.situation)}, ${s.moment === 'hold' ? 'taps wait' : s.moment === 'open' ? 'the moment taps open' : 'after'}</figcaption></figure>`;
const stillsOf = (option, size, pick) => cap.stills.filter((s) => s.option === option && s.size === size && pick(s)).map(still).join('');
const stripOf = (option, which) => {
  const s = cap.strips.find((x) => x.option === option && x.name === which);
  if (!s || !has(`${s.dir}/frames.json`)) return '';
  const frames = JSON.parse(readFileSync(join(review, 'capture', s.dir, 'frames.json'), 'utf8'));
  // From the moment taps wait to 1.2 s after they open; a long wait is thinned in its middle.
  const openAt = frames.findLast((f) => f.listen === 'hold')?.t ?? 0;
  const firstHold = frames.find((f) => f.listen === 'hold')?.t ?? 0;
  const keep = frames.filter((f) => f.t >= firstHold - 150 && (f.t <= firstHold + 900 || f.t >= openAt - 500 || Math.round(f.t / 100) % 5 === 0));
  return `<h4>${esc(s.situation)} <span class="small">(${esc(s.game)}; one picture every 100 ms at the start and the end, every 500 ms between)</span></h4><div class="strip">${keep
    .map((f) => `<figure class="${f.listen === 'hold' ? 'wait' : 'go'}"><img loading="lazy" src="capture/${s.dir}/${f.file}" alt=""><figcaption>${((f.t - openAt) / 1000).toFixed(1)} s · ${f.listen === 'hold' ? 'taps wait' : 'taps open'}${f.things ? ` · ${f.things} cue pieces` : ''}</figcaption></figure>`)
    .join('')}</div>`;
};
const clipOf = (option) => {
  const c = cap.clips.find((x) => x.option === option);
  return c && has(c.file) ? `<video controls preload="metadata" src="capture/${c.file}"></video><p class="small">The real game, recorded: a first hearing to the moment taps open, a wrong try and its hint, then a right answer and the next question. No sound in the recording (the test browser is muted); the voice was playing.</p>` : '';
};
const sizes = [...new Set(cap.stills.map((s) => s.size))];
const optionBlock = (v) => {
  const o = v.id;
  if (!cap.stills.some((s) => s.option === o)) return '';
  return `<section class="option" id="option-${o}"><h2>${esc(v.name)}</h2><p>${v.idea ?? ''}</p>
${clipOf(o)}
<h3>Stills, ${sizes[0]}</h3>
<div class="grid">${stillsOf(o, sizes[0], (s) => /first hearing|wrong try|question/.test(s.situation) && s.moment !== 'after')}</div>
<details><summary>Sound off, Calm, a tap that waits, under the how-to card, and after the cue has gone</summary><div class="grid">${stillsOf(o, sizes[0], (s) => !(/first hearing|wrong try|question/.test(s.situation) && s.moment !== 'after'))}</div></details>
${sizes[1] ? `<details><summary>Stills, ${sizes[1]} (an older, smaller tablet)</summary><div class="grid">${stillsOf(o, sizes[1], () => true)}</div></details>` : ''}
<h3>Frame by frame</h3>
${stripOf(o, 'first')}${stripOf(o, 'wrong')}${stripOf(o, 'ask')}
</section>`;
};

// The numbers ---------------------------------------------------------------------------------

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
const fpsRows = [];
for (const run of [...new Set(cap.fps.map((f) => f.run))])
  for (const game of [...new Set(cap.fps.filter((f) => f.run === run).map((f) => f.game))]) {
    const rows = cap.fps.filter((f) => f.run === run && f.game === game);
    const base = rows.filter((f) => f.option === 'off');
    for (const option of [...new Set(rows.map((f) => f.option))]) {
      const mine = rows.filter((f) => f.option === option);
      fpsRows.push(
        `<tr><th>${esc(mine[0].renderer ?? run)}</th><td>${esc(game)}</td><td>${esc(name[option] ?? option)}</td><td>${one(median(mine.map((f) => f.fps)))}</td><td>${median(mine.map((f) => f.workMs)).toFixed(2)}</td><td>${base.length && option !== 'off' ? `${(median(mine.map((f) => f.workMs)) - median(base.map((f) => f.workMs)) >= 0 ? '+' : '')}${(median(mine.map((f) => f.workMs)) - median(base.map((f) => f.workMs))).toFixed(2)}` : ''}</td><td>${median(mine.map((f) => f.p95Ms)).toFixed(2)}</td><td>${median(mine.map((f) => f.things))}</td></tr>`,
      );
    }
  }
const fpsTable = fpsRows.length
  ? `<table class="scores"><thead><tr><th>Drawn with</th><th>Game</th><th>Cue</th><th>Frames a second</th><th>The game's work per frame (ms)</th><th>Against no cue (ms)</th><th>Slowest 1 in 20 frames (ms)</th><th>Cue pieces on screen</th></tr></thead><tbody>${fpsRows.join('\n')}</tbody></table>`
  : '<p>No frame-rate run yet.</p>';
const waitRows = (cap.waits ?? []).filter((w) => w.option === 'off' || w.option === round.recommended);
const waitTable = `<table class="scores"><thead><tr><th>Game</th><th>The wait</th><th>How long it lasted</th><th>How it ended</th></tr></thead><tbody>${waitRows
  .filter((w) => w.option === 'off')
  .map((w) => `<tr><th>${esc(w.game)}</th><td>${esc(w.situation)}</td><td>${(w.ms / 1000).toFixed(1)} s</td><td>${w.end === 'heard' ? 'the voice finished' : w.end === 'cap' ? 'its longest time ran out' : esc(w.end)}</td></tr>`)
  .join('')}</tbody></table>`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>The listening cue: three options</title>
<style>
:root{--ink:#2b3a55;--cream:#fff3d6;--wood:#a0643a;--paper:#fffaf0;--lilac:#b99cff;--leaf:#4a9e35;--sun:#ffd34d}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:17px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1240px;margin:0 auto;padding:28px 22px 80px}
h1{font-size:34px;margin:0 0 6px}h2{font-size:26px;margin:44px 0 8px;padding-top:18px;border-top:3px solid var(--wood)}h3{font-size:20px;margin:26px 0 8px}h4{font-size:17px;margin:20px 0 6px}
p{margin:8px 0;max-width:78ch}.small{font-size:14px;opacity:.82}.lead{font-size:19px}
nav{position:sticky;top:0;background:var(--paper);padding:10px 0;border-bottom:1px solid #e6d9b8;z-index:5;display:flex;flex-wrap:wrap;gap:6px 16px}
nav a{color:var(--ink);font-weight:600;text-decoration:none;border-bottom:3px solid var(--sun)}
.three{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}.three figure{margin:0;background:#fff;border:2px solid var(--wood);border-radius:16px;overflow:hidden}.three figcaption{padding:10px 14px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:12px}
figure{margin:0}img{width:100%;height:auto;display:block;border-radius:10px;border:1px solid #d9c9a3;background:#eee}
figcaption{font-size:13px;padding:4px 2px 8px}
video{width:100%;max-width:880px;border-radius:12px;border:2px solid var(--wood);background:#000;display:block}
.strip{display:flex;gap:6px;overflow-x:auto;padding-bottom:8px}.strip figure{flex:0 0 236px}.strip .wait img{border:3px solid var(--lilac)}.strip .go img{border:3px solid var(--leaf)}
table{border-collapse:collapse;margin:10px 0;font-size:15px}th,td{border:1px solid #d9c9a3;padding:6px 10px;text-align:left;vertical-align:top}thead th{background:var(--cream)}
.scores td{text-align:right;white-space:nowrap}.scores tr.all th,.scores tr.all td{background:var(--cream)}.min{opacity:.7}
.people{width:100%}.people th{width:24%;font-weight:400}.people td{width:15%}.six{font-weight:700;letter-spacing:.5px}
.card{background:#fff;border:2px solid var(--wood);border-radius:16px;padding:14px 20px;margin:14px 0}
.pick{border-color:var(--leaf);border-width:3px}
details{margin:10px 0}summary{cursor:pointer;font-weight:600;padding:6px 0}
ul{max-width:78ch}li{margin:4px 0}code{background:#f3e9cf;padding:1px 5px;border-radius:5px;font-size:.92em}
@media (max-width:820px){.three{grid-template-columns:1fr}}
</style></head><body><main>
<h1>The listening cue: three options</h1>
<p class="lead">${round.text.lead}</p>
<nav><a href="#words">The words</a><a href="#pick">What I would build</a><a href="#scores">The scores</a>${round.variants.filter((v) => cap.stills.some((s) => s.option === v.id)).map((v) => `<a href="#option-${v.id}">${esc(v.short ?? v.name)}</a>`).join('')}<a href="#numbers">Speed and size</a><a href="#timings">Timings</a><a href="#panel">The 30 judges</a><a href="#not">Not done</a></nav>

<h2 id="words">The words, with a picture</h2>
${round.text.words}
<div class="three">${round.variants
  .filter((v) => ['a', 'b', 'c'].includes(v.id))
  .map((v) => {
    const s = cap.stills.find((x) => x.option === v.id && x.size === sizes[0] && x.game === cap.stills[0].game && x.situation === 'first hearing' && x.moment === 'hold');
    return `<figure>${s ? `<a href="#option-${v.id}"><img src="capture/${s.file}" alt=""></a>` : ''}<figcaption><b>${esc(v.name)}</b><br>${v.idea ?? ''}</figcaption></figure>`;
  })
  .join('')}</div>

<h2 id="pick">What I would build</h2>
<div class="card pick">${round.text.pick}</div>

<h2 id="scores">The scores</h2>
<p>${round.text.scores}</p>
<h3>By cohort: mean, and the lowest single score in brackets</h3>
${cohortTable}
<h3>By what was scored</h3>
${byCriterion}
<h3>The three things that rubbed most, for each</h3>
${round.variants.map((v) => `<h4>${esc(v.name)}</h4><ol>${(round.frictions[v.id] ?? []).map((f) => `<li>${f}</li>`).join('')}</ol>`).join('')}
<h3>The second pass</h3>
${round.text.second}

${round.variants.map(optionBlock).join('\n')}

<h2 id="numbers">Speed and size</h2>
${round.text.numbers}
${fpsTable}
<h3>How long the waits really are</h3>
<p class="small">Measured in this run with the recorded voice, with no cue drawn.</p>
${waitTable}

<h2 id="timings">Timings, sound, and the studios</h2>
${round.text.timings}

<h2 id="panel">The 30 judges</h2>
${round.text.panel}
<p class="small">Each cell: the six scores in the order ${round.criteria.map((c) => esc(c.short)).join(', ')}; then the reason in a line.</p>
<details><summary>Every judge, every score</summary>${personaRows}</details>

<h2 id="not">What is risky, and what was not done</h2>
${round.text.not}
<p class="small">Made ${esc(new Date().toISOString().slice(0, 16).replace('T', ' '))} UTC from <code>${esc(cap.made ?? '')}</code> captures. Branch <code>feat/listen-cue</code>.</p>
</main></body></html>`;
writeFileSync(join(review, 'index.html'), html);
console.log(`wrote ${join(review, 'index.html')} (${Math.round(html.length / 1024)} KB)`);
