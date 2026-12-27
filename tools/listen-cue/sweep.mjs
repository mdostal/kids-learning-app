#!/usr/bin/env node
/*
 * The listening-cue sweep: every game, looked at and measured (backlog t-117; docs/dev.md "The
 * listening cue").
 *
 * The rule it holds the cue to: a curtain is down if and only if a tap on that thing would be held,
 * and nothing she must read is ever hidden (src/core/listenCue.ts).
 *
 * It opens every game (the list the motion sweep uses) and reaches up to six waits in each: the
 * first hearing, a wrong try, a round's question, a wait in the middle of a round (a card's word, a
 * count, "A match!"), a wrong try made by a drag (the drag games), and the wait a tap on the
 * question's own picture starts. A wait is reached the way a child reaches it (a tap, a drag); where
 * no tap leads to one it is started with the scene's own call (`hear`, `holdAfterWrong`,
 * `sayAndWait`), and the report says which. The game is frozen in the middle of each wait and
 * pictured, and again after the cue has left.
 *
 * What takes a tap, what is drawn of the cue and how much each piece hides are measured by this
 * tool from the scene (lib.mjs), not taken from the cue. Seven checks:
 *
 *   a  every thing that takes a tap in the play area has a curtain, or lies under one; and nothing
 *      a view marked "not an answer" is one: a tap on it must not be judged by the game;
 *   b  nothing that is not an answer has one: the bar's buttons and the guide, the speaker picture,
 *      a spot a view keeps free, a thing a view marked "not an answer", and no curtain on nothing;
 *   c  what is seen and takes no tap (the question's own picture or word) is not under a curtain. A
 *      surface played on is the one exception: its model shape reads through the thin cloth;
 *   d  after taps open nothing of the cue is left, by the marks and by counting the scene, within
 *      2.5 seconds;
 *   e  the bar's buttons are free and look it: a finger on each lands on the button, and the
 *      guide's bigger picture covers no other button;
 *   f  no solid part of the cue lies on an answer, on the question, or on anything read: at no
 *      point of any of them is more than half of what is under the cue covered (measured from the
 *      pixels of the cue's own pictures as they are drawn);
 *   g  500 ms after the sheet that holds the taps is down, on the game's own clock, no piece of the
 *      cue is drawn.
 *
 * It exits 1 when a check fails, so it can gate a release. Output (--out): stills/<game>-<wait>-
 * hold.jpg and -after.jpg, sweep.json, not-answers.txt (every thing marked "not an answer", game by
 * game, and what a tap on it did), and one contact sheet per kind of game (sheets/<kind>.jpg).
 *
 * It needs `npm run build` first. No window opens. Nothing is written outside --out.
 *
 *   node tools/listen-cue/sweep.mjs --out <dir> [--port 4409] [--dist dist] [--games a,b|n]
 *        [--workers 2] [--only first,wrong,ask,other,drag,replay] [--list]
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { CANVAS_ARGS, KID_HOST, kidHostArgs, serveDist, sleep, slowFactor } from '../taps/harness.mjs';
import { arg, BAR, dragWrong, has, log, pairMisser, ready, tapRight, tapWrong, visit } from './lib.mjs';

const root = resolve(new URL('../..', import.meta.url).pathname);
const out = resolve(arg('out', '/pantheon/scratch/kids-learning-app/listen-cue/sweep'));
const port = Number(arg('port', '4409'));
const dist = resolve(arg('dist', join(root, 'dist')));
const workers = Math.max(1, Number(arg('workers', '2')));
const wantGames = arg('games', '');
const WAITS = ['first', 'wrong', 'ask', 'other', 'drag', 'replay', 'miss', 'look', 'glow'];
const only = new Set(arg('only', WAITS.join(',')).split(','));

/** A wait this long or longer shows curtains from its start; a shorter one may show the lit guide alone (ruling L13). */
const SHORTEST_MS = 600;
/** Nothing of the cue is left this long after taps count (ruling L16). */
const LIFT_LIMIT_MS = 500;
/** How far into each wait the game is frozen and pictured. */
const MID = { first: 1800, wrong: 750, ask: 450, other: 420, drag: 750, replay: 420, look: 1200 };
/**
 * The views that start a wait in the middle of a round (`sayAndWait`, `listen`, `sayThenAsk`), and
 * the games each one draws: the sweep reaches such a wait in every one of them. Two views in the
 * list hold their taps for a sound of their own (the rhythm, an animal's call), which the game
 * counts as a round's question: there the wait their "listen" button starts is the one reached.
 */
