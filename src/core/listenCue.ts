/**
 * The listening cue (backlog t-117; founder, 2026-12-26: "the children need to know ... when it's
 * speaking and you can't touch things ... and there needs to be some visual cue when you can start
 * to touch ... that comes out and makes it known that you can touch it and clears that completely").
 *
 * While taps on a game wait for the guide (src/core/listen.ts) a little curtain hangs in front of
 * each answer and the guide steps forward; when the wait ends the curtains go up, every piece of
 * the cue leaves and "your turn" sounds. This file holds the rules: which form a wait gets, how
 * long each part takes, the sound, and what counts as an answer. The pictures are drawn in
 * src/scenes/activities/listenCue.ts for the games and in src/ui/listenCue.ts for a studio's page.
 *
 * Plain TypeScript, no Phaser.
 */
import type { HoldKind } from './listen';
import type { Tone } from './sound';

/**
 * How much of the cue a wait gets:
 * - `full`: a game's opening (5 to 8 seconds the first time): the curtains come down one after
 *   another, and the answers come alive with stars when they go up;
 * - `short`: a round's question, the hint after a wrong try, the second with the sound off: the
 *   same picture, quicker, so it is not a show every round;
 * - `guide`: a card's word, "A match!", a hint under SHORTEST_MS: only the guide shows she is
 *   talking. The answers are left alone, and there is no "your turn" sound: it would be a flash.
 * A round's question is always `short`, however short the word asked is: a child gets the same cue
 * every round, not curtains for "ladybug" and none for "cup" (found by the all-games sweep).
 */
export type CueForm = 'full' | 'short' | 'guide';

/** A hint expected to be shorter than this never changes the answers. */
export const SHORTEST_MS = 600;
/** A `guide` wait that goes on this long, with more to come, becomes `short`: a long wait is never left unexplained. */
export const UPGRADE_MS = 1200;
/** An opening expected to be over this soon gets the short form (the second with the sound off). */
export const QUICK_MS = 1500;

/** The form a wait begins with. */
export function cueForm(kind: HoldKind, expectedMs: number): CueForm {
  if (kind === 'opening') return expectedMs >= QUICK_MS ? 'full' : 'short';
  if (kind === 'ask') return 'short';
  if (kind === 'other' || expectedMs < SHORTEST_MS) return 'guide';
  return 'short';
}

const RANK: Readonly<Record<CueForm, number>> = { guide: 0, short: 1, full: 2 };

/** The bigger of two forms: a cue that is up only ever grows (a question asked inside the opening stays the opening's). */
export function biggerForm(a: CueForm, b: CueForm): CueForm {
  return RANK[b] > RANK[a] ? b : a;
}

/**
 * The form of a wait that has gone on for `elapsedMs` and is expected to last `leftMs` more: it
 * grows when the wait turns out longer than it looked (a card's word followed by another line; an
 * opening whose first line had not begun when taps began to wait), and never for a last moment.
 */
export function grownForm(form: CueForm, kind: HoldKind, elapsedMs: number, leftMs: number): CueForm {
  if (leftMs <= SHORTEST_MS) return form;
  if (form === 'guide' && elapsedMs > UPGRADE_MS) return 'short';
  if (form === 'short' && kind === 'opening' && elapsedMs >= SHORTEST_MS && elapsedMs + leftMs >= QUICK_MS + SHORTEST_MS) return 'full';
  return form;
}

/** How long each part takes (ms). `stagger`: from one answer to the next, left to right. */
export interface CueTiming {
  /** The cue comes in. */
  inMs: number;
  /** The cue leaves. Taps count from the first moment of it. */
  outMs: number;
  stagger: number;
  /** The answers' "come alive" pop when taps open. */
  popMs: number;
}

