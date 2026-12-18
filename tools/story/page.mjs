#!/usr/bin/env node
/*
 * Write docs/story/index.html: the build story as one self-contained page. Inline CSS and JS, the
 * timeline and spend embedded as JSON, pictures by relative path (shots/...), and no requests to
 * any other site, so it opens straight from disk or from any static host.
 *
 *   npm run story:page
 *
 * The other story tools call writePage() after they change the timeline or the spend, so the page
 * is normally up to date without running this by hand.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readTimeline, STORY_DIR } from './schema.mjs';

const esc = (s) =>
  String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** Only what the page draws from spend.json: per-day numbers and the totals. */
function spendForPage(spend) {
  if (!spend) return null;
  const t = spend.totals;
  return {
    generated: spend.generated,
    notes: spend.notes,
    prices: { checked: spend.prices?.checked, source: spend.prices?.source },
    totals: {
      days: t.days,
      commits: t.commits,
      mergedPrs: t.mergedPrs,
      deployments: t.deployments,
      linesAdded: t.linesAdded,
      linesRemoved: t.linesRemoved,
      imageGenerations: t.imageGenerations,
      replies: t.replies,
      tokens: t.tokens,
      tokensByModel: t.tokensByModel,
      usdEstimate: t.usdEstimate,
      makers: t.makers,
    },
    days: spend.days.map((d) => ({
      date: d.date,
      commits: d.commits,
      prs: d.mergedPrs,
      deployments: d.deployments?.total ?? 0,
      tokens: d.tokenTotals.input + d.tokenTotals.output + d.tokenTotals.cacheRead + d.tokenTotals.cacheWrite,
      output: d.tokenTotals.output,
      usd: d.usdEstimate,
      images: d.imageGenerations,
    })),
  };
}

