/*
 * The tap sweep's report (tools/taps/sweep.mjs): report.json with everything, and index.html, a page a person
 * can scan: counts per screen, then every dead tap and every flagged thing with its before/after crop.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Counts for one screen's things. */
export function countsOf(things) {
  const c = { tapped: 0, works: 0, dead: 0, walkOnly: 0, pixelsOnly: 0, skipped: 0, looks: 0, looksDead: 0, small: 0, smallHit: 0, covered: 0, errors: 0 };
  for (const t of things) {
    if (t.response === 'skipped' || t.response === 'not-tapped') c.skipped++;
    else if (t.response === 'error') c.errors++;
    else if (['works', 'dead', 'walk-only', 'pixels-only'].includes(t.response)) {
      c.tapped++;
      if (t.response === 'works') c.works++;
      if (t.response === 'pixels-only') c.pixelsOnly++;
      if (t.kind === 'looks-tappable') {
        c.looks++;
        if (t.response !== 'works') c.looksDead++;
      } else if (t.response === 'dead') c.dead++;
      else if (t.response === 'walk-only') c.walkOnly++;
    }
    for (const f of t.flags ?? []) {
      if (f.kind === 'too-small') c.small++;
      if (f.kind === 'hit-smaller-than-picture') c.smallHit++;
      if (f.kind === 'covered') c.covered++;
    }
  }
  return c;
}

/** A thing worth a person's look: a dead tap, a tap that only walked, a flag, or a looks-tappable that did nothing. */
export function isFinding(t) {
  if (t.response === 'skipped' || t.response === 'not-tapped') return false;
  if (t.kind === 'looks-tappable') return t.response !== 'works';
  return t.response === 'dead' || t.response === 'walk-only' || (t.flags ?? []).length > 0;
}