export const CUE_TIMING: Readonly<Record<'full' | 'short' | 'calm', CueTiming>> = {
  full: { inMs: 320, outMs: 260, stagger: 70, popMs: 420 },
  short: { inMs: 180, outMs: 200, stagger: 40, popMs: 340 },
  /** Calm, or the device asks for reduced motion: fades only, nothing moves or changes size, no stagger. The glow that says "your turn" stays longer, since nothing moves to say it. */
  calm: { inMs: 240, outMs: 240, stagger: 0, popMs: 760 },
};

/** The timing of a form. `still`: Calm, or the device asks for reduced motion. */
export function cueTiming(form: CueForm, still: boolean): CueTiming {
  return CUE_TIMING[still ? 'calm' : form === 'full' ? 'full' : 'short'];
}

/** After a wrong try the curtains wait this long and then fade in where they hang: the "no" wiggle is seen first, and nothing comes down on the answer just tapped. */
export const WRONG_DELAY_MS = 240;

/**
 * The answers' part of a cue never comes in sooner than this after the last one began to leave, and
 * a tap that has to wait gets one ring of sound from the guide in this time at most: with the way
 * in and the way out, nothing in any form can come and go three times in a second.
 */
export const GAP_MS = 340;

/** A ring of sound leaves the guide this often while a voice is sounding. */
export const RING_EVERY_MS = 1000;

/** When the answers' part of a new cue may come in: `delayMs` from now, and never inside GAP_MS of the last leave. */
export function answersIn(now: number, delayMs: number, lastOutAt: number | null): number {
  return Math.max(now + delayMs, lastOutAt === null ? -Infinity : lastOutAt + GAP_MS);
}

/**
 * "Your turn": a soft rising pair from the game's own tone player (no voice, no new clip). Not the
 * door (C E G), not the right answer's sparkle (A B high) and not the tap: a child learns it as the
 * sound of taps opening. The full form adds a third note. It sounds once for a wait, never for a
 * `guide` wait, and never when the game is over.
 */
export const YOUR_TURN: Readonly<Record<'full' | 'short', readonly Tone[]>> = {
  full: [
    { freq: 587, ms: 80, wave: 'triangle', vol: 0.55 },
    { freq: 784, ms: 90, wave: 'triangle', vol: 0.55 },
    { freq: 988, ms: 170, wave: 'triangle', vol: 0.45 },
  ],
  short: [
    { freq: 587, ms: 70, wave: 'triangle', vol: 0.4 },
    { freq: 784, ms: 130, wave: 'triangle', vol: 0.4 },
  ],
};