const MID_ROUND = {
  MenorahView: ['menorah'],
  KwanzaaTableView: ['kwanzaa-table'],
  HanukkahWindowView: ['hanukkah-window'],
  SightMemoryView: ['sight-memory'],
  PictureWordView: ['picture-word'],
  RhythmView: ['rhythm'],
  MeasureView: ['measure'],
  GingerbreadView: ['gingerbread'],
  DecorateEngine: ['my-room', 'sticker-scene', 'snow-friend', 'season-tree'],
  BlockHouseView: ['build-house'],
  'cabin.ts (SlideVoice)': ['slide-sled', 'read-reveal', 'sound-bench'],
  HarvestView: ['harvest'],
  DreidelView: ['dreidel'],
  CollectView: ['ornament-hunt', 'gelt-hunt', 'wreath-walk', 'harvest-walk', 'corn-for-each', 'firefly-numbers', 'leaf-sort', 'shell-sort', 'tide-pool-count', 'letter-leaves', 'shape-walk', 'rhyme-basket', 'first-sound-hunt', 'season-sort', 'color-hunt'],
  SoundMatchView: ['sound-match'],
};
const MID_ROUND_GAMES = new Set(Object.values(MID_ROUND).flat());
/**
 * The games of finding pairs (backlog t-118). They hold a tap for their opening and for their own
 * look-help and for nothing else, so the sweep looks at three moments of their own: a miss (nothing
 * is held: nothing of the cue may show, and the two cards she studies are bare), the look-help (a
 * wait the cards themselves show: the lit guide, no curtain) and the glow that lasts a turn (help,
 * drawn above where the cloth hangs).
 *
 * The number is the level at which the game lays cards face down: sound match is a game of
 * choosing at its first level (swept like any other game) and sound memory from its third.
 */
const PAIRS = new Map([
  ['memory', 0],
  ['sight-memory', 0],
  ['sound-match', 2],
]);

if (!existsSync(join(dist, 'index.html'))) throw new Error(`No build at ${dist}: run \`npm run build\` first.`);
mkdirSync(join(out, 'stills'), { recursive: true });
const slow = await slowFactor(0);
const server = await serveDist(dist, port);
const baseUrl = `http://${KID_HOST}:${port}/`;
const { chromium } = await import('@playwright/test');
const browser = await chromium.launch({ headless: true, args: [...CANVAS_ARGS, '--mute-audio', '--autoplay-policy=no-user-gesture-required', ...kidHostArgs(port)] });

/** Inside the panel: the play area and the bar row over it, where a view may have buttons of its own. */
const inPlay = (b) => b.y >= 124 && b.y <= 800 && b.x >= 44 && b.x <= 1136;
const PLAY_AREA = 1092 * 574;
const inside = (p, b, pad = 4) => Math.abs(p.x - b.x) <= b.w / 2 + pad && Math.abs(p.y - b.y) <= b.h / 2 + pad;
const overlap = (a, b) => {
  const w = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const h = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
  return w > 0 && h > 0 ? w * h : 0;
};
const what = (t) => `${t.name || t.type}${t.key ? `[${t.key}]` : ''}${t.text ? ` "${t.text}"` : ''} at ${Math.round(t.x)},${Math.round(t.y)} (${Math.round(t.w)}x${Math.round(t.h)})`;
const shrunk = (b, by, label) => ({ x: b.x, y: b.y, w: b.w - 2 * by, h: b.h - 2 * by, label, ...(b.thing === undefined ? {} : { thing: b.thing }) });

/** The surface a view named, as this tool reads it: the question on it, and the part she plays on, which begins under the question. */
function surfaceParts(s) {
  if (!s) return { question: null, box: null };
  const top = s.y - s.h / 2;
  const bottom = s.y + s.h / 2;
  const q = typeof s.question === 'number' ? (s.question > 0 ? { x: s.x, y: top + s.question / 2, w: s.w, h: s.question } : null) : (s.question ?? null);
  const from = q ? Math.max(top, q.y + q.h / 2) : top;
  return { question: q, box: bottom - from > 8 ? { x: s.x, y: (from + bottom) / 2, w: s.w, h: bottom - from } : null };
}

/**
 * Check f's boxes: every answer, the question's own things, everything read, and a named surface
 * with its question. A picture an answer lies on is the game's backdrop and is left out; so is the
 * guide's own little picture in a walk game (she is not the question).
 */
