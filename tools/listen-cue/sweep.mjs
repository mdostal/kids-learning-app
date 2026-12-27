#!/usr/bin/env node
/*
 * The listening-cue sweep: every game, looked at and measured (backlog t-117; docs/dev.md "The
 * listening cue").
 *
 * While the guide speaks and taps wait, a curtain hangs in front of each answer; when taps open
 * the cue leaves completely (src/core/listenCue.ts). The cue finds the answers by itself, so this
 * sweep opens every game (the list the motion sweep uses) and checks that it found the right
 * things, in up to three situations: the first hearing, a round's question, and after a wrong try
 * (where a tap can reach one). For each it keeps a still of the wait and a still after the cue has
 * left, and checks, from its own measure of the scene (not the cue's):
 *
 *   a  every thing that takes a tap in the play area has a curtain, or lies under one;
 *   b  nothing that is not an answer has one: the bar's buttons and the guide, the speaker
 *      picture, a thing the view marked "not an answer" (cueMarks.ts), and no curtain hangs on
 *      nothing;
 *   c  what is seen and takes no tap (the question's own picture or word) is not under a curtain.
 *      A surface played on is the one exception: its model shape reads through the thin cloth
 *      (the sweep counts what lies under it, and the still shows it);
 *   d  after taps open nothing of the cue is left: no piece in the scene, data-cue-things 0 and
 *      data-cue "none", within 2.5 seconds;
 *   e  the bar's buttons are free and look it: a finger on each lands on the button, and the
 *      guide's bigger picture covers no other button.
 *
 * It exits 1 when a check fails, so it can gate a release. Output (--out): stills/<game>-<situation>-
 * hold.jpg and -after.jpg, sweep.json, and one contact sheet per kind of game (sheets/<kind>.jpg:
 * a row per game, hold and after side by side for each situation).
 *
 * It needs `npm run build` first. No window opens. Nothing is written outside --out.
 *
 *   node tools/listen-cue/sweep.mjs --out <dir> [--port 4409] [--dist dist] [--games a,b|n]
 *        [--workers 2] [--only first,ask,wrong] [--list]
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CANVAS_ARGS, KID_HOST, kidHostArgs, serveDist, sleep, slowFactor } from '../taps/harness.mjs';
import { arg, BAR, has, log, tapRight, tapWrong, untilOpen, visit } from './lib.mjs';

const root = resolve(new URL('../..', import.meta.url).pathname);
const out = resolve(arg('out', '/pantheon/scratch/kids-learning-app/listen-cue/sweep'));
const port = Number(arg('port', '4409'));
const dist = resolve(arg('dist', join(root, 'dist')));
const workers = Math.max(1, Number(arg('workers', '2')));
const wantGames = arg('games', '');
const only = new Set(arg('only', 'first,ask,wrong').split(','));

if (!existsSync(join(dist, 'index.html'))) throw new Error(`No build at ${dist}: run \`npm run build\` first.`);
mkdirSync(join(out, 'stills'), { recursive: true });
const slow = await slowFactor(0);
const server = await serveDist(dist, port);
const baseUrl = `http://${KID_HOST}:${port}/`;
const { chromium } = await import('@playwright/test');
const browser = await chromium.launch({ headless: true, args: [...CANVAS_ARGS, '--mute-audio', '--autoplay-policy=no-user-gesture-required', ...kidHostArgs(port)] });

/** Inside the panel: the play area and the bar row over it, where a view may have buttons of its own. */
const inPlay = (b) => b.y >= 124 && b.y <= 800 && b.x >= 44 && b.x <= 1136;
const inside = (p, b, pad = 4) => Math.abs(p.x - b.x) <= b.w / 2 + pad && Math.abs(p.y - b.y) <= b.h / 2 + pad;
const overlap = (a, b) => {
  const w = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const h = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
  return w > 0 && h > 0 ? w * h : 0;
};
const what = (t) => `${t.name || t.type}${t.key ? `[${t.key}]` : ''}${t.text ? ` "${t.text}"` : ''} at ${Math.round(t.x)},${Math.round(t.y)} (${Math.round(t.w)}x${Math.round(t.h)})`;

