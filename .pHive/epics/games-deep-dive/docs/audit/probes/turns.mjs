import { readFileSync } from 'node:fs';
const root = '/pantheon/code/worktrees/kids-learning-app/games-deep-dive/';
const ARC_STEP = 6, CURVE_STEPS = 12;
function cubic(p0, c1, c2, p) { const out = []; for (let i = 1; i <= CURVE_STEPS; i++) { const t = i / CURVE_STEPS, u = 1 - t; out.push({ x: u*u*u*p0.x + 3*u*u*t*c1.x + 3*u*t*t*c2.x + t*t*t*p.x, y: u*u*u*p0.y + 3*u*u*t*c1.y + 3*u*t*t*c2.y + t*t*t*p.y }); } return out; }
function pts(stroke) { const out = []; let last = { x: 0, y: 0 }; for (const it of stroke) { const p = []; if (it[0] === 'arc') { const [, cx, cy, rx, ry, from, to] = it; const n = Math.max(2, Math.ceil(Math.abs(to - from) / ARC_STEP)); for (let i = 0; i <= n; i++) { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; p.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) }); } } else if (it[0] === 'curve') { const [, x1, y1, x2, y2, x, y] = it; p.push(...cubic(last, { x: x1, y: y1 }, { x: x2, y: y2 }, { x, y })); } else p.push({ x: it[0], y: it[1] }); if (p.length) last = p[p.length - 1]; out.push(...p); } return out; }
function turns(p) { const out = []; const q = p.filter((a, i) => i === 0 || Math.hypot(a.x - p[i-1].x, a.y - p[i-1].y) > 0.01); for (let i = 1; i < q.length - 1; i++) { const a = Math.atan2(q[i].y - q[i-1].y, q[i].x - q[i-1].x), b = Math.atan2(q[i+1].y - q[i].y, q[i+1].x - q[i].x); let d = Math.abs(b - a) * 180 / Math.PI; if (d > 180) d = 360 - d; out.push(d); } return out; }
const lines = [];
for (const style of ['print', 'cursive']) {
  const g = JSON.parse(readFileSync(root + `content/letters/${style}.json`, 'utf8')).glyphs;
  const buckets = { '25-60': [], '60-100': [], '100-140': [], '140-165': [], '165-180': [] };
  let multi = 0, meetOnly = 0, total = 0;
  for (const [ch, d] of Object.entries(g)) {
    total++;
    const strokes = d.strokes.map(pts);
    const sharp = strokes.flatMap(turns).filter((t) => t >= 25);
    if (strokes.length > 1) multi++;
    // a glyph whose strokes touch (an end of one within 3 units of another stroke) but with no in-stroke turn of 60+
    const touch = strokes.some((s, i) => [s[0], s[s.length - 1]].some((e) => strokes.some((o, j) => j !== i && o.some((p) => Math.hypot(p.x - e.x, p.y - e.y) < 3))));
    if (touch && !sharp.some((t) => t >= 60)) meetOnly++;
    for (const t of sharp) { const k = t < 60 ? '25-60' : t < 100 ? '60-100' : t < 140 ? '100-140' : t < 165 ? '140-165' : '165-180'; buckets[k].push(`${ch}:${t.toFixed(0)}`); }
  }
  lines.push(`${style}: ${total} glyphs, ${multi} with more than one stroke, ${meetOnly} whose strokes meet but hold no in-stroke turn of 60 degrees or more`);
  for (const [k, v] of Object.entries(buckets)) lines.push(`  turns ${k} deg: ${v.length}  ${v.slice(0, 60).join(' ')}`);
}
console.log(lines.join('\n'));