function readBoxes(f) {
  const taps = f.taps.filter((t) => !t.sheet && inPlay(t));
  const answers = taps.filter((t) => !t.marked);
  const boxes = [];
  for (const t of answers) boxes.push(shrunk(t, 2, `the answer ${what(t)}`));
  for (const t of taps.filter((x) => x.notAnswer)) boxes.push(shrunk(t, 2, `the question's ${what(t)}`));
  for (const s of f.seen) {
    if (s.key === 'guide' || !inPlay(s) || s.w * s.h >= 0.4 * PLAY_AREA) continue;
    // An answer's own picture: its middle is in the answer's box, and it is not far bigger than the answer.
    if (answers.some((a) => inside(s, a, 0) && s.w <= Math.max(a.w + 80, a.w * 1.6) && s.h <= Math.max(a.h + 80, a.h * 1.6))) boxes.push(shrunk(s, 2, `${what(s)}, an answer's own picture`));
    else if (!answers.some((a) => inside(a, s, 0))) boxes.push(shrunk(s, 2, `${what(s)}, which is read`));
  }
  const { question, box } = surfaceParts(f.surface);
  if (question) boxes.push(shrunk(question, 2, `the question on the surface at ${Math.round(question.x)},${Math.round(question.y)} (${Math.round(question.w)}x${Math.round(question.h)})`));
  if (box) boxes.push(shrunk(box, 2, `the surface she plays on at ${Math.round(box.x)},${Math.round(box.y)} (${Math.round(box.w)}x${Math.round(box.h)})`));
  return boxes.filter((b) => b.w > 0 && b.h > 0);
}

/** Checks a to c, e and f, from the facts of a game frozen in the middle of a wait. `curtains`: the wait is one that shows them. */
function checkHold(f, cover, curtains) {
  const cloths = f.cue.filter((c) => (c.name === 'cue-cloth' || c.name === 'cue-surface') && c.alpha > 0.5);
  const surfaces = cloths.filter((c) => c.name === 'cue-surface');
  const small = cloths.filter((c) => c.name === 'cue-cloth');
  const taps = f.taps.filter((t) => !t.sheet && inPlay(t));
  const answers = taps.filter((t) => !t.marked);
  const a = curtains ? answers.filter((t) => !cloths.some((c) => inside(t, c))).map((t) => `no curtain on ${what(t)}`) : [];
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
  const fFaults = cover.filter((k) => k.n > 0).map((k) => `${k.n} px of ${k.label} are hidden (${k.by.join(', ')}; up to ${Math.round(k.most * 100)}% covered; ${k.at})`);
  const most = cover.reduce((m, k) => Math.max(m, k.most), 0);
  return { a, b, c, e, f: fFaults, counts: { answers: answers.length, curtains: small.length, surfaces: surfaces.length, marked: taps.length - answers.length, underSurface, walkerUnderCloth: walkers.filter((s) => small.some((k) => overlap(s, k) > 0.25 * s.w * s.h)).length, read: cover.length, mostCovered: most } };
}

async function barNames(v) {
  return v.page.evaluate((names) => {
    const sc = window.__klaGame.scene.getScene('activity');
    return names.filter((n) => sc.children.getByName(n)?.input?.enabled);
  }, BAR.map((b) => b.name));
}

/**
 * One wait of one game, which `v.trap` has frozen in its middle: the still and the checks there,
 * then the cue's leaving watched frame by frame (g), then the still and check d after it.
 */