/** Checks a to c and e, from the facts of a game frozen in the middle of a wait. */
function checkHold(f) {
  const cloths = f.cue.filter((c) => (c.name === 'cue-cloth' || c.name === 'cue-surface') && c.alpha > 0.5);
  const surfaces = cloths.filter((c) => c.name === 'cue-surface');
  const small = cloths.filter((c) => c.name === 'cue-cloth');
  const taps = f.taps.filter((t) => !t.sheet && inPlay(t));
  const answers = taps.filter((t) => !t.marked);
  const a = answers.filter((t) => !cloths.some((c) => inside(t, c))).map((t) => `no curtain on ${what(t)}`);
  const b = [];
  for (const c of f.cue.filter((p) => /^cue-(cloth|surface|rod|pop|spark)$/.test(p.name) && p.alpha > 0.05)) {
    for (const bar of BAR) if (overlap(c, bar) > 0) b.push(`${c.name} lies on the bar's ${bar.id} button`);
    if (f.speaker && overlap(c, f.speaker) > 0) b.push(`${c.name} lies on the speaker picture`);
    for (const spot of f.free ?? []) if (overlap(c, spot) > 0) b.push(`${c.name} lies on a spot the view keeps free at ${Math.round(spot.x)},${Math.round(spot.y)}`);
  }
  for (const t of taps.filter((x) => x.marked)) if (small.some((c) => inside(t, c, 0))) b.push(`a curtain on ${what(t)}, which the view marked as not an answer`);
  for (const c of small) if (!answers.some((t) => inside(t, c))) b.push(`a curtain on nothing at ${Math.round(c.x)},${Math.round(c.y)} (${Math.round(c.w)}x${Math.round(c.h)})`);
  // Seen and not part of an answer: its middle is in no answer's own box.
  // The guide's own little picture in a walk game goes to the thing a child tapped and stands beside it. She is
  // not the question, and the thin cloth on the thing next to her hides nothing that was asked: counted, not a fault.
  const walkers = f.seen.filter((s) => s.key === 'guide');
  const loose = f.seen.filter((s) => s.key !== 'guide' && inPlay(s) && !answers.some((t) => inside(s, t, 0)));
  const c = loose.filter((s) => small.some((k) => overlap(s, k) > 0.25 * s.w * s.h)).map((s) => `a curtain over ${what(s)}, which takes no tap`);
  const underSurface = loose.filter((s) => surfaces.some((k) => inside(s, k, 0))).length;
  const e = [];
  for (const bar of BAR) {
    const top = f.under.find((u) => u.id === bar.id)?.top ?? '';
    // Play is not on every game's bar, and a game opened from the home map has no "?" beside a cloud: only a button that is there is checked.
    if (top !== bar.name && f.barNames.includes(bar.name)) e.push(`a finger on the bar's ${bar.id} button lands on "${top || 'nothing'}"`);
  }
  // A spot the view keeps free (the jigsaw's finished picture button) is free as the bar is.
  for (const spot of f.free ?? []) if (!spot.top || spot.top === 'listen-shield') e.push(`a finger on the kept-free spot at ${Math.round(spot.x)},${Math.round(spot.y)} lands on "${spot.top || 'nothing'}"`);
  const copy = f.cue.find((p) => p.name === 'cue-guide');
  if (copy) for (const bar of BAR.filter((x) => x.id !== 'guide')) if (inside(bar, copy, 0)) e.push(`the guide's bigger picture covers the ${bar.id} button`);
  return { a, b, c, e, counts: { answers: answers.length, curtains: small.length, surfaces: surfaces.length, marked: taps.length - answers.length, underSurface, walkerUnderCloth: walkers.filter((s) => small.some((k) => overlap(s, k) > 0.25 * s.w * s.h)).length } };
}

async function barNames(v) {
  return v.page.evaluate((names) => {
    const sc = window.__klaGame.scene.getScene('activity');
    return names.filter((n) => sc.children.getByName(n)?.input?.enabled);
  }, BAR.map((b) => b.name));
}

