/**
 * The listening cue (backlog t-117; founder, 2026-12-26: "the children need to know ... when it's
 * speaking and you can't touch things ... and there needs to be some visual cue when you can start
 * to touch").
 *
 * While taps on a game wait for the guide (src/core/listen.ts) the cue shows whose turn it is, and
 * when the wait ends it leaves completely with a clear "your turn". This file holds the rules every
 * form of the cue shares: which form a wait gets, how long each part takes, and the sound. The
 * pictures are drawn in src/scenes/activities/listenCue.ts; a DOM screen (the studios) would follow
 * the same rules with its own pictures (docs/decisions.md, "The listening cue").
 *
 * A design round: three options, behind a switch only the tools can set. Without the switch the
 * game is as it was.
 *
 * Plain TypeScript, no Phaser.
 */
import type { HoldKind } from './listen';
import type { Tone } from './sound';

/** The options of the design round: curtains (a), asleep (b), the light (c), and the second pass of the one the panel liked best (a2). */
export const CUE_OPTIONS = ['a', 'b', 'c', 'a2'] as const;
export type CueOption = (typeof CUE_OPTIONS)[number];

/** A page global only the browser tools set (like TEST_LISTEN_GLOBAL): which option to draw. */
export const TEST_CUE_GLOBAL = '__klaTestCue';

/**
 * Which option to draw: none, unless a tool's browser asks (`navigator.webdriver`) with the page
 * global or `?cue=a|b|c` in the address. A child's device never has either.
 */
export function cueOption(
  webdriver: boolean = typeof navigator !== 'undefined' && navigator.webdriver === true,
  pin: unknown = (globalThis as Record<string, unknown>)[TEST_CUE_GLOBAL],
  search: string = typeof location !== 'undefined' ? location.search : '',
): CueOption | null {
  if (!webdriver) return null;
  const asked = typeof pin === 'string' ? pin : new URLSearchParams(search).get('cue');
  return (CUE_OPTIONS as readonly string[]).includes(asked ?? '') ? (asked as CueOption) : null;
}

/**
 * How much of the cue a wait gets:
 * - `full`: a game's opening (5 to 8 seconds the first time): the guide and the answers both change;
 * - `short`: a round's question, the hint after a wrong try, the second with the sound off: the
 *   same picture, lighter and quicker, so it is not a show every round;
 * - `guide`: a card's word, "A match!", anything under SHORTEST_MS: only the guide shows she is
 *   talking. The answers are left alone, and there is no "your turn" sound: it would be a flash.
 */
export type CueForm = 'full' | 'short' | 'guide';

/** A wait expected to be shorter than this never changes the answers. */
export const SHORTEST_MS = 600;
/** A `guide` wait that goes on this long becomes `short`: a long wait is never left unexplained. */
export const UPGRADE_MS = 1200;

export function cueForm(kind: HoldKind, expectedMs: number): CueForm {
  if (kind === 'opening') return 'full';
  if (kind === 'other' || expectedMs < SHORTEST_MS) return 'guide';
  return 'short';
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
  /** Calm, or the device asks for reduced motion: fades only, nothing moves, no stagger. */
  calm: { inMs: 240, outMs: 240, stagger: 0, popMs: 520 },
};

/** After a wrong try the answers' part waits this long: the "no" wiggle is seen first, and nothing drops on the tap. */
export const WRONG_DELAY_MS = 240;

/**
 * "Your turn": a soft rising pair from the game's own tone player (no voice, no new clip). Not the
 * door (C E G), not the right answer's sparkle (A B high) and not the tap: a child learns it as the
 * sound of taps opening. The full form adds a third note.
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

/**
 * Option c: how far along its way the light is (0 at the guide, 1 at the answers) while the guide
 * speaks. It follows what has been said of what is expected, and keeps a last stretch (HOVER_AT to
 * 1) for the moment taps open, so it never arrives early: a wait that runs long hovers there.
 */
export const HOVER_AT = 0.84;
export function lightAlong(elapsedMs: number, leftMs: number): number {
  const whole = elapsedMs + Math.max(0, leftMs);
  return whole <= 0 ? HOVER_AT : HOVER_AT * unit(elapsedMs / whole);
}

/** A box on the screen, by its middle (design px). */
export interface CueBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** An answer this much of the play area is not covered: the cue frames it (a page to draw on, a path to trace). */
export const BIG_SHARE = 0.4;

/** The most answers that get their own piece; a game with more gets one frame round them all. */
export const MOST_ANSWERS = 24;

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

/**
 * The answers as the cue draws them, from the boxes of everything in the game that takes a tap:
 * kept inside the play area, two that lie on each other made one (a card and the zone over it),
 * in reading order (left to right, top row first), and marked `big` when one is most of the play
 * area. No answers at all (a game that listens to the whole scene), or too many: the play area as
 * one big answer.
 */
export function cueAnswers(found: readonly CueBox[], area: CueBox): (CueBox & { big: boolean })[] {
  const left = area.x - area.w / 2;
  const right = area.x + area.w / 2;
  const top = area.y - area.h / 2;
  const bottom = area.y + area.h / 2;
  const kept: CueBox[] = [];
  for (const b of found) {
    const l = Math.max(left, b.x - b.w / 2);
    const r = Math.min(right, b.x + b.w / 2);
    const t = Math.max(top, b.y - b.h / 2);
    const u = Math.min(bottom, b.y + b.h / 2);
    if (r - l < 24 || u - t < 24) continue;
    let box: CueBox = { x: (l + r) / 2, y: (t + u) / 2, w: r - l, h: u - t };
    for (let i = kept.length - 1; i >= 0; i--) {
      if (overlapShare(kept[i]!, box) < 0.6) continue;
      box = union(kept[i]!, box);
      kept.splice(i, 1);
    }
    kept.push(box);
  }
  const whole = area.w * area.h;
  if (kept.length === 0 || kept.length > MOST_ANSWERS) return [{ ...area, big: true }];
  const row = (b: CueBox): number => Math.round(b.y / 90);
  return kept.sort((a, b) => row(a) - row(b) || a.x - b.x).map((b) => ({ ...b, big: b.w * b.h > whole * BIG_SHARE }));
}