export async function writeReport(out, run) {
  const rows = run.results.map((r) => ({ id: r.id, title: r.title, reached: r.reached, why: r.why, ms: r.ms, counts: countsOf(r.things) }));
  const total = rows.reduce(
    (a, r) => {
      for (const [k, v] of Object.entries(r.counts)) a[k] = (a[k] ?? 0) + v;
      return a;
    },
    {},
  );
  writeFileSync(join(out, 'report.json'), JSON.stringify({ ...run, summary: { screens: rows, total } }, null, 1));

  const head = `<tr><th>Screen</th><th>Tapped</th><th>Works</th><th>Dead</th><th>Only walked</th><th>Looks tappable, did nothing</th><th>Under 44 px</th><th>Hit smaller than picture</th><th>Covered</th><th>Skipped</th><th>Errors</th><th>Time</th></tr>`;
  const line = (r) =>
    r.reached
      ? `<tr><td><a href="#${esc(r.id)}">${esc(r.id)}</a></td><td>${r.counts.tapped}</td><td>${r.counts.works}</td><td class="${r.counts.dead ? 'bad' : ''}">${r.counts.dead}</td><td>${r.counts.walkOnly}</td><td class="${r.counts.looksDead ? 'bad' : ''}">${r.counts.looksDead} of ${r.counts.looks}</td><td>${r.counts.small}</td><td>${r.counts.smallHit}</td><td>${r.counts.covered}</td><td>${r.counts.skipped}</td><td>${r.counts.errors}</td><td>${Math.round(r.ms / 1000)} s</td></tr>`
      : `<tr><td>${esc(r.id)}</td><td colspan="11" class="muted">not reached: ${esc(r.why)}</td></tr>`;
  const sections = run.results
    .filter((r) => r.reached)
    .map((r) => {
      const finds = r.things.filter(isFinding);
      const cards = finds
        .map(
          (t) => `<div class="card">
  ${t.crop ? `<img src="${esc(t.crop)}" alt="">` : ''}
  <div><b>${esc(t.response)}</b> · ${esc(t.kind)} · <code>${esc(t.scene)}:${esc(t.name || t.texture || t.label || t.type)}</code>${t.label && t.name ? ` “${esc(t.label)}”` : ''}</div>
  <div class="muted">tap at ${t.tappedAt ? `${t.tappedAt.x},${t.tappedAt.y}` : '-'} · hit ${t.hit ? `${t.hit.w}×${t.hit.h}` : '-'}${t.picture ? ` · picture ${esc(t.picture)}` : ''}${t.signals?.length ? ` · ${esc(t.signals.join(' '))}` : ''}${t.walk?.length ? ' · the guide walked' : ''}</div>
  ${(t.flags ?? []).map((f) => `<div class="flag">${esc(f.kind)}: ${esc(f.note)}</div>`).join('')}
</div>`,
        )
        .join('\n');
      const all = r.things
        .map((t) => `<tr><td>${esc(t.response)}</td><td>${esc(t.kind)}</td><td><code>${esc(t.scene)}:${esc(t.name || t.texture || t.label || t.type)}</code></td><td>${esc((t.signals ?? []).join(' ') || t.why || '')}</td><td>${esc((t.flags ?? []).map((f) => f.kind).join(', '))}</td></tr>`)
        .join('');
      return `<section id="${esc(r.id)}"><h2>${esc(r.id)} <span class="muted">${esc(r.title)}</span></h2>
${r.shot ? `<img class="shot" src="${esc(r.shot)}" alt="">` : ''}
<p class="muted">scenes ${esc((r.scenes ?? []).join(', '))}${r.errors?.length ? ` · page errors: ${esc(r.errors.join(' | '))}` : ''}</p>
${finds.length ? `<div class="cards">${cards}</div>` : '<p>Nothing to look at here.</p>'}
<details><summary>Every thing on this screen (${r.things.length})</summary><table>${all}</table></details></section>`;
    })
    .join('\n');
  const html = `<!doctype html><meta charset="utf-8"><title>Tap sweep ${esc(run.started)}</title>
<style>body{font:14px system-ui,sans-serif;margin:24px;color:#222}table{border-collapse:collapse}td,th{border:1px solid #ddd;padding:4px 8px;text-align:left}.bad{background:#ffe1e1;font-weight:bold}.muted{color:#777}.cards{display:flex;flex-wrap:wrap;gap:12px}.card{border:1px solid #ddd;border-radius:8px;padding:8px;max-width:520px}.card img{max-width:500px;display:block;margin-bottom:6px}.flag{color:#b3261e}.shot{max-width:590px;border:1px solid #ccc}code{font-size:12px}</style>
<h1>Tap sweep</h1>
<p class="muted">${esc(run.url)} · ${esc(run.view)} · ${esc(run.renderer)} · started ${esc(run.started)}${run.finished ? ` · finished ${esc(run.finished)}` : ' · still running'} · waits ×${run.slow}</p>
<p>“Dead” is an interactive thing whose tap changed nothing that can be seen or heard. “Only walked” is a tap that only walked the guide over. “Looks tappable” is a picture of a sign, friend, treasure, critter or toy with nothing interactive on it.</p>
<table>${head}${rows.map(line).join('')}<tr><th>All</th><th>${total.tapped ?? 0}</th><th>${total.works ?? 0}</th><th>${total.dead ?? 0}</th><th>${total.walkOnly ?? 0}</th><th>${total.looksDead ?? 0} of ${total.looks ?? 0}</th><th>${total.small ?? 0}</th><th>${total.smallHit ?? 0}</th><th>${total.covered ?? 0}</th><th>${total.skipped ?? 0}</th><th>${total.errors ?? 0}</th><th></th></tr></table>
${sections}`;
  writeFileSync(join(out, 'index.html'), html);
  return `screens ${rows.filter((r) => r.reached).length}/${rows.length} reached; tapped ${total.tapped ?? 0}: works ${total.works ?? 0}, dead ${total.dead ?? 0}, only walked ${total.walkOnly ?? 0}, looks tappable but did nothing ${total.looksDead ?? 0}/${total.looks ?? 0}; under 44 px ${total.small ?? 0}, hit smaller than picture ${total.smallHit ?? 0}, covered ${total.covered ?? 0}`;
}
