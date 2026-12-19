#!/usr/bin/env node
/*
 * The layout sweep's report (tools/layout/sweep.mjs): report.json with everything, and index.html, a page a
 * person can scan: faults per screen and window size, then every finding with its crop. Findings about the home
 * map's own art (signs, games, critters, houses) are listed apart, for the founder, who arranges the home map in
 * Dev Mode; "info" findings (a list that scrolls) are listed but not counted as faults.
 *
 * Also a command, for a sweep split into runs and for before / after:
 *   node tools/layout/report.mjs merge <out dir> <report.json>...          one report from several runs
 *   node tools/layout/report.mjs compare <before.json> <after.json> <out>  the after report, with before / after counts
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Counts for one screen at one window size. */
export function countsOf(result) {
  const c = { faults: 0, home: 0, info: 0, byKind: {} };
  for (const f of result.findings ?? []) {
    if (f.info) c.info++;
    else if (f.home) c.home++;
    else {
      c.faults++;
      c.byKind[f.kind] = (c.byKind[f.kind] ?? 0) + 1;
    }
  }
  return c;
}

const rowKey = (r) => `${r.id}@${r.view}`;

/** Before / after fault counts per screen and window size: [{ id, view, before, after }]. */
export function compareReports(before, after) {
  const old = new Map(before.results.filter((r) => r.reached).map((r) => [rowKey(r), countsOf(r)]));
  const now = new Map(after.results.filter((r) => r.reached).map((r) => [rowKey(r), countsOf(r)]));
  const keys = [...new Set([...old.keys(), ...now.keys()])].sort();
  return keys.map((k) => {
    const [id, view] = k.split('@');
    return { id, view, before: old.get(k)?.faults ?? null, after: now.get(k)?.faults ?? null, beforeHome: old.get(k)?.home ?? null, afterHome: now.get(k)?.home ?? null };
  });
}

function findingHtml(f) {
  return `<div class="f${f.home ? ' home' : ''}${f.info ? ' info' : ''}">
  ${f.crop ? `<a href="${esc(f.crop)}"><img src="${esc(f.crop)}" loading="lazy"></a>` : ''}
  <div><b>${esc(f.kind)}</b>${f.home ? ' <i>home map: for the founder</i>' : ''}${f.info ? ' <i>info</i>' : ''}<br>${esc(f.note)}<br><small>${f.about.map(esc).join(' · ')}</small></div>
</div>`;
}

