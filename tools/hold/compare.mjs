/*
 * The held-press sweep's judgement (tools/hold/sweep.mjs, docs/dev.md "The held-press sweep"). No browser here:
 * these work on what the sweep read off the page, so the unit tests can hold them to made-up results
 * (tests/unit/holdSweep.test.ts).
 *
 *   signatureOf    where the game is, as kinds: the scene, whether a game is playing, which cards, sheets,
 *                  panels and pages are open, whether a round was judged, whether the game ended. Never the
 *                  word asked or where the answer is: there is no seed, so two opens deal different rounds.
 *   compareTries   a quick press against a held one, 1 s and 3 s after the lift; each line is one thing that differs.
 *   openedBy       what a quick press opened that has a marker, for the "again" try.
 *   sampleKinds    in a game, the first and the last of each kind of thing.
 *   compareKnown   the differences found against tools/hold/known.json; the two must be the same lines.
 */
import { MODAL_KEYS } from '../taps/things.mjs';

/** A scroll offset this close (px) is the same: a camera eases to a pixel or two of where it was. */
export const SCROLL_TOLERANCE = 2;

/**
 * The #game markers that say a card, a sheet, a panel or a page is open: the tap sweep's (tools/taps/things.mjs)
 * without the scene and the game, which the signature holds by themselves, and without the question a number
 * game asks (`askCard`), which is a value that changes with the deal.
 */
export const OPEN_KEYS = MODAL_KEYS.filter((k) => !['scene', 'activity', 'askCard'].includes(k));

/** The markers that hold a scroll offset in px: the map's camera, a walk scene, the sticker tray. */
export const SCROLL_KEYS = ['camX', 'camY', 'scroll', 'playTrayScroll'];

/** The ways a marker says "nothing is open". */
const CLOSED = new Set(['', 'none', '0', 'closed', 'hidden', 'no', 'off', 'cancelled', 'done']);

/** The verdicts a line of the known list can have. */
export const VERDICTS = ['fault', 'drag', 'harmless'];

/**
 * Where the game is, as kinds. `state`: the running scenes, the #game data-* markers, and the game's sitting
 * book when a game is open (rounds saved, whether the round has an answer in it, wrong tries).
 * `before`: the signature just before the press; with it, `moved` says how far each scroll offset went.
 */
export function signatureOf(state, before) {
  const data = state.data ?? {};
  const open = {};
  for (const k of OPEN_KEYS) if (!CLOSED.has(data[k] ?? '')) open[k] = data[k];
  const scroll = {};
  for (const k of SCROLL_KEYS) if (data[k] !== undefined && data[k] !== '' && Number.isFinite(Number(data[k]))) scroll[k] = Number(data[k]);
  const activity = data.activity ?? '';
  const book = state.book;
  return {
    scene: `${data.scene ?? ''} ${[...(state.scenes ?? [])].sort().join('+')}`,
    playing: /:play$/.test(activity),
    ended: /:done$/.test(activity) || !CLOSED.has(data.allDone ?? ''),
    // Right or wrong, the game judged her: a round was saved, or the round has an answer or a wrong try in it.
    judged: !!book && (book.rounds > 0 || book.answered || book.tries > 0),
    open,
    scroll,
    moved: before ? Object.fromEntries(SCROLL_KEYS.filter((k) => scroll[k] !== undefined && before.scroll[k] !== undefined).map((k) => [k, scroll[k] - before.scroll[k]])) : {},
  };
}

/** What differs between two signatures, one phrase each. `names`: how to call the two sides. `scroll` false leaves the scroll offsets out. */
function whatDiffers(a, b, names, scroll = true) {
  const out = [];
  const after = (x, y) => `${x} after ${names.a}, ${y} after ${names.b}`;
  if (a.scene !== b.scene) out.push(`the scene is ${after(a.scene, b.scene)}`);
  if (a.playing !== b.playing) out.push(`a game is ${after(a.playing ? 'playing' : 'not playing', b.playing ? 'playing' : 'not playing')}`);
  if (a.ended !== b.ended) out.push(`the game ${after(a.ended ? 'had ended' : 'had not ended', b.ended ? 'had ended' : 'had not ended')}`);
  if (a.judged !== b.judged) out.push(`a round was ${after(a.judged ? 'judged' : 'not judged', b.judged ? 'judged' : 'not judged')}`);
  for (const k of OPEN_KEYS) if ((a.open[k] ?? '') !== (b.open[k] ?? '')) out.push(`${k} is ${after(a.open[k] ?? 'closed', b.open[k] ?? 'closed')}`);
  // A scroll is the same when it ends at the same offset, or went the same way from where it was: two fresh
  // opens do not start at one offset (the map's camera rests where the guide was set down), and a marker
  // can be left over from another screen.
  const near = (x, y) => x !== undefined && y !== undefined && Math.abs(x - y) <= SCROLL_TOLERANCE;
  for (const k of scroll ? SCROLL_KEYS : []) {
    const [x, y] = [a.scroll[k], b.scroll[k]];
    if (x === undefined && y === undefined) continue;
    if (near(x, y) || near(a.moved?.[k], b.moved?.[k])) continue;
    const went = (m) => (m === undefined ? '' : ` (it moved ${m})`);
    out.push(`${k} is ${after(`${x ?? 'not set'}${went(a.moved?.[k])}`, `${y ?? 'not set'}${went(b.moved?.[k])}`)}`);
  }
  return out;
}