/** One wait of one game: the still and the checks in the middle of it, then the still and check d after it. */
async function look(v, kind, situation, midMs) {
  const base = join(out, 'stills', `${kind}-${situation}`);
  const held = await v.when('listen', 'hold', midMs, 8000);
  const before = await v.marks();
  if (!held || before.listen !== 'hold') return { reached: false, why: 'the wait was over before it could be pictured' };
  const names = await barNames(v);
  const facts = await v.frozen(async () => {
    await v.picture(`${base}-hold.jpg`);
    return v.facts();
  });
  const checks = checkHold({ ...facts, barNames: names });
  if (!(await untilOpen(v))) return { reached: true, form: before.cue, ...checks, d: ['taps never opened'], stills: { hold: `stills/${kind}-${situation}-hold.jpg` } };
  // d: gone within 2.5 seconds, by the marks and by counting the scene.
  const gone = await v.when('cue', 'none', 0, 2500);
  await sleep(120);
  const after = await v.frozen(async () => {
    await v.picture(`${base}-after.jpg`);
    return { facts: await v.facts(), marks: await v.marks() };
  });
  const d = [];
  if (!gone) d.push(`data-cue is still "${after.marks.cue}" 2.5 s after taps opened`);
  // A new wait may have begun since (a game that speaks again at once): then the cue is rightly back.
  if (after.marks.listen === 'open') {
    if (after.facts.cue.length) d.push(`${after.facts.cue.length} piece(s) of the cue left in the scene: ${[...new Set(after.facts.cue.map((c) => c.name))].join(', ')}`);
    if (after.marks.things !== 0) d.push(`data-cue-things is ${after.marks.things}`);
  }
  return { reached: true, form: before.cue, ...checks, d, holdMs: after.marks.holdMs, stills: { hold: `stills/${kind}-${situation}-hold.jpg`, after: `stills/${kind}-${situation}-after.jpg` } };
}

async function sweepGame(v, game) {
  const r = { kind: game.kind, family: '', situations: {} };
  await v.open(game.kind, { first: true, sound: true });
  r.family = (await v.marks()).family ?? '';
  if (only.has('first')) r.situations.first = await look(v, game.kind, 'first', 1800);
  else await untilOpen(v);
  await v.when('cue', 'none', 0, 3000);
  await sleep(500 * slow);
  if (only.has('wrong')) {
    if (await tapWrong(v)) r.situations.wrong = await look(v, game.kind, 'wrong', 750);
    else r.situations.wrong = { reached: false, why: 'no wrong try to be had by a tap' };
    await untilOpen(v);
    await sleep(700 * slow);
  }
  if (only.has('ask')) {
    if (await tapRight(v)) r.situations.ask = await look(v, game.kind, 'ask', 450);
    else r.situations.ask = { reached: false, why: 'no next question after a tap on the marked answer' };
  }
  return r;
}

// ---- the run -----------------------------------------------------------------------------------
const first = await visit(browser, { baseUrl, slow });
const all = await first.page.evaluate(() => window.__klaGames());
// One entry per kind: the same game at another sign runs the same code.
const games = [...new Map(all.map((g) => [g.kind, g])).values()];
await first.close();
if (has('list')) {
  console.log(`games (${games.length}):\n  ${games.map((g) => g.kind).join(' ')}`);
  await browser.close();
  server.close();
  process.exit(0);
}
const jobs = /^\d+$/.test(wantGames) ? games.slice(0, Number(wantGames)) : wantGames ? games.filter((g) => wantGames.split(',').includes(g.kind)) : [...games];
log(`listening-cue sweep: ${jobs.length} games, ${workers} at once, waits x${slow}`);
const results = [];
const LETTERS = ['a', 'b', 'c', 'd', 'e'];
const faultsOf = (s) => (s?.reached ? LETTERS.flatMap((k) => (s[k] ?? []).map((m) => `${k}: ${m}`)) : []);

async function worker() {
  let v = null;
  for (;;) {
    const game = jobs.shift();
    if (!game) break;
    let r;
    try {
      v ??= await visit(browser, { baseUrl, slow });
      r = await sweepGame(v, game);
      if (v.errors.length) r.pageErrors = v.errors.splice(0);
    } catch (e) {
      r = { kind: game.kind, family: '', situations: {}, error: String(e?.message ?? e).split('\n')[0] };
      await v?.close().catch(() => undefined);
      v = null;
    }
    results.push(r);
    const faults = Object.entries(r.situations).flatMap(([name, s]) => faultsOf(s).map((m) => `${name} ${m}`));
    const got = Object.entries(r.situations).map(([name, s]) => (s.reached ? name : `${name}:-`)).join(' ');
    log(`${r.error ? 'NOT RUN' : faults.length ? `FAULT x${faults.length}` : 'ok'.padEnd(7)} ${game.kind} [${got}]${r.error ? `: ${r.error}` : ''}`);
    for (const m of faults.slice(0, 8)) log(`          ${m}`);
  }
  await v?.close().catch(() => undefined);
}
await Promise.all(Array.from({ length: workers }, worker));
await browser.close();
server.close();