/** Write report.json and index.html into `out`; returns a one-paragraph summary. */
export function writeReport(out, report) {
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, 'report.json'), JSON.stringify(report, null, 1));
  const results = report.results.slice().sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : a.view < b.view ? -1 : 1));
  const views = [...new Set(results.map((r) => r.view))];
  const ids = [...new Set(results.map((r) => r.id))];
  const at = new Map(results.map((r) => [rowKey(r), r]));
  let faults = 0;
  let home = 0;
  let info = 0;
  let reached = 0;
  for (const r of results) {
    if (!r.reached) continue;
    reached++;
    const c = countsOf(r);
    faults += c.faults;
    home += c.home;
    info += c.info;
  }
  const cmp = new Map((report.compare ?? []).map((c) => [`${c.id}@${c.view}`, c]));
  const cell = (id, view) => {
    const r = at.get(`${id}@${view}`);
    if (!r) return '<td></td>';
    if (!r.reached) return `<td class="miss" title="${esc(r.why)}">not reached</td>`;
    const c = countsOf(r);
    const was = cmp.get(`${id}@${view}`);
    const before = was && was.before !== null && was.before !== c.faults ? `<s>${was.before}</s> ` : '';
    return `<td class="${c.faults ? 'bad' : 'ok'}"><a href="#${esc(rowKey(r))}">${before}${c.faults}</a>${c.home ? ` <span class="h">+${c.home} home</span>` : ''}${c.info ? ` <span class="i">${c.info} info</span>` : ''}</td>`;
  };
  const table = `<table><tr><th>screen</th>${views.map((v) => `<th>${esc(v)}</th>`).join('')}</tr>
${ids.map((id) => `<tr><td>${esc(id)}</td>${views.map((v) => cell(id, v)).join('')}</tr>`).join('\n')}</table>`;
  const sections = results
    .filter((r) => r.reached && r.findings.length)
    .map(
      (r) => `<h3 id="${esc(rowKey(r))}">${esc(r.title)} <small>${esc(r.id)} @ ${esc(r.view)}</small></h3>
<p><a href="${esc(r.shot)}"><img class="shot" src="${esc(r.shot)}" loading="lazy"></a></p>
${r.findings
  .slice()
  .sort((a, b) => Number(!!a.home) - Number(!!b.home) || Number(!!a.info) - Number(!!b.info))
  .map(findingHtml)
  .join('\n')}`,
    )
    .join('\n');
  const summary = `${results.length} screen looks (${reached} reached) at ${views.join(', ')}: ${faults} layout faults, ${home} on the home map (for the founder), ${info} info.`;
  const html = `<!doctype html><meta charset="utf-8"><title>Layout sweep</title>
<style>
body{font:15px/1.4 system-ui,sans-serif;margin:24px;color:#2b3a55}
table{border-collapse:collapse;margin:12px 0}td,th{border:1px solid #ddd;padding:3px 8px;text-align:left}
td.bad a{color:#b91c1c;font-weight:700}td.ok a{color:#15803d}td.miss{color:#888}
.h{color:#a16207}.i{color:#64748b}s{color:#888}
.f{display:flex;gap:12px;align-items:flex-start;margin:8px 0;padding:8px;border:1px solid #eee;border-radius:8px}
.f img{max-width:420px;max-height:260px;border:1px solid #ccc}.f.home{background:#fffbeb}.f.info{background:#f8fafc}
img.shot{max-width:600px;border:1px solid #ccc}
</style>
<h1>Layout sweep</h1>
<p>${esc(summary)}<br><small>${esc(report.url)} · ${esc(report.renderer)} · tolerance ${esc(report.tolerance)} px · ${esc(report.started)}${report.finished ? ` to ${esc(report.finished)}` : ' (running)'}</small></p>
<p>Faults per screen and window size (struck out: the count before, from the compared report). "home": findings about the home map's own art, for the founder to arrange in Dev Mode. "info": a box that scrolls.</p>
${table}
${sections}`;
  writeFileSync(join(out, 'index.html'), html);
  return summary;
}

/** One report from several runs' report.json (their crops are linked where they are). */
export function mergeReports(out, files) {
  const reports = files.map((f) => ({ file: resolve(f), r: JSON.parse(readFileSync(f, 'utf8')) }));
  const results = [];
  for (const { file, r } of reports) {
    const rel = relative(out, dirname(file));
    const fix = (p) => (p && rel ? join(rel, p) : p);
    for (const x of r.results) results.push({ ...x, shot: fix(x.shot), findings: x.findings.map((f) => ({ ...f, crop: fix(f.crop) })) });
  }
  const first = reports[0].r;
  return { ...first, started: reports.map((x) => x.r.started).sort()[0], finished: reports.map((x) => x.r.finished ?? '').sort().pop(), views: [...new Set(reports.flatMap((x) => x.r.views ?? []))], merged: files.map((f) => basename(dirname(resolve(f)))), results };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...rest] = process.argv.slice(2);
  if (cmd === 'merge') {
    const out = resolve(rest[0]);
    const merged = mergeReports(out, rest.slice(1));
    console.log(writeReport(out, merged));
  } else if (cmd === 'compare') {
    const [beforeFile, afterFile, outDir] = rest;
    const before = JSON.parse(readFileSync(beforeFile, 'utf8'));
    const out = resolve(outDir);
    const after = mergeReports(out, [afterFile]);
    after.compare = compareReports(before, after);
    console.log(writeReport(out, after));
    for (const c of after.compare) if (c.before !== c.after) console.log(`  ${c.id} @ ${c.view}: ${c.before ?? '-'} -> ${c.after ?? '-'}`);
  } else {
    console.log('usage: node tools/layout/report.mjs merge <out dir> <report.json>...\n       node tools/layout/report.mjs compare <before.json> <after.json> <out dir>');
  }
}