const SIDES = { a: 'the quick press', b: 'the held one' };

/** Two signatures are the same ending (a scroll offset within SCROLL_TOLERANCE is the same). */
export function sameSignature(a, b) {
  return whatDiffers(a, b, SIDES).length === 0;
}

/**
 * A quick press against a held one. Each try is `{ s1, s3 }`: its signature 1 s and 3 s after the lift.
 * Returns one line for each thing that differs, saying when; empty when the two ended the same.
 * A scroll offset is compared 3 s after the lift only: at 1 s the map can still be easing to where it rests.
 * `scroll: false` leaves the scroll offsets out altogether: the "again" try starts where the quick one left
 * the guide, so how far the map then scrolls is not the same question.
 */
export function compareTries(a, b, names = SIDES, { scroll = true } = {}) {
  const d1 = whatDiffers(a.s1, b.s1, names, false);
  const d3 = whatDiffers(a.s3, b.s3, names, scroll);
  return [
    ...d1.map((d) => `${d3.includes(d) ? '1 s and 3 s' : '1 s'} after the lift: ${d}`),
    ...d3.filter((d) => !d1.includes(d)).map((d) => `3 s after the lift: ${d}`),
  ];
}

/** The markers a press opened: open after it, and not so (or not the same) before. Something closed is not listed. */
export function openedBy(before, after) {
  return OPEN_KEYS.filter((k) => after.open[k] !== undefined && after.open[k] !== before.open[k]);
}

/** A name without its last part: `tile-a` and `tile-b` are both `tile`; `card3` and `card7` both `card`. */
const stem = (s) => (s ?? '').replace(/(#.*|[-_:.]?[^-_:.]*)$/, (m) => (/^#/.test(m) || m.length < (s ?? '').length ? '' : m)).replace(/\d+$/, '');
const size = (t) => `${Math.round((t.hit?.w ?? 0) / 16)}x${Math.round((t.hit?.h ?? 0) / 16)}`;

/**
 * The things to press in a game: the first and the last of each kind. Things are one kind when they are in
 * one scene, of one type and size, and their names (or pictures) differ only in the last part: twelve letter
 * tiles are one kind. A thing nothing else is like is a kind of its own.
 * Returns `{ thing, kind, nth, of }` in the order the things were listed.
 */
export function sampleKinds(things) {
  const loose = (t) => `${t.scene}|${t.type}|${stem(t.name)}|${t.name ? '' : stem(t.texture)}|${size(t)}`;
  const groups = new Map();
  for (const t of things) groups.set(loose(t), [...(groups.get(loose(t)) ?? []), t]);
  const picks = [];
  for (const [key, group] of groups) {
    const kind = group.length > 1 ? key : `${group[0].scene}|${group[0].type}|${group[0].name}|${group[0].name ? '' : group[0].texture}|${size(group[0])}`;
    picks.push({ thing: group[0], kind, nth: 1, of: group.length });
    if (group.length > 1) picks.push({ thing: group[group.length - 1], kind, nth: group.length, of: group.length });
  }
  return picks;
}

/** How a difference is known in the list: the view, where, the thing and which try. What was found is not part of it. */
export const differenceKey = (d) => `${d.view}|${d.where}|${d.thing}|${d.try}`;

/**
 * The differences found against the known list. The two must be the same lines exactly.
 * `ran`: what this run covered. A line of a screen or game that was not run, of the other view (touch or
 * mouse), of a try that was not made, or of a thing that could not be compared this time is not "gone".
 */
export function compareKnown(found, known, ran) {
  const inRun = (k) => ran.wheres.includes(k.where) && k.view === ran.view && ran.tries.includes(k.try) && !(ran.notCompared ?? []).includes(differenceKey(k));
  const have = new Set(found.map(differenceKey));
  const listed = new Set(known.map(differenceKey));
  return { fresh: found.filter((f) => !listed.has(differenceKey(f))), gone: known.filter((k) => inRun(k) && !have.has(differenceKey(k))) };
}

/** What is wrong with the known list itself: every line needs a verdict a reader can check. */
export function knownProblems(known) {
  const problems = [];
  const seen = new Set();
  for (const k of known) {
    const key = differenceKey(k);
    if (seen.has(key)) problems.push(`listed twice: ${key}`);
    seen.add(key);
    if (!VERDICTS.includes(k.verdict)) problems.push(`no verdict, or one that is not ${VERDICTS.join(', ')}: ${key}`);
    if (k.verdict === 'fault' && !/^t-\d+$/.test(k.triage ?? '')) problems.push(`a fault that names no triage entry (triage: "t-<number>"): ${key}`);
    if (k.verdict === 'harmless' && (k.reason ?? '').trim().length < 12) problems.push(`harmless, with no reason a reader can check: ${key}`);
  }
  return problems;
}