async function look(v, kind, wait, hit, how) {
  const base = join(out, 'stills', `${kind}-${wait}`);
  const stills = { hold: `stills/${kind}-${wait}-hold.jpg` };
  let facts, cover, names;
  try {
    names = await barNames(v);
    await v.picture(`${base}-hold.jpg`);
    facts = await v.facts();
    const boxes = readBoxes(facts);
    const measured = await v.page.evaluate((b) => window.__cue.cover(b), boxes);
    cover = boxes.map((b, i) => ({ label: b.label, ...measured[i] }));
    await v.page.evaluate((limit) => window.__cue.armLift(limit), LIFT_LIMIT_MS);
  } finally {
    await v.thaw();
  }
  const lift = await v.page.evaluate(() => window.__cueLift);
  const result = { reached: true, how, kind: hit.kind, form: hit.form, stills };
  const d = [];
  const g = [];
  if (!lift.opened) d.push('taps never opened');
  else if (!lift.again && lift.left > 0) g.push(`${lift.left} piece(s) of the cue (${lift.names.join(', ')}) are still drawn ${LIFT_LIMIT_MS} ms after taps counted`);
  // d: gone within 2.5 seconds, by the marks and by counting the scene.
  let gone = await v.when('cue', 'none', 0, 2500);
  // A wait that followed at once (a count, then its question) keeps the cue up, rightly: look after that one has ended.
  if (!gone && (await v.when('listen', 'open', 0, 12_000))) gone = await v.when('cue', 'none', 0, 1500);
  await sleep(120);
  const after = await v.frozen(async () => {
    await v.picture(`${base}-after.jpg`);
    return { facts: await v.facts(), marks: await v.marks() };
  });
  stills.after = `stills/${kind}-${wait}-after.jpg`;
  // A new wait may have begun since (a game that speaks again at once): then the cue is rightly back.
  if (after.marks.listen === 'open') {
    if (!gone) d.push(`data-cue is still "${after.marks.cue}" 1.5 s after the last wait ended`);
    if (after.facts.cue.length) d.push(`${after.facts.cue.length} piece(s) of the cue left in the scene: ${[...new Set(after.facts.cue.map((c) => c.name))].join(', ')}`);
    if (after.marks.things !== 0) d.push(`data-cue-things is ${after.marks.things}`);
  }
  const holdMs = after.marks.holdMs;
  // A wait the game shows itself (the look-help of a pairs game) and a wait under SHORTEST_MS have no curtains, by the rule.
  const guideOnly = hit.form === 'hold:guide' || hit.form === 'hold:own';
  const brief = hit.form === 'hold:guide' && holdMs < SHORTEST_MS;
  const curtains = !(hit.form === 'hold:own' || brief);
  const checks = checkHold({ ...facts, barNames: names }, cover, curtains);
  if (guideOnly && curtains) checks.a.unshift(`a wait of ${holdMs} ms showed the lit guide alone ${MID[wait]} ms in (${SHORTEST_MS} ms or more gets curtains)`);
  // What was drawn of the cue in the middle of the wait, for whoever reads a fault.
  result.cue = facts.cue.map((c) => `${c.name} ${c.key} at ${c.x},${c.y} (${c.w}x${c.h}) alpha ${c.alpha}`);
  const clothDepth = Math.max(-Infinity, ...facts.cue.filter((c) => c.name === 'cue-cloth' || c.name === 'cue-surface').map((c) => c.depth));
  return { ...result, brief, ...checks, d, g, holdMs, clothDepth: Number.isFinite(clothDepth) ? clothDepth : null, lift: lift.opened ? { again: !!lift.again, goneMs: lift.goneMs ?? null, goneWallMs: lift.goneWallMs ?? null, pieces: lift.pieces ?? null } : null };
}

const notReached = (why) => ({ reached: false, why });

/** A wait started with the scene's own call, the game opened again first when it is over. */
async function called(v, game, wait, what_) {
  const again = async () => {
    await v.open(game.kind, { first: false, sound: true });
    if (!(await ready(v))) return false;
    await sleep(400 * slow);
    return true;
  };
  if ((await v.page.evaluate(() => window.__cue.over())) && !(await again())) return notReached('the game did not open again');
  const call = () => v.page.evaluate((w) => window.__cue.call(w), what_);
  // A tap before this may have been the game's last answer: the call's own line then runs the step that ends the game. Opened again, once.
  if (!(await call()) && !((await again()) && (await call()))) return notReached(`the scene's own call started no wait`);
  const caught = () => v.trap([what_ === 'ask' ? 'ask' : what_ === 'wrong' ? 'wrong' : 'other'], MID[wait], 4000);
  let hit = await caught();
  // The tap before this was still at work (the guide walked to the thing and asked about it): once more, when all is quiet.
  if (!hit && (await ready(v))) {
    await sleep(800 * slow);
    if (await call()) hit = await caught();
  }
  if (!hit) return notReached('the wait the call started was over before it could be pictured');
  return look(v, game.kind, wait, hit, 'called');
}