/** 0 to 1, clamped. */
export function unit(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * How far in answer `i` is (0 gone, 1 fully there) at `now`, for a cue that came in at `inAt` and,
 * when `outAt` is set, began to leave then. The way out is never slower than the way in was far.
 */
export function presence(now: number, i: number, t: CueTiming, inAt: number, outAt: number | null): number {
  const lag = i * t.stagger;
  const inK = unit((now - inAt - lag) / t.inMs);
  if (outAt === null) return inK;
  const inAtOut = unit((outAt - inAt - lag) / t.inMs);
  return inAtOut * (1 - unit((now - outAt - lag) / t.outMs));
}

/** When the last of `count` answers has left, for a cue that began to leave at `outAt`. */
export function goneAt(outAt: number, count: number, t: CueTiming): number {
  return outAt + Math.max(0, count - 1) * t.stagger + Math.max(t.outMs, t.popMs);
}

/** A box on the screen, by its middle (design px). */
export interface CueBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** An answer as the cue draws it. `big`: a surface played on (a page to draw on, a path to trace), with one curtain over the whole of it. */
export type CueAnswer = CueBox & { big: boolean };

/** An answer that is this much of the play area is a surface played on. */
export const BIG_SHARE = 0.4;

/** The most answers that get a curtain each; a game with more gets one over the play area. */
export const MOST_ANSWERS = 24;

/**
 * What a view sets (Phaser's `setData`) on a thing of its own that takes a tap and is not an answer:
 * the question's own picture that says its word again, a help button. The cue hangs no curtain on
 * it. `notAnAnswer` in src/scenes/activities/cueMarks.ts sets it.
 */
export const CUE_DATA = 'cue';
export const NOT_AN_ANSWER = 'not-answer';

/** Where a view that is played on a whole surface keeps that surface's box (the scene's data; `playSurface` in cueMarks.ts). */
export const CUE_SURFACE = 'cue.surface';

function overlapShare(a: CueBox, b: CueBox): number {
  const w = Math.min(a.x + a.w / 2, b.x + b.w / 2) - Math.max(a.x - a.w / 2, b.x - b.w / 2);
  const h = Math.min(a.y + a.h / 2, b.y + b.h / 2) - Math.max(a.y - a.h / 2, b.y - b.h / 2);
  if (w <= 0 || h <= 0) return 0;
  return (w * h) / Math.min(a.w * a.h, b.w * b.h);
}

function union(a: CueBox, b: CueBox): CueBox {
  const left = Math.min(a.x - a.w / 2, b.x - b.w / 2);
  const right = Math.max(a.x + a.w / 2, b.x + b.w / 2);
  const top = Math.min(a.y - a.h / 2, b.y - b.h / 2);
  const bottom = Math.max(a.y + a.h / 2, b.y + b.h / 2);
  return { x: (left + right) / 2, y: (top + bottom) / 2, w: right - left, h: bottom - top };
}

/** `b`, kept inside `area`; null when what is left is too small to be touched. */
function clip(b: CueBox, area: CueBox): CueBox | null {
  const l = Math.max(area.x - area.w / 2, b.x - b.w / 2);
  const r = Math.min(area.x + area.w / 2, b.x + b.w / 2);
  const t = Math.max(area.y - area.h / 2, b.y - b.h / 2);
  const u = Math.min(area.y + area.h / 2, b.y + b.h / 2);
  return r - l < 24 || u - t < 24 ? null : { x: (l + r) / 2, y: (t + u) / 2, w: r - l, h: u - t };
}

const inside = (p: CueBox, b: CueBox): boolean => Math.abs(p.x - b.x) <= b.w / 2 && Math.abs(p.y - b.y) <= b.h / 2;

/**
 * The things found, without those a view keeps free (ActivityScene.keepFree: the jigsaw's finished
 * picture button). A kept-free spot goes on taking its tap while the guide speaks, like the bar, so
 * a thing whose middle lies on one is not an answer and gets no curtain.
 */
export function notKeptFree(found: readonly CueBox[], free: readonly CueBox[]): CueBox[] {
  return free.length ? found.filter((b) => !free.some((f) => inside(b, f))) : [...found];
}

/**
 * The answers as the cue draws them, from the boxes of everything in the game that takes a tap:
 * kept inside the play area, two that lie on each other made one (a card and the zone over it), in
 * reading order (left to right, top row first). One that is most of the play area, and the surface
 * a view names (`surface`), is `big`: it gets one curtain over the whole of it, and what lies on it
 * is under that curtain and gets none of its own. No answers at all (a game that listens to the
 * whole scene and names no surface), or too many: the play area as one surface. `within`: where an
 * answer may lie at all (the panel: a view's own buttons in the bar row are answers too); the play
 * area unless given. `onlyTheQuestion`: nothing was found but a thing the view marked "not an answer"
 * (the picture that says its word again, before the round's answers are drawn): then nothing is
 * hung, so the question is never under a cloth.
 */
export function cueAnswers(found: readonly CueBox[], area: CueBox, surface: CueBox | null = null, within: CueBox = area, onlyTheQuestion = false): CueAnswer[] {
  const kept: CueBox[] = [];
  for (const b of found) {
    let box = clip(b, within);
    if (!box) continue;
    for (let i = kept.length - 1; i >= 0; i--) {
      if (overlapShare(kept[i]!, box) < 0.6) continue;
      box = union(kept[i]!, box);
      kept.splice(i, 1);
    }
    kept.push(box);
  }
  const whole = area.w * area.h;
  const big: CueBox[] = kept.filter((b) => b.w * b.h > whole * BIG_SHARE);
  const named = surface ? clip(surface, within) : null;
  if (named) {
    // The named surface takes the place of any found one that is the same thing.
    for (let i = big.length - 1; i >= 0; i--) if (overlapShare(big[i]!, named) >= 0.6) big.splice(i, 1);
    big.push(named);
  }
  const small = kept.filter((b) => b.w * b.h <= whole * BIG_SHARE && !big.some((s) => inside(b, s)));
  if (big.length + small.length === 0 && onlyTheQuestion) return [];
  if (big.length + small.length === 0 || small.length > MOST_ANSWERS) return [{ ...area, big: true }];
  const row = (b: CueBox): number => Math.round(b.y / 90);
  const order = (a: CueBox, b: CueBox): number => row(a) - row(b) || a.x - b.x;
  return [...big.sort(order).map((b) => ({ ...b, big: true })), ...small.sort(order).map((b) => ({ ...b, big: false }))];
}

/** Where one curtain hangs: the middle of its rod, the rod's height on the screen, and the cloth's size under it. */
export interface CurtainBox {
  x: number;
  top: number;
  w: number;
  h: number;
}

/** The rod's knobs stand this far past the cloth on each side, and the rod this far above the cloth's top. */
export const ROD_PAST = 6;
export const ROD_ABOVE = 12;
/** A curtain stays this far from a button of the bar. */
export const BAR_GAP = 4;

const size8 = (v: number): number => Math.max(16, Math.round(v / 8) * 8);
const floor8 = (v: number): number => Math.max(16, Math.floor(v / 8) * 8);

/**
 * The curtain over one answer. An answer's hangs a little past it on every side; a surface's is the
 * surface's own size, its rod inside the box. `keepOff`: the bar's buttons, which stay free while the
 * guide speaks and must look it (ruling L2 e): a curtain that would touch one starts lower (the button
 * is above the answer) or is cut short on that side (the answer is one of a view's own buttons in the
 * bar row), so no cloth, rod or knob lies on a thing that still takes a tap.
 */
export function curtainOver(a: CueAnswer, keepOff: readonly CueBox[] = []): CurtainBox {
  let left = a.x - a.w / 2 - (a.big ? 0 : 10);
  let right = a.x + a.w / 2 + (a.big ? 0 : 10);
  let top = a.y - a.h / 2 + (a.big ? 14 : -6);
  const bottom = a.y + a.h / 2 + (a.big ? -2 : 14);
  let cut = false;
  const touches = (k: CueBox): boolean =>
    left - ROD_PAST < k.x + k.w / 2 + BAR_GAP && right + ROD_PAST > k.x - k.w / 2 - BAR_GAP && top - ROD_ABOVE < k.y + k.h / 2 + BAR_GAP && bottom > k.y - k.h / 2 - BAR_GAP;
  const above = (k: CueBox): boolean => k.y + k.h / 2 <= a.y - a.h / 2 + 16;
  for (const k of keepOff) {
    if (!above(k) || !touches(k)) continue;
    top = k.y + k.h / 2 + BAR_GAP + ROD_ABOVE;
    cut = true;
  }
  for (const k of keepOff) {
    if (above(k) || !touches(k)) continue;
    if (a.x >= k.x) left = Math.max(left, k.x + k.w / 2 + BAR_GAP + ROD_PAST);
    else right = Math.min(right, k.x - k.w / 2 - BAR_GAP - ROD_PAST);
    cut = true;
  }
  const fit = cut || a.big ? floor8 : size8;
  return { x: (left + right) / 2, top, w: fit(right - left), h: fit(bottom - top - 4) };
}