export function renderPage(timeline, spend) {
  const data = JSON.stringify({ timeline, spend: spendForPage(spend) }).replace(/</g, '\\u003c');
  const title = `${timeline.project}: how it was built`;
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>
<style>
:root {
  --night: #0e1e26; --night-mid: #16303c; --snow: #fff9ef; --parchment: #f5ecdc; --paper: #fff;
  --ink: #12242e; --ink-muted: #3d525e; --teal: #185a68; --evergreen: #17593b; --cranberry: #9e2a38;
  --gold: #f2c14e; --gold-ink: #1c1304; --line: rgba(18, 36, 46, 0.14);
  --display: 'Iowan Old Style', 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif;
  --ui: ui-rounded, 'SF Pro Rounded', 'Nunito', 'Quicksand', system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
  --mono: ui-monospace, 'SFMono-Regular', Menlo, Consolas, monospace;
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--snow); color: var(--ink); font: 16px/1.55 var(--ui); }
a { color: var(--teal); }
img { max-width: 100%; height: auto; }
header { background: var(--night); color: var(--snow); padding: 56px 24px 40px; }
.wrap { max-width: 1180px; margin: 0 auto; padding: 0 24px; }
header .wrap { padding: 0; }
h1, h2, h3 { font-family: var(--display); font-weight: 600; line-height: 1.15; margin: 0 0 8px; }
h1 { font-size: clamp(32px, 5vw, 54px); }
h2 { font-size: 32px; margin-top: 8px; }
h3 { font-size: 21px; }
.lede { max-width: 760px; font-size: 18px; color: #dfe9ee; margin: 12px 0 28px; }
.stats { display: flex; flex-wrap: wrap; gap: 12px; }
.stat { background: var(--night-mid); border-radius: 14px; padding: 12px 16px; min-width: 128px; }
.stat b { display: block; font: 600 26px/1.1 var(--display); color: var(--gold); }
.stat span { font-size: 13px; color: #c9d9e0; }
nav.rail { position: sticky; top: 0; z-index: 5; background: rgba(255, 249, 239, 0.94); backdrop-filter: blur(6px); border-bottom: 1px solid var(--line); }
nav.rail ol { display: flex; gap: 6px; list-style: none; margin: 0 auto; padding: 10px 24px; max-width: 1180px; overflow-x: auto; }
nav.rail a { display: block; white-space: nowrap; text-decoration: none; color: var(--ink); padding: 6px 12px; border-radius: 999px; font-size: 14px; border: 1px solid var(--line); background: var(--paper); }
nav.rail a small { color: var(--ink-muted); }
nav.rail a.side { border-style: dashed; }
section { padding: 40px 0 8px; }
.era { border-top: 1px solid var(--line); }
.era-head { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr); gap: 32px; align-items: start; }
.era-head .when { font: 600 13px/1 var(--mono); letter-spacing: 0.04em; color: var(--teal); text-transform: uppercase; }
.era-head .side-tag { display: inline-block; margin-left: 8px; padding: 2px 8px; border-radius: 999px; background: var(--parchment); color: var(--ink-muted); font: 12px var(--ui); text-transform: none; letter-spacing: 0; }
.cover { margin: 0; border-radius: 16px; overflow: hidden; background: var(--parchment); box-shadow: 0 12px 30px rgba(14, 30, 38, 0.08); }
.cover img { display: block; width: 100%; height: auto; cursor: zoom-in; }
.cover figcaption, .shots figcaption { font-size: 13px; color: var(--ink-muted); padding: 6px 10px 8px; }
.shots { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 12px; margin: 20px 0 8px; }
.shots figure { margin: 0; background: var(--paper); border-radius: 12px; overflow: hidden; border: 1px solid var(--line); }
.shots img { display: block; width: 100%; aspect-ratio: 1180 / 820; object-fit: cover; cursor: zoom-in; background: var(--parchment); }
.badge { display: inline-block; font-size: 11px; padding: 1px 7px; border-radius: 999px; margin-right: 6px; vertical-align: 1px; background: var(--parchment); color: var(--ink-muted); }
.badge.rebuilt { background: #e4f2f4; color: var(--teal); }
.badge.capture { background: #e7f3ed; color: var(--evergreen); }
.badge.mockup { background: #fae9eb; color: var(--cranberry); }
.miles { list-style: none; padding: 0; margin: 16px 0 0; display: grid; gap: 10px; }
.miles li { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 14px; }
.miles .d { font: 13px/1.6 var(--mono); color: var(--ink-muted); }
.miles .t { font-weight: 650; }
.miles .w { color: var(--ink-muted); }
.miles .refs { font: 12px var(--mono); }
.miles .note { font-size: 13px; color: var(--cranberry); }
.ba { display: grid; gap: 18px; margin-top: 16px; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
.pair figure { margin: 0; }
.pair img { width: 100%; border-radius: 12px; display: block; cursor: zoom-in; }
.pair figcaption { font-size: 13px; color: var(--ink-muted); }
.strip { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(240px, 1fr); gap: 12px; overflow-x: auto; padding-bottom: 8px; }
.strip figure { margin: 0; }
.strip img { width: 100%; aspect-ratio: 1180 / 820; object-fit: cover; border-radius: 12px; display: block; cursor: zoom-in; background: var(--parchment); }
.strip figcaption { font-size: 13px; color: var(--ink-muted); }
.charts { display: grid; gap: 18px; margin-top: 12px; }
.chart { background: var(--paper); border: 1px solid var(--line); border-radius: 14px; padding: 14px 16px 6px; }
.chart h3 { font: 650 15px var(--ui); margin: 0 0 4px; }
.chart svg { width: 100%; height: auto; display: block; }
.chart .tip { font-size: 13px; color: var(--ink-muted); min-height: 1.5em; }
.notes { font-size: 14px; color: var(--ink-muted); }
.models { border-collapse: collapse; font-size: 14px; margin: 12px 0; }
.models td, .models th { padding: 4px 12px 4px 0; text-align: right; font-variant-numeric: tabular-nums; }
.models td:first-child, .models th:first-child { text-align: left; }
table.log { width: 100%; border-collapse: collapse; font-size: 14px; }
table.log td { border-top: 1px solid var(--line); padding: 7px 8px 7px 0; vertical-align: top; }
table.log td.d { font: 13px var(--mono); color: var(--ink-muted); white-space: nowrap; }
footer { padding: 32px 0 56px; color: var(--ink-muted); font-size: 14px; }
dialog { border: 0; padding: 0; background: transparent; max-width: 96vw; }
dialog::backdrop { background: rgba(11, 24, 32, 0.86); }
dialog img { max-width: 96vw; max-height: 86vh; display: block; border-radius: 10px; }
dialog p { color: var(--snow); text-align: center; margin: 8px 0 0; }
@media (max-width: 820px) { .era-head { grid-template-columns: 1fr; } .pair { grid-template-columns: 1fr; } .miles li { grid-template-columns: 1fr; gap: 0; } }
@media (prefers-reduced-motion: no-preference) { html { scroll-behavior: smooth; } }
</style>
</head>
<body>
<header><div class="wrap">
  <h1>${esc(title)}</h1>
  <p class="lede" id="lede"></p>
  <div class="stats" id="stats"></div>
</div></header>
<nav class="rail" aria-label="Eras"><ol id="rail"></ol></nav>
<main class="wrap">
  <section id="through-time"><h2>Home, era by era</h2><p class="notes">The same kind of screen in each era, in order. Click any picture to see it large.</p><div class="strip" id="strip"></div></section>
  <div id="eras"></div>
  <section id="spend" class="era"><h2>Work and compute, day by day</h2><div id="spend-body"></div></section>
  <section id="log" class="era"><h2>The whole timeline</h2><table class="log" id="log-table"></table></section>
</main>
<footer class="wrap" id="foot"></footer>
<dialog id="zoom"><img alt=""><p></p></dialog>
<script type="application/json" id="story-data">${data}</script>
<script>
(() => {
  const { timeline, spend } = JSON.parse(document.getElementById('story-data').textContent);
  const REPO = 'https://github.com/' + timeline.repo;
  const el = (tag, attrs = {}, ...kids) => {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v);
    }
    for (const k of kids) if (k != null) n.append(k);
    return n;
  };
  const fmt = (n) => n >= 1e9 ? (n / 1e9).toFixed(2) + ' B' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' M' : n >= 1e3 ? (n / 1e3).toFixed(1) + ' k' : String(n);
  const md = (d) => { const [, m, dd] = d.split('-'); return ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][Number(m) - 1] + ' ' + Number(dd); };
  const span = (e) => md(e.from) + (e.to ? ' – ' + md(e.to) : ' – now');

  const zoom = document.getElementById('zoom');
  const pic = (p, cls) => {
    const img = el('img', { src: p.src, alt: p.caption, loading: 'lazy', width: '1280', height: '890' });
    img.addEventListener('click', () => { zoom.querySelector('img').src = p.src; zoom.querySelector('p').textContent = p.caption; zoom.showModal(); });
    const cap = el('figcaption', {}, el('span', { class: 'badge ' + p.source, text: p.source }), p.caption);
    return el('figure', cls ? { class: cls } : {}, img, cap);
  };
  zoom.addEventListener('click', () => zoom.close());

  const byEra = Object.fromEntries(timeline.eras.map((e) => [e.id, timeline.entries.filter((x) => x.era === e.id)]));
  const picsOf = (id) => byEra[id].flatMap((x) => x.pictures);
  const firstDay = timeline.entries[0]?.date;
  const lastDay = timeline.entries.at(-1)?.date;

  document.getElementById('lede').textContent =
    'From an empty repo on ' + md(firstDay) + ' to a painted, plush, poke-able winter village: the eras ' + timeline.project +
    ' went through, with pictures from the time, old builds rebuilt and captured again, and the work and compute behind it.';
  const stats = document.getElementById('stats');
  const stat = (v, l) => stats.append(el('div', { class: 'stat' }, el('b', { text: v }), el('span', { text: l })));
  stat(String(timeline.eras.length), 'eras');
  stat(String(timeline.entries.filter((e) => e.kind === 'milestone').length), 'milestones');
  if (spend) {
    stat(String(spend.totals.commits), 'commits');
    stat(String(spend.totals.mergedPrs), 'merged PRs');
    stat(String(spend.totals.deployments), 'deployments');
    const tk = spend.totals.tokens;
    stat(fmt(tk.input + tk.output + tk.cacheRead + tk.cacheWrite), 'Claude Code tokens');
    stat('~$' + Math.round(spend.totals.usdEstimate).toLocaleString('en-US'), 'API-price estimate');
  }

  const rail = document.getElementById('rail');
  for (const e of timeline.eras) {
    rail.append(el('li', {}, el('a', { href: '#era-' + e.id, class: e.track === 'side' ? 'side' : '' }, e.title.split(':')[0].split(' (')[0] + ' ', el('small', { text: md(e.from) }))));
  }

  // Home, era by era: each main era's cover, then the newest capture of each target.
  const strip = document.getElementById('strip');
  for (const e of timeline.eras) {
    const p = e.cover ? picsOf(e.id).find((x) => x.src === e.cover) : picsOf(e.id)[0];
    if (p) strip.append(pic({ ...p, caption: e.title + ' (' + md(e.from) + '): ' + p.caption }));
  }

  const eras = document.getElementById('eras');
  for (const e of timeline.eras) {
    const entries = byEra[e.id];
    const pics = entries.flatMap((x) => x.pictures);
    const cover = (e.cover && pics.find((p) => p.src === e.cover)) || pics[0];
    const when = el('div', { class: 'when' }, span(e), e.track === 'side' ? el('span', { class: 'side-tag', text: 'spin-off' }) : null);
    const left = el('div', {}, when, el('h2', { text: e.title }), el('p', { text: e.summary }));
    for (const l of e.links) left.append(el('p', {}, el('a', { href: l.url, rel: 'noopener', text: l.label + ' ↗' })));
    const head = el('div', { class: 'era-head' }, left, cover ? pic(cover, 'cover') : el('p', { class: 'notes', text: 'No pictures from this era yet.' }));
    const sec = el('section', { class: 'era', id: 'era-' + e.id }, head);

    // Before and after: a "Before: X" picture next to an "After (mockup): X" or "After: X" one.
    const before = new Map(pics.filter((p) => /^Before: /.test(p.caption)).map((p) => [p.caption.replace(/^Before: /, ''), p]));
    const pairs = pics.filter((p) => /^After( \\(mockup\\))?: /.test(p.caption)).map((p) => [before.get(p.caption.replace(/^After( \\(mockup\\))?: /, '')), p]).filter(([b]) => b);
    if (pairs.length) {
      const ba = el('div', { class: 'ba' });
      for (const [b, a] of pairs) ba.append(el('div', { class: 'pair' }, pic(b), pic(a)));
      sec.append(el('h3', { text: 'Before and after' }), ba);
    }
    const paired = new Set(pairs.flat().map((p) => p.src));
    const rest = pics.filter((p) => p !== cover && !paired.has(p.src));
    if (rest.length) sec.append(el('div', { class: 'shots' }, ...rest.map((p) => pic(p))));

    const miles = el('ol', { class: 'miles' });
    for (const m of entries) {
      const refs = el('div', { class: 'refs' });
      m.prs.forEach((n, i) => { if (i) refs.append(' '); refs.append(el('a', { href: REPO + '/pull/' + n, text: '#' + n })); });
      if (!m.prs.length) m.commits.forEach((c, i) => { if (i) refs.append(' '); refs.append(el('a', { href: REPO + '/commit/' + c, text: c })); });
      const body = el('div', {}, el('div', { class: 't', text: m.title }), el('div', { class: 'w', text: m.what }), refs);
      if (m.note) body.append(el('div', { class: 'note', text: m.note }));
      miles.append(el('li', {}, el('div', { class: 'd', text: md(m.date) + (m.kind !== 'milestone' ? ' · ' + m.kind : '') }), body));
    }
    sec.append(el('h3', { text: 'What changed' }), miles);
    eras.append(sec);
  }

  // Spend: small bar charts sharing one day axis.
  const sb = document.getElementById('spend-body');
  if (!spend) sb.append(el('p', { class: 'notes', text: 'Run npm run story:spend to fill this in.' }));
  else {
    const days = spend.days;
    const NS = 'http://www.w3.org/2000/svg';
    const svgEl = (tag, attrs) => { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; };
    const chart = (title, key, color, label) => {
      const W = 1100, H = 150, L = 56, B = 22, T = 8;
      const max = Math.max(1, ...days.map((d) => d[key]));
      const bw = (W - L) / days.length;
      const svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + (H + B + T), role: 'img', 'aria-label': title });
      const tip = el('div', { class: 'tip', text: 'Total ' + label(days.reduce((n, d) => n + d[key], 0)) + '. Point at a bar for its day.' });
      for (const f of [0, 0.5, 1]) {
        const y = T + H - f * H;
        svg.append(svgEl('line', { x1: L, x2: W, y1: y, y2: y, stroke: 'rgba(18,36,46,0.12)' }));
        const t = svgEl('text', { x: L - 8, y: y + 4, 'text-anchor': 'end', 'font-size': 12, fill: '#3d525e' }); t.textContent = label(max * f); svg.append(t);
      }
      days.forEach((d, i) => {
        const h = (d[key] / max) * H;
        const r = svgEl('rect', { x: L + i * bw + bw * 0.15, y: T + H - h, width: bw * 0.7, height: Math.max(h, d[key] ? 1 : 0), fill: color, rx: 2 });
        const hit = svgEl('rect', { x: L + i * bw, y: T, width: bw, height: H, fill: 'transparent' });
        const show = () => { tip.textContent = md(d.date) + ': ' + label(d[key]); r.setAttribute('fill-opacity', '0.7'); };
        hit.addEventListener('mouseenter', show); hit.addEventListener('focus', show);
        hit.addEventListener('mouseleave', () => r.setAttribute('fill-opacity', '1'));
        svg.append(r, hit);
        if (i % 2 === 0 || days.length < 14) { const t = svgEl('text', { x: L + i * bw + bw / 2, y: T + H + 16, 'text-anchor': 'middle', 'font-size': 11, fill: '#3d525e' }); t.textContent = md(d.date); svg.append(t); }
      });
      return el('div', { class: 'chart' }, el('h3', { text: title }), svg, tip);
    };
    const n = (v) => Math.round(v).toLocaleString('en-US');
    sb.append(el('div', { class: 'charts' },
      chart('Commits per day', 'commits', '#185a68', n),
      chart('Claude Code tokens per day (input, output and cache)', 'tokens', '#c58b12', (v) => fmt(Math.round(v))),
      chart('Deployments per day (Vercel)', 'deployments', '#17593b', n),
    ));
    const models = el('table', { class: 'models' }, el('tr', {}, ...['Model', 'Replies', 'Output', 'Cache read', 'Cache write', 'Input'].map((h) => el('th', { text: h }))));
    for (const [m, t] of Object.entries(spend.totals.tokensByModel).sort((a, b) => b[1].cacheRead - a[1].cacheRead)) {
      models.append(el('tr', {}, el('td', { text: m }), ...[t.replies, t.output, t.cacheRead, t.cacheWrite, t.input].map((v) => el('td', { text: fmt(v) }))));
    }
    const makers = Object.entries(spend.totals.makers).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(' · ');
    sb.append(el('h3', { text: 'Claude Code tokens by model' }), models,
      el('p', { class: 'notes', text: 'Who made the commits: ' + makers + '.' }),
      el('p', { class: 'notes', text: 'Lines: +' + n(spend.totals.linesAdded) + ' / −' + n(spend.totals.linesRemoved) + '. Pictures generated and shipped: ' + spend.totals.imageGenerations + '. Estimated API cost of the Claude Code tokens: ~$' + n(spend.totals.usdEstimate) + ' at list prices checked ' + spend.prices.checked + '.' }),
      el('ul', { class: 'notes' }, ...spend.notes.map((t) => el('li', { text: t }))));
  }

  const log = document.getElementById('log-table');
  const eraTitle = Object.fromEntries(timeline.eras.map((e) => [e.id, e.title.split(':')[0].split(' (')[0]]));
  for (const m of timeline.entries) {
    log.append(el('tr', {}, el('td', { class: 'd', text: m.date }), el('td', { text: eraTitle[m.era] }), el('td', {}, el('b', { text: m.title }), ' ', m.what, m.pictures.length ? ' (' + m.pictures.length + ' pictures)' : '')));
  }
  document.getElementById('foot').textContent = 'Made by tools/story in ' + timeline.repo + ' · timeline updated ' + timeline.updated + (spend ? ' · spend generated ' + spend.generated : '') + ' · through ' + md(lastDay) + '.';
})();
</script>
</body>
</html>
`;
}

export function writePage(dir = STORY_DIR) {
  const timeline = readTimeline(join(dir, 'timeline.json'));
  const spendPath = join(dir, 'spend.json');
  const spend = existsSync(spendPath) ? JSON.parse(readFileSync(spendPath, 'utf8')) : null;
  writeFileSync(join(dir, 'index.html'), renderPage(timeline, spend));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  writePage();
  console.log('wrote docs/story/index.html');
}