/** Tap what the game marks and look at what it says next: a wait in the middle of the round (once), then the next round's question. */
async function rightThenWaits(v, game, r, rounds) {
  for (let n = 0; n < rounds; n++) {
    const wantOther = only.has('other') && !r.waits.other?.reached;
    const wantAsk = only.has('ask') && !r.waits.ask?.reached;
    if (!wantOther && !wantAsk) return;
    if (!(await ready(v, 20_000)) || (await v.page.evaluate(() => window.__cue.over()))) return;
    await sleep(300 * slow);
    if (!(await tapRight(v))) return;
    // What follows a right answer: a word or a count (other), then the next question (ask), or the next question alone.
    for (let k = 0; k < 2; k++) {
      const hit = await v.trap(['other', 'ask'], MID.other, k ? 6000 : 9000);
      if (!hit) break;
      const wait = hit.kind === 'other' ? 'other' : 'ask';
      if ((wait === 'other' && !wantOther) || (wait === 'ask' && !wantAsk) || r.waits[wait]?.reached) {
        await v.thaw();
        break;
      }
      const seen = await look(v, game.kind, wait, hit, 'tap');
      // A wait under SHORTEST_MS shows the guide alone: it is noted, and a longer one is looked for.
      if (seen.brief && wait === 'other') r.brief = (r.brief ?? 0) + 1;
      else r.waits[wait] = seen;
      if (wait === 'ask') break;
      // The wait in the middle of the round may have run on into the question: that one is over too now.
      if ((await v.marks()).listen === 'open') break;
    }
  }
}

/** A moment in which no tap is held: pictured as it is. Nothing of the cue may be drawn in it. */
async function lookFree(v, kind, wait, what_, clothDepth) {
  const base = join(out, 'stills', `${kind}-${wait}`);
  const got = await v.frozen(async () => {
    await v.picture(`${base}-hold.jpg`);
    return {
      facts: await v.facts(),
      marks: await v.marks(),
      rings: await v.page.evaluate(() => window.__klaGame.scene.getScene('activity').children.list.filter((o) => o.name === 'glow-turn').map((o) => ({ depth: o.depth, x: Math.round(o.x), y: Math.round(o.y) }))),
    };
  });
  const a = [];
  const b = [];
  const f = [];
  const pieces = got.facts.cue.filter((c) => c.alpha > 0.02);
  if (got.marks.listen === 'hold' && !pieces.length) a.push(`${what_}: taps are held (${got.marks.kind}) and nothing shows it`);
  if (got.marks.listen !== 'hold' && pieces.length) b.push(`${what_} holds no tap, and ${pieces.length} piece(s) of the cue are drawn: ${[...new Set(pieces.map((c) => c.name))].join(', ')}`);
  if (wait === 'glow') {
    if (!got.rings.length) f.push('the glow that lasts the turn is not drawn');
    for (const ring of got.rings) if (clothDepth !== null && ring.depth <= clothDepth) f.push(`the glow at ${ring.x},${ring.y} is drawn at depth ${ring.depth}, under the cloth (${clothDepth})`);
  }
  return { reached: true, how: 'tap', kind: 'none', form: got.marks.cue, stills: { hold: `stills/${kind}-${wait}-hold.jpg` }, a, b, c: [], d: [], e: [], f, g: [], holdMs: 0, lift: null, cue: got.facts.cue.map((c) => `${c.name} ${c.key} at ${c.x},${c.y} (${c.w}x${c.h}) alpha ${c.alpha}`), ...(wait === 'glow' ? { rings: got.rings } : {}) };
}

/** A game of finding pairs: miss after miss, as a child who has not found a pair yet, and a look at what each one brings. */
async function pairsWaits(v, game, r) {
  const miss = await pairMisser(v);
  const clothDepth = r.waits.first?.clothDepth ?? null;
  const wanted = ['miss', 'look', 'glow'].filter((w) => only.has(w));
  for (const w of wanted) r.waits[w] = notReached(miss.cards ? 'no miss brought it' : 'no cards were found');
  if (!miss.cards) return;
  // The help comes after about as many misses as the board has pairs times four, and the glow after as many again.
  for (let n = 0; n < 40 && !wanted.every((w) => r.waits[w].reached); n++) {
    // The glow is up from her first card of a turn until her second.
    const d = await miss(async (one) => {
      if (one.glowUp !== '1' || !only.has('glow') || r.waits.glow.reached) return;
      await sleep(300);
      r.waits.glow = await lookFree(v, game.kind, 'glow', 'the glow that lasts a turn', clothDepth);
    });
    if (!d) continue;
    if (d.help === 'look') {
      // The look-help: a wait, which the cards themselves show.
      const hit = await v.trap(['other'], MID.look, 6000);
      if (hit && only.has('look') && !r.waits.look.reached) r.waits.look = await look(v, game.kind, 'look', hit, 'tap');
      else if (hit) await v.thaw();
      continue;
    }
    // The two cards she studies stay up 1.2 s: look while they do.
    await sleep(250);
    if (only.has('miss') && !r.waits.miss.reached) r.waits.miss = await lookFree(v, game.kind, 'miss', 'a miss', clothDepth);
  }
}