// ---- the table ---------------------------------------------------------------------------------
results.sort((a, b) => a.family.localeCompare(b.family) || a.kind.localeCompare(b.kind));
const totals = Object.fromEntries(LETTERS.map((k) => [k, { checked: 0, failed: 0 }]));
const reached = { first: 0, ask: 0, wrong: 0 };
for (const r of results)
  for (const [name, s] of Object.entries(r.situations)) {
    if (!s.reached) continue;
    reached[name]++;
    for (const k of LETTERS) {
      totals[k].checked++;
      if ((s[k] ?? []).length) totals[k].failed++;
    }
  }
const notRun = results.filter((r) => r.error);
writeFileSync(join(out, 'sweep.json'), JSON.stringify({ at: new Date().toISOString(), slow, games: results.length, reached, totals, results }, null, 1));

// ---- the contact sheets: one per kind of game ----------------------------------------------------
const sharp = (await import('sharp')).default;
const W = 354;
const H = 246;
const LABEL = 30;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
mkdirSync(join(out, 'sheets'), { recursive: true });
const sheets = [];
for (const family of [...new Set(results.map((r) => r.family || 'not run'))]) {
  const rows = results.filter((r) => (r.family || 'not run') === family);
  const cols = ['first', 'ask', 'wrong'].filter((s) => only.has(s));
  const width = cols.length * 2 * (W + 4) + 8;
  const height = 40 + rows.length * (H + LABEL + 6);
  const parts = [];
  const text = [`<text x="8" y="27" font-size="22" font-weight="bold">${esc(family)}: ${rows.length} game(s). For each: the wait | after it, at the first hearing${cols.includes('ask') ? ', a round\'s question' : ''}${cols.includes('wrong') ? ', a wrong try' : ''}</text>`];
  for (const [ri, r] of rows.entries()) {
    const y = 40 + ri * (H + LABEL + 6);
    const faults = Object.entries(r.situations).flatMap(([name, s]) => faultsOf(s).map((m) => `${name} ${m.slice(0, 1)}`));
    text.push(`<text x="8" y="${y + 21}" font-size="18" font-weight="bold" fill="${faults.length || r.error ? '#b3261e' : '#1d2433'}">${esc(r.kind)}${r.error ? ` NOT RUN: ${esc(r.error.slice(0, 80))}` : faults.length ? ` FAULTS: ${esc([...new Set(faults)].join(', '))}` : ''}</text>`);
    for (const [ci, name] of cols.entries()) {
      const s = r.situations[name];
      for (const [mi, moment] of ['hold', 'after'].entries()) {
        const x = 4 + (ci * 2 + mi) * (W + 4);
        const file = s?.stills?.[moment];
        if (file && existsSync(join(out, file))) parts.push({ input: await sharp(join(out, file)).resize(W, H).toBuffer(), left: x, top: y + LABEL });
        else text.push(`<text x="${x + 12}" y="${y + LABEL + H / 2}" font-size="15" fill="#5b6475">${esc(s?.why ?? (moment === 'after' ? 'no still' : 'not looked at')).slice(0, 44)}</text>`);
      }
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" font-family="sans-serif" fill="#1d2433">${text.join('')}</svg>`;
  const file = join(out, 'sheets', `${family}.jpg`);
  await sharp({ create: { width, height, channels: 3, background: '#fffaf0' } })
    .composite([...parts, { input: Buffer.from(svg), left: 0, top: 0 }])
    .jpeg({ quality: 80 })
    .toFile(file);
  sheets.push(`sheets/${family}.jpg`);
}

const failed = LETTERS.reduce((n, k) => n + totals[k].failed, 0);
console.log(`\n${results.length - notRun.length} games swept (${notRun.length} not run). Waits looked at: first hearing ${reached.first}, a round's question ${reached.ask}, a wrong try ${reached.wrong}.`);
for (const k of LETTERS) console.log(`  ${k}: ${totals[k].checked - totals[k].failed} of ${totals[k].checked} passed`);
console.log(`Report: ${join(out, 'sweep.json')}; ${sheets.length} contact sheets in ${join(out, 'sheets')}`);
if (failed) process.exit(1);
if (notRun.length > results.length * 0.2) process.exit(2);