async function sweepGame(v, game) {
  const r = { kind: game.kind, family: '', waits: {}, marked: [] };
  await v.open(game.kind, { first: true, sound: true });
  r.family = (await v.marks()).family ?? '';
  if (only.has('first')) {
    const hit = await v.trap(['opening'], MID.first, 8000);
    r.waits.first = hit ? await look(v, game.kind, 'first', hit, 'opened') : notReached('the first hearing was over before it could be pictured');
  }
  await ready(v);
  await sleep(500 * slow);
  if (PAIRS.get(game.kind) === 0) {
    await pairsWaits(v, game, r);
    return r;
  }
  if (only.has('wrong')) {
    const hit = await tapWrong(v, MID.wrong);
    r.waits.wrong = hit ? await look(v, game.kind, 'wrong', hit, 'tap') : await called(v, game, 'wrong', 'wrong');
    await ready(v);
    await sleep(500 * slow);
  }
  const drags = (await v.facts()).taps.some((t) => t.drag && !t.marked);
  if (only.has('drag') && drags) {
    const hit = await dragWrong(v, MID.drag);
    r.waits.drag = hit ? await look(v, game.kind, 'drag', hit, 'drag') : notReached('no drag was judged wrong');
    if (hit) r.dragged = { from: hit.from, to: hit.to };
    await ready(v);
    await sleep(500 * slow);
  }
  await rightThenWaits(v, game, r, MID_ROUND_GAMES.has(game.kind) && only.has('other') ? 10 : 2);
  if (only.has('ask') && !r.waits.ask?.reached) r.waits.ask = await called(v, game, 'ask', 'ask');
  if (only.has('other') && MID_ROUND_GAMES.has(game.kind) && !r.waits.other?.reached) r.waits.other = await called(v, game, 'other', 'other');
  // Everything marked "not an answer": a tap on it, and what the game made of it.
  if (!(await v.page.evaluate(() => window.__cue.over())) && (await ready(v, 20_000))) {
    await sleep(400 * slow);
    const things = (await v.facts()).taps.filter((t) => t.notAnswer && inPlay(t));
    for (const t of things.slice(0, 8)) {
      if (!(await ready(v, 20_000))) break;
      await v.page.evaluate(() => window.__cue.judge.reset());
      await v.h.tapDesign(t.x, t.y);
      const hit = only.has('replay') ? await v.trap(['opening', 'ask', 'wrong', 'other'], MID.replay, 1200) : null;
      const judged = await v.page.evaluate(() => window.__cue.judge.read());
      r.marked.push({ name: t.name || t.type, x: Math.round(t.x), y: Math.round(t.y), w: Math.round(t.w), h: Math.round(t.h), judged, wait: hit?.kind ?? null });
      if (hit) {
        if (!r.waits.replay?.reached) r.waits.replay = await look(v, game.kind, 'replay', hit, 'tap');
        else await v.thaw();
      } else await sleep(300 * slow);
    }
    for (const t of things.slice(8)) r.marked.push({ name: t.name || t.type, x: Math.round(t.x), y: Math.round(t.y), w: Math.round(t.w), h: Math.round(t.h), judged: null, wait: null });
  }
  // A game that lays cards face down from a later level on: that level, opened as a first hearing.
  if (PAIRS.get(game.kind)) {
    await v.open(game.kind, { first: true, sound: true, level: PAIRS.get(game.kind) });
    if (await ready(v, 30_000)) {
      await sleep(500 * slow);
      await pairsWaits(v, game, r);
    }
  }
  // A thing marked "not an answer" whose tap the game judged is an answer with no curtain: check a.
  const judgedOnes = r.marked.filter((m) => m.judged?.length);
  if (judgedOnes.length) {
    const host = r.waits.first?.reached ? r.waits.first : Object.values(r.waits).find((s) => s.reached);
    if (host) for (const m of judgedOnes) host.a.push(`"${m.name}" at ${m.x},${m.y} is marked "not an answer", and the game judged a tap on it (${m.judged.join(', ')})`);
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
const LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g'];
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
      r = { kind: game.kind, family: '', waits: {}, marked: [], error: String(e?.message ?? e).split('\n')[0] };
      await v?.close().catch(() => undefined);
      v = null;
    }
    results.push(r);
    const faults = Object.entries(r.waits).flatMap(([name, s]) => faultsOf(s).map((m) => `${name} ${m}`));
    const got = Object.entries(r.waits).map(([name, s]) => (s.reached ? `${name}${s.how === 'called' ? '*' : ''}` : `${name}:-`)).join(' ');
    log(`${r.error ? 'NOT RUN' : faults.length ? `FAULT x${faults.length}` : 'ok'.padEnd(7)} ${game.kind} [${got}]${r.pageErrors ? ` page errors: ${r.pageErrors.length}` : ''}${r.error ? `: ${r.error}` : ''}`);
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
const reached = Object.fromEntries(WAITS.map((w) => [w, { games: 0, called: 0 }]));
let slowestLift = { ms: 0, game: '', wait: '' };
let liftsTimed = 0;
for (const r of results)
  for (const [name, s] of Object.entries(r.waits)) {
    if (!s.reached) continue;
    reached[name].games++;
    if (s.how === 'called') reached[name].called++;
    for (const k of LETTERS) {
      // g is only measured where no new wait began inside the 500 ms.
      if (k === 'g' && (!s.lift || s.lift.again)) continue;
      totals[k].checked++;
      if ((s[k] ?? []).length) totals[k].failed++;
    }
    if (s.lift && !s.lift.again && s.lift.goneMs !== null) {
      liftsTimed++;
      if (s.lift.goneMs > slowestLift.ms) slowestLift = { ms: s.lift.goneMs, game: r.kind, wait: name };
    }
  }
const notRun = results.filter((r) => r.error);
const midRound = Object.fromEntries(
  Object.entries(MID_ROUND).map(([view, kinds]) => {
    const got = results.filter((r) => kinds.includes(r.kind));
    const by = (wait) => got.filter((r) => r.waits[wait]?.reached).map((r) => `${r.kind}${r.waits[wait].how === 'called' ? ' (called)' : ''}`);
    return [view, { other: [...by('other'), ...by('look').map((k) => `${k}: the look-help, the only wait in the middle of a pairs game`)], replay: by('replay') }];
  }),
);
writeFileSync(join(out, 'sweep.json'), JSON.stringify({ at: new Date().toISOString(), slow, games: results.length, reached, totals, slowestLift, liftsTimed, midRound, results }, null, 1));

// Every thing marked "not an answer", game by game, for a person to read.
const lines = ['Every thing a view marked "not an answer" (cueMarks.ts), game by game: where it is, and what a tap on it did.', 'A tap the game judged (feedback, a round noted or ended, a wrong try) makes the thing an answer, and fails check a.', ''];
for (const r of results) {
  if (!r.marked.length) continue;
  lines.push(`${r.kind}`);
  for (const m of r.marked) lines.push(`  ${m.name.padEnd(18)} at ${m.x},${m.y} (${m.w}x${m.h}): ${m.judged === null ? 'not tapped (more than 8 in this game)' : m.judged.length ? `JUDGED: ${m.judged.join(', ')}` : `not judged${m.wait ? `; taps then waited (a wait of kind "${m.wait}")` : ''}`}`);
}
lines.push('', `Games with nothing marked: ${results.filter((r) => !r.marked.length && !r.error).map((r) => r.kind).join(' ')}`);
writeFileSync(join(out, 'not-answers.txt'), `${lines.join('\n')}\n`);

// ---- the contact sheets: one per kind of game ----------------------------------------------------
const sharp = (await import('sharp')).default;
const W = 354;
const H = 246;
const LABEL = 30;
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
mkdirSync(join(out, 'sheets'), { recursive: true });
const sheets = [];
const TITLES = { first: 'first hearing', wrong: 'a wrong try', ask: "a round's question", other: 'in the middle of a round', drag: 'a wrong drag', replay: "a tap on the question's picture", miss: 'pairs: a miss (nothing held)', look: 'pairs: the look-help', glow: 'pairs: the glow for a turn' };
for (const family of [...new Set(results.map((r) => r.family || 'not run'))]) {
  const rows = results.filter((r) => (r.family || 'not run') === family);
  // The first three waits get the wait and the moment after it; the others the wait alone. A wait no game of the family has gets no column.
  const cells = WAITS.filter((w) => only.has(w) && (['first', 'wrong', 'ask'].includes(w) || rows.some((r) => r.waits[w]))).flatMap((w) => (['first', 'wrong', 'ask'].includes(w) ? [[w, 'hold'], [w, 'after']] : [[w, 'hold']]));
  const width = cells.length * (W + 4) + 8;
  const height = 64 + rows.length * (H + LABEL + 6);
  const parts = [];
  const text = [`<text x="8" y="27" font-size="22" font-weight="bold">${esc(family)}: ${rows.length} game(s)</text>`];
  for (const [ci, [w, moment]] of cells.entries()) text.push(`<text x="${8 + ci * (W + 4)}" y="52" font-size="15" fill="#5b6475">${esc(TITLES[w])}${moment === 'after' ? ': after' : ''}</text>`);
  for (const [ri, r] of rows.entries()) {
    const y = 64 + ri * (H + LABEL + 6);
    const faults = Object.entries(r.waits).flatMap(([name, s]) => faultsOf(s).map((m) => `${name} ${m.slice(0, 1)}`));
    const calledOnes = Object.entries(r.waits).filter(([, s]) => s.reached && s.how === 'called').map(([name]) => name);
    text.push(`<text x="8" y="${y + 21}" font-size="18" font-weight="bold" fill="${faults.length || r.error ? '#b3261e' : '#1d2433'}">${esc(r.kind)}${r.error ? ` NOT RUN: ${esc(r.error.slice(0, 80))}` : faults.length ? ` FAULTS: ${esc([...new Set(faults)].join(', '))}` : ''}${calledOnes.length ? `<tspan font-weight="normal" font-size="14" fill="#5b6475">   started by the scene's own call: ${esc(calledOnes.join(', '))}</tspan>` : ''}</text>`);
    for (const [ci, [w, moment]] of cells.entries()) {
      const s = r.waits[w];
      const x = 4 + ci * (W + 4);
      const file = s?.stills?.[moment];
      if (file && existsSync(join(out, file))) parts.push({ input: await sharp(join(out, file)).resize(W, H).toBuffer(), left: x, top: y + LABEL });
      else text.push(`<text x="${x + 12}" y="${y + LABEL + H / 2}" font-size="14" fill="#5b6475">${esc(s?.why ?? (s ? 'no still' : 'not a wait of this game')).slice(0, 48)}</text>`);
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
console.log(`\n${results.length - notRun.length} games swept (${notRun.length} not run). Waits looked at (in how many games; * of them started by the scene's own call):`);
for (const w of WAITS) if (only.has(w)) console.log(`  ${TITLES[w].padEnd(32)} ${String(reached[w].games).padStart(3)}${reached[w].called ? `  (${reached[w].called} called)` : ''}`);
for (const k of LETTERS) console.log(`  ${k}: ${totals[k].checked - totals[k].failed} of ${totals[k].checked} passed`);
console.log(`The cue was gone ${slowestLift.ms} ms after taps counted at the slowest (${slowestLift.game}, ${slowestLift.wait}; ${liftsTimed} lifts timed on the game's clock; the limit is ${LIFT_LIMIT_MS}).`);
if (only.has('other')) {
  console.log('A wait in the middle of a round, view by view:');
  for (const [view, got] of Object.entries(midRound)) console.log(`  ${view.padEnd(24)} ${got.other.length ? got.other.join(', ') : got.replay.length ? `none of kind "other" in this view; the wait its own button starts: ${got.replay.join(', ')}` : 'NOT REACHED'}`);
}
console.log(`Report: ${join(out, 'sweep.json')}; ${join(out, 'not-answers.txt')}; ${sheets.length} contact sheets in ${join(out, 'sheets')}`);
const missed = only.has('other') && wantGames === '' ? Object.entries(midRound).filter(([, got]) => !got.other.length && !got.replay.length) : [];
// The games of finding pairs: the look-help and the glow must each have been reached and pictured in one of them.
const pairsRun = results.filter((r) => PAIRS.has(r.kind) && !r.error);
const pairsMissed = wantGames === '' ? ['look', 'glow'].filter((w) => only.has(w) && !pairsRun.some((r) => r.waits[w]?.reached)) : [];
if (pairsRun.length) console.log(`The games of finding pairs: ${pairsRun.map((r) => `${r.kind} (${['miss', 'look', 'glow'].map((w) => `${w} ${r.waits[w]?.reached ? 'pictured' : 'not reached'}`).join(', ')})`).join('; ')}`);
for (const [view] of missed) console.log(`NOT REACHED: a wait in the middle of a round in ${view}`);
for (const w of pairsMissed) console.log(`NOT REACHED: ${TITLES[w]}`);
if (failed || missed.length || pairsMissed.length) process.exit(1);
if (notRun.length > results.length * 0.2) process.exit(2);
