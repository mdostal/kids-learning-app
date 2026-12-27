/**
 * The listening cue (backlog t-117; founder, 2026-12-26: "the children need to know ... when it's
 * speaking and you can't touch things ... and there needs to be some visual cue when you can start
 * to touch ... that comes out and makes it known that you can touch it and clears that completely").
 *
 * While taps on a game wait for the guide (src/core/listen.ts) a little curtain hangs in front of
 * each answer and the guide steps forward; when the wait ends the curtains go up, every piece of
 * the cue leaves and "your turn" sounds. One sentence is the whole rule: a curtain is down if and
 * only if a tap on that thing would be held, and nothing she must read is ever hidden.
 *
 * This file holds the rules: which form a wait gets, how long each part takes, the sound, the cue's
 * state from one frame to the next (CueMachine), what counts as an answer, and where a curtain
 * hangs. The pictures are drawn in src/scenes/activities/listenCue.ts.
 *
 * Plain TypeScript, no Phaser.
 */
import { QUIET_MS, type HoldKind } from './listen';
import type { Tone } from './sound';

/**
 * How much of the cue a wait gets:
 * - `full`: a game's opening (5 to 8 seconds the first time): the curtains come down one after
 *   another, and the answers come alive with stars when they go up;
 * - `short`: every other wait that lasts SHORTEST_MS or more, whatever it is for: a round's
 *   question, the hint after a wrong try, the second with the sound off, a word said in the middle
 *   of a game ("Night two!", a card's word). The same picture, quicker, so it is not a show every time;
 * - `guide`: a wait shorter than SHORTEST_MS: only the guide shows she is talking. The answers are
 *   left alone, and there is no "your turn" sound: it would be a flash. Also a wait the game shows
 *   by itself (the look-help of a pairs game: the cards that show are what she is meant to look at).
 * A round's question is always `short`, however short the word asked is: a child gets the same cue
 * every round, not curtains for "ladybug" and none for "cup" (found by the all-games sweep).
 */
export type CueForm = 'full' | 'short' | 'guide';

/** A wait expected to be shorter than this never changes the answers. */
export const SHORTEST_MS = 600;
/** A `guide` wait that turns out longer grows to `short` only with this much of it still to come: curtains for a last moment would be a flash. */
export const LEAST_LEFT_MS = 250;
/** An opening expected to be over this soon gets the short form (the second with the sound off). */
export const QUICK_MS = 1500;

/** The form a wait begins with. `expectedMs`: how long taps are expected to wait, the quiet after the voice included. */
export function cueForm(kind: HoldKind, expectedMs: number): CueForm {
  if (kind === 'opening') return expectedMs >= QUICK_MS ? 'full' : 'short';
  if (kind === 'ask') return 'short';
  return expectedMs < SHORTEST_MS ? 'guide' : 'short';
}

const RANK: Readonly<Record<CueForm, number>> = { guide: 0, short: 1, full: 2 };

/** The bigger of two forms: a cue that is up only ever grows (a question asked inside the opening stays the opening's). */
export function biggerForm(a: CueForm, b: CueForm): CueForm {
  return RANK[b] > RANK[a] ? b : a;
}

/**
 * The form of a wait that has gone on for `elapsedMs` and is expected to last `leftMs` more: it
 * grows when the wait turns out longer than it looked (a moment of quiet in which a line then
 * begins; an opening whose first line had not begun when taps began to wait), and never for a last
 * moment.
 */
export function grownForm(form: CueForm, kind: HoldKind, elapsedMs: number, leftMs: number): CueForm {
  if (form === 'guide') return elapsedMs + leftMs >= SHORTEST_MS && leftMs >= LEAST_LEFT_MS ? 'short' : 'guide';
  if (leftMs <= SHORTEST_MS) return form;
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
  full: { inMs: 320, outMs: 260, stagger: 70, popMs: 380 },
  short: { inMs: 180, outMs: 200, stagger: 40, popMs: 340 },
  /** Calm, or the device asks for reduced motion: fades only, nothing moves or changes size, no stagger. The glow that says "your turn" stays as long as the whole leaving may. */
  calm: { inMs: 240, outMs: 240, stagger: 0, popMs: 400 },
};

/** The timing of a form. `still`: Calm, or the device asks for reduced motion. */
export function cueTiming(form: CueForm, still: boolean): CueTiming {
  return CUE_TIMING[still ? 'calm' : form === 'full' ? 'full' : 'short'];
}

/**
 * When taps count, the curtains are gone: from the moment the cue begins to leave, the last piece
 * of it (the last curtain, the last ring of light, the last star) is off the screen this soon,
 * however many answers there are. A poke at a curtain that still hung was her answer (ruling L16).
 * The ruling says half a second; the cue is cleared on the first frame past this, so the rest is
 * room for a slow frame (measured on a busy machine: up to 52 ms).
 */
export const LIFT_MS = 400;

/** A timing for leaving with `count` answers: one after another as when they came, but closer together when there are many, so the last has left by LIFT_MS. */
export function leaveTiming(t: CueTiming, count: number): CueTiming {
  return { ...t, stagger: count > 1 ? Math.min(t.stagger, (LIFT_MS - t.outMs) / (count - 1)) : 0 };
}

/**
 * A timing for coming in with `count` answers: one after another, but closer together when there
 * are many, so the last curtain hangs within twice the time one takes (640 ms at an opening, 360 ms
 * for a question): taps wait from the first moment, and a curtain that is still on its way a
 * second later would say otherwise.
 */
export function arriveTiming(t: CueTiming, count: number): CueTiming {
  return { ...t, stagger: count > 1 ? Math.min(t.stagger, t.inMs / (count - 1)) : 0 };
}

/** How long the ring of light on answer `i` lasts, in a leaving with timing `t` (from leaveTiming): never past LIFT_MS. */
export function popLife(t: CueTiming, i: number): number {
  return Math.max(0, Math.min(t.popMs, LIFT_MS - i * t.stagger));
}

/** After a wrong try the curtains wait this long and then fade in where they hang: the "no" wiggle is seen first, and nothing comes down on the answer just tapped. */
export const WRONG_DELAY_MS = 240;

/**
 * The answers' part of a cue never comes in sooner than this after the last one began to leave, a
 * tap that has to wait gets one ring of sound from the guide in this time at most, and the rings of
 * light pop no closer together than this: with the way in and the way out, nothing in any form can
 * come and go three times in a second.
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
 * sound of taps opening. The full form adds a third note. It sounds once for a wait she sat
 * through, never for a `guide` wait, and never when the game is over.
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

/**
 * "Your turn" is held back this long after the curtains begin to go up: a wait that follows within
 * it (a hint, then its question, a frame apart) is the same wait to a child, and gets one sound at
 * its own end, not two (ruling L22). The curtains do not wait for it.
 */
export const SOUND_HOLD_MS = QUIET_MS;

/** 0 to 1, clamped. */
export function unit(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/**
 * How far in answer `i` is (0 gone, 1 fully there) at `now`, for a cue that came in at `inAt` with
 * timing `t` and, when `outAt` is set, began to leave then with timing `out` (leaveTiming; `t`
 * unless given). The way out is never slower than the way in was far.
 */
export function presence(now: number, i: number, t: CueTiming, inAt: number, outAt: number | null, out: CueTiming = t): number {
  const lag = i * t.stagger;
  const inK = unit((now - inAt - lag) / t.inMs);
  if (outAt === null) return inK;
  const inAtOut = unit((outAt - inAt - lag) / t.inMs);
  return inAtOut * (1 - unit((now - outAt - i * out.stagger) / out.outMs));
}

/** When the last of `count` answers, and its ring of light, has left, for a cue that began to leave at `outAt` with timing `t` (from leaveTiming). */
export function goneAt(outAt: number, count: number, t: CueTiming): number {
  const last = Math.max(0, count - 1);
  return outAt + Math.max(last * t.stagger + t.outMs, popLife(t, 0), last * t.stagger + popLife(t, last));
}

type Turn = 'full' | 'short';
const louder = (a: Turn | null, b: Turn | null): Turn | null => (a === 'full' || b === 'full' ? 'full' : (a ?? b));

/** What the drawing tells the machine each frame. */
export interface CueNow {
  /** Calm, or the device asks for reduced motion. */
  still: boolean;
  /** How much longer the wait is expected to last, in ms (0: not known, or over). */
  leftMs: number;
  /** The sheet that takes the taps is still up: a finger that went down on it during the wait has not lifted. */
  shieldUp: boolean;
  /** How many curtains hang. */
  answers: number;
}

/** What happened in a frame, for the drawing to act on. */
export interface CueStep {
  /** The cue began to leave: `pop` with the rings of light on the answers, `quiet` without. */
  left: 'pop' | 'quiet' | null;
  /** "Your turn" sounds now. */
  sound: Turn | null;
  /** Everything of the cue is gone as of this frame. */
  cleared: boolean;
}

/**
 * The cue from one frame to the next, with no picture in it: which form is up, when its parts came
 * in and began to leave, how the cloth comes and goes, and when "your turn" sounds. The scene tells
 * it when taps begin to wait (`hold`) and when the wait is over (`open`), and steps it every frame
 * (`tick`); the drawing reads it.
 *
 * - A wait that begins while the cue is up joins it: the cue only grows, and it is one cue.
 * - A wrong try never brings the cloth down: its curtains fade in after WRONG_DELAY_MS and fade
 *   away, also when the wrong try comes in the middle of another wait (ruling L15).
 * - The cue leaves when the wait is over and the sheet that takes the taps is really down: with a
 *   finger resting on the game the curtains stay until it lifts (ruling L18). A game that is over
 *   opens nothing, so its cue just goes, at once.
 * - "Your turn" sounds SOUND_HOLD_MS after the curtains begin to go up, and not at all when another
 *   wait begins before that: the two are one wait, and its end gets the sound (ruling L22).
 * - A wait the game shows itself (`own`) gets the guide alone, takes down curtains that hang, and
 *   ends without a sound: the game's own picture is the "your turn".
 */
export class CueMachine {
  now = 0;
  /** The form that is up (null: nothing of the cue is). */
  form: CueForm | null = null;
  /** What the wait that brought the cue up was for; and what the last wait that joined it is for. */
  kind: HoldKind = 'other';
  private lastKind: HoldKind = 'other';
  private own = false;
  /** When the guide's part came in, when the answers' part did (later after a wrong try), and when the cue began to leave. */
  inAt = 0;
  answersAt = 0;
  outAt: number | null = null;
  /** The form the curtains came in with: one that grows afterwards (an opening that turned out long) does not send them up again. */
  private inForm: CueForm = 'short';
  /** The cloth comes down from its rod, or fades in where it hangs; it goes up, or fades away. */
  enter: 'drop' | 'fade' = 'drop';
  exit: 'lift' | 'fade' = 'lift';
  /** The form that is leaving, how many curtains it had, and when the last piece of it is gone. */
  outForm: CueForm = 'short';
  outCount = 0;
  private clearAt = 0;
  private lastOutAt: number | null = null;
  private lastPopAt = -Infinity;
  private pending: { fanfare: boolean } | null = null;
  private soundAt: number | null = null;
  private soundForm: Turn = 'short';
  /** A "your turn" that a wait which followed at once took over. */
  private owed: Turn | null = null;
  private still = false;
  /** How many curtains hang, as of the last frame. */
  private count = 0;
  /** The value of #game's data-cue: `hold:full`, `hold:short`, `hold:guide`, `hold:own` (a wait the game shows itself: the guide alone, by design), `open` while it leaves, `none`. */
  mark = 'none';

  /** Taps wait from now (or go on waiting, for something else). `own`: the game shows this wait itself. */
  hold(kind: HoldKind, expectedMs: number, own = false): void {
    const form = own ? 'guide' : cueForm(kind, expectedMs);
    this.pending = null;
    if (this.soundAt !== null) {
      this.owed = louder(this.owed, this.soundForm);
      this.soundAt = null;
    }
    this.lastKind = kind;
    if (this.form !== null && this.outAt === null) {
      if (own) this.form = 'guide';
      else {
        const bigger = this.own ? form : biggerForm(this.form, form);
        if (this.form === 'guide' && bigger !== 'guide') this.bringAnswers(bigger);
        this.form = bigger;
      }
      this.own = own;
    } else {
      this.form = form;
      this.kind = kind;
      this.own = own;
      this.inAt = this.now;
      this.outAt = null;
      this.bringAnswers(form);
    }
    this.mark = own ? 'hold:own' : `hold:${this.form}`;
  }

  /** The wait is over. `fanfare` is false when nothing opens (the game is done). The cue leaves in `tick`, once the sheet is down. */
  open(fanfare: boolean): void {
    if (this.form === null || this.outAt !== null) return;
    this.pending = { fanfare };
  }

  /**
   * The game is done, or could not load: a cue that waits to leave goes without a sound, and a
   * "your turn" that has not sounded yet never does (a last word, then "All done!" a frame later).
   */
  over(): void {
    if (this.pending) this.pending.fanfare = false;
    this.soundAt = null;
    this.owed = null;
  }

  /** The game closed, or the cue is taken away: nothing is left and nothing sounds. */
  reset(): void {
    this.form = null;
    this.outAt = null;
    this.pending = null;
    this.soundAt = null;
    this.owed = null;
    this.own = false;
    this.mark = 'none';
  }

  /** True while the cue is up and has not begun to leave. */
  get holding(): boolean {
    return this.form !== null && this.outAt === null;
  }

  /** The curtains hang, or are on their way: the form that is up (or leaving) has an answers' part. */
  get curtains(): boolean {
    return this.form !== null && (this.outAt === null ? this.form : this.outForm) !== 'guide';
  }

  /** The timing the cue comes in with now, and the one it leaves with. */
  timing(): CueTiming {
    return cueTiming(this.outAt === null ? (this.form ?? 'short') : this.outForm, this.still);
  }

  /** The timing the curtains came in with, for `count` of them. */
  arriving(count: number): CueTiming {
    return arriveTiming(cueTiming(this.inForm, this.still), count);
  }

  leaving(): CueTiming {
    return leaveTiming(cueTiming(this.outForm, this.still), this.outCount);
  }

  /** How far in the guide's part is, 0 to 1. */
  guide(): number {
    if (this.form === null) return 0;
    const t = this.timing();
    return presence(this.now, 0, t, this.inAt, this.outAt);
  }

  /** How far in the curtain of answer `i` is, 0 to 1. */
  answer(i: number): number {
    if (!this.curtains) return 0;
    return presence(this.now, i, this.arriving(this.count), this.answersAt, this.outAt, this.outAt === null ? undefined : this.leaving());
  }

  /** Every one of `count` curtains hangs fully down, and the cue is not leaving: nothing of them changes until it does. */
  hung(count: number): boolean {
    if (!this.holding || !this.curtains) return false;
    const t = this.arriving(count);
    return this.now >= this.answersAt + Math.max(0, count - 1) * t.stagger + t.inMs;
  }

  /** Nothing is up, nothing is owed: the cue has no work to do. */
  get idle(): boolean {
    return this.form === null && this.soundAt === null && this.pending === null;
  }

  /** When the last piece of a leaving cue is gone. */
  get goneAt(): number {
    return this.clearAt;
  }

  /** The cloth fades (it does not come down or go up) at this moment: Calm, a wrong try. */
  get fades(): boolean {
    return this.still || (this.outAt === null ? this.enter : this.exit) === 'fade';
  }

  tick(delta: number, n: CueNow): CueStep {
    this.now += delta;
    this.still = n.still;
    // A leaving cue keeps the count it left with: each curtain goes back up from where it was.
    if (this.outAt === null) this.count = n.answers;
    const step: CueStep = { left: null, sound: null, cleared: false };
    // A game that is over opens nothing: its cue goes at once, finger or no finger.
    if (this.pending && (!this.pending.fanfare || !n.shieldUp)) step.left = this.leave(this.pending.fanfare, n.answers);
    if (this.form !== null && this.outAt === null && !this.own) {
      const grown = grownForm(this.form, this.kind, this.now - this.inAt, n.leftMs);
      if (grown !== this.form) {
        if (this.form === 'guide') this.bringAnswers(grown);
        this.form = grown;
        this.mark = `hold:${grown}`;
      }
    }
    if (this.form !== null && this.outAt !== null && this.now >= this.clearAt) {
      this.form = null;
      this.outAt = null;
      this.own = false;
      this.mark = 'none';
      step.cleared = true;
    }
    if (this.soundAt !== null && this.now >= this.soundAt) {
      step.sound = this.soundForm;
      this.soundAt = null;
    }
    return step;
  }

  private bringAnswers(form: CueForm): void {
    this.inForm = form;
    const fade = this.lastKind === 'wrong';
    this.enter = fade ? 'fade' : 'drop';
    this.answersAt = answersIn(this.now, fade && !this.still ? WRONG_DELAY_MS : 0, this.lastOutAt);
  }

  private leave(fanfare: boolean, answers: number): 'pop' | 'quiet' | null {
    this.pending = null;
    if (this.form === null || this.outAt !== null) return null;
    const form = this.form;
    this.outForm = form;
    this.outCount = form === 'guide' ? 0 : answers;
    this.outAt = this.lastOutAt = this.now;
    this.exit = this.lastKind === 'wrong' ? 'fade' : 'lift';
    const t = this.leaving();
    this.clearAt = form === 'guide' ? this.now + t.outMs : goneAt(this.now, this.outCount, t);
    // Nothing opens (the game is over): the cue just goes.
    if (!fanfare) {
      this.owed = null;
      this.mark = form === 'guide' ? 'open' : 'none';
      return 'quiet';
    }
    this.mark = 'open';
    const turn = louder(this.owed, this.own || form === 'guide' ? null : form === 'full' ? 'full' : 'short');
    this.owed = null;
    if (turn) {
      this.soundAt = this.now + SOUND_HOLD_MS;
      this.soundForm = turn;
    }
    // Only the guide showed the wait, or a ring of light has only just popped: no ring now.
    if (form === 'guide' || this.now - this.lastPopAt < GAP_MS) return 'quiet';
    this.lastPopAt = this.now;
    return 'pop';
  }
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

/**
 * A surface as a view names it: its box, and what on it is the question (the name's boxes over the
 * writing lines, the word's picture): a box, or how far down from the surface's top the question
 * reaches. The cloth starts below it (ruling L20): she reads it while the guide speaks.
 */
export type CueSurface = CueBox & { question?: CueBox | number };

/** The surface's cloth leaves this much clear under the question. */
export const UNDER_QUESTION = 4;

/** The box the cloth of a named surface covers: the surface, from below its question down. */
export function surfaceBox(s: CueSurface): CueBox {
  const top = s.y - s.h / 2;
  const bottom = s.y + s.h / 2;
  const q = s.question;
  const from = q === undefined ? top : typeof q === 'number' ? top + q : Math.max(top, q.y + q.h / 2 + UNDER_QUESTION);
  const start = Math.min(from, bottom);
  return { x: s.x, y: (start + bottom) / 2, w: s.w, h: bottom - start };
}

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

/** The question a view named on its surface, as a box: no part of the surface's curtain lies on it. Null when it named none. */
export function surfaceQuestion(s: CueSurface): CueBox | null {
  const q = s.question;
  if (q === undefined) return null;
  if (typeof q !== 'number') return q;
  return q > 0 ? { x: s.x, y: s.y - s.h / 2 + q / 2, w: s.w, h: q } : null;
}

/**
 * The answers as they are seen: each one's box with its own word or picture, where that is drawn
 * beside the thing that takes the tap and reaches past it (a flower bigger than its tap zone). The
 * cloth covers all of it, and the solid parts hang clear of all of it. `read`: what is seen and
 * takes no tap. A thing much bigger than the answer (80 px, or more than half as big again) is not
 * its picture (a pond behind the fish).
 */
export function asSeen(answers: readonly CueAnswer[], read: readonly CueBox[]): CueAnswer[] {
  return answers.map((a) => {
    if (a.big) return a;
    let box: CueBox = a;
    for (const r of read) if (inside(r, a) && r.w <= Math.max(a.w + 80, a.w * 1.6) && r.h <= Math.max(a.h + 80, a.h * 1.6)) box = union(box, r);
    return box === a ? a : { ...box, big: false };
  });
}

/**
 * Where one curtain hangs. The cloth is see-through over the answer; its solid parts (the rod, the
 * striped band, the striped hem) hang above the answer's box and below it, so nothing she reads is
 * under them (ruling L14).
 */
export interface CurtainBox {
  /** The middle of the cloth and the rod, left to right. */
  x: number;
  /** The cloth: its top edge, and its size with the band and the hem. */
  top: number;
  w: number;
  h: number;
  /** How tall the solid striped band at the cloth's top and the solid hem at its bottom are. 0: there was no room for it clear of the answer, and that part of the cloth is see-through like the rest. */
  band: number;
  hem: number;
  /** The rod: the height of its middle, and how it is drawn. `slim`: little room. `ghost`: no room clear of the answer, so it is drawn see-through. */
  rodY: number;
  rod: 'full' | 'slim' | 'ghost';
  /**
   * The cloth could not reach past the answer on a side (another answer, a word, a button of the bar
   * or the panel's edge is there), or it is a surface's own: its side edges are drawn soft, and the
   * rod has no knobs past it, so no dark line and no knob lies on the answer or its neighbour.
   */
  cut: boolean;
}

/** What a curtain keeps clear of. */
export interface CueRoom {
  /** The bar's buttons and the spots a view keeps free: they take their tap all along, so no part of a curtain lies on one. */
  keepOff?: readonly CueBox[];
  /** Every answer that gets a curtain (this one among them): neighbours share the space between them. */
  answers?: readonly CueAnswer[];
  /** What is seen and takes no tap (a word, a picture, the question): no solid part of a curtain lies on it. */
  read?: readonly CueBox[];
  /** Where a curtain may be at all (the panel). */
  within?: CueBox;
}

/** The rod's knobs stand this far past the cloth on each side. */
export const ROD_PAST = 6;
/** How tall the rod is with its knobs, and the slim one; the cloth is tucked this far under it. */
export const ROD_FULL = 12;
export const ROD_SLIM = 8;
/** Not a see-through rod: the cloth starts under it, so the two together are never more than see-through. */
export const ROD_TUCK = 2;
/** The band and the hem: as tall as this where there is room, never less than the least (else that part is see-through). */
export const BAND_FULL = 18;
export const BAND_LEAST = 8;
export const HEM_FULL = 22;
export const HEM_LEAST = 10;
/** The see-through cloth reaches this far past the answer above and below, and this far on each side. */
export const BODY_PAD = 2;
export const SIDE_PAST = 10;
/** A curtain stays this far from a button of the bar, and its solid parts this far from what is read. */
export const BAR_GAP = 4;
export const READ_GAP = 2;

const size8 = (v: number): number => Math.max(16, Math.round(v / 8) * 8);
const floor8 = (v: number): number => Math.max(16, Math.floor(v / 8) * 8);
const even = (v: number): number => Math.floor(v / 2) * 2;
/** The band and the hem come in a few heights, so an answer that slides past its neighbours does not get a new picture every frame. */
const bandOf = (room: number): number => (room >= BAND_FULL ? BAND_FULL : room >= 12 ? 12 : room >= BAND_LEAST ? BAND_LEAST : 0);
const hemOf = (room: number): number => (room >= HEM_FULL ? HEM_FULL : room >= 16 ? 16 : room >= HEM_LEAST ? HEM_LEAST : 0);

interface Edges {
  l: number;
  r: number;
  t: number;
  b: number;
}
const edges = (b: CueBox): Edges => ({ l: b.x - b.w / 2, r: b.x + b.w / 2, t: b.y - b.h / 2, b: b.y + b.h / 2 });

/**
 * Two answers, one over the other, `gap` apart: how much of the gap the lower one's rod and band
 * get (`above`) and how much the upper one's hem (`below`). The rod first, then the least hem, then
 * the least band, and what is left is shared.
 */
export function shareGap(gap: number): { above: number; below: number } {
  const g = Math.max(0, gap);
  let above = Math.min(g, ROD_FULL);
  let below = 0;
  let rest = g - above - READ_GAP;
  if (rest >= BODY_PAD + HEM_LEAST) below = BODY_PAD + HEM_LEAST;
  else if (rest > 0) below = Math.min(BODY_PAD, rest);
  rest -= below;
  if (below >= BODY_PAD + HEM_LEAST && rest >= BAND_LEAST) {
    above += BAND_LEAST;
    rest -= BAND_LEAST;
    above += Math.min(BAND_FULL - BAND_LEAST, rest / 2);
    below += Math.min(HEM_FULL - HEM_LEAST, rest / 2);
  }
  return { above, below };
}

/**
 * The curtain over one answer.
 *
 * An answer's cloth hangs a little past it on every side, see-through. Its rod and striped band
 * hang above the answer's box and its striped hem below it, as far as there is room clear of the
 * panel's edge, the bar's buttons, what is read (a word, a picture) and the next answer; with less
 * room the band and the hem get shorter and then see-through, and a rod with no room at all is
 * drawn see-through too, with the cloth starting under it. Beside another answer the two share the
 * gap, and a word or picture beside the answer cuts the cloth short there. A button of the bar beside
 * the answer (the answer is one of a view's own buttons in the bar row) cuts the curtain short on
 * that side, so no cloth, rod or knob lies on a thing that still takes a tap (ruling L2 e).
 *
 * A surface's cloth is the surface's own size. Its rod and band hang above the box where there is
 * room; else the rod lies along its top edge inside it, see-through: the surface is the answer.
 */
export function curtainOver(a: CueAnswer, room: CueRoom = {}): CurtainBox {
  const keepOff = room.keepOff ?? [];
  const others = (room.answers ?? []).filter((o) => o !== a);
  const read = room.read ?? [];
  const A = edges(a);
  let left = A.l - (a.big ? 0 : SIDE_PAST);
  let right = A.r + (a.big ? 0 : SIDE_PAST);
  let cut = a.big;
  let ceiling = -Infinity;
  let floor = Infinity;
  if (room.within) {
    const W = edges(room.within);
    if (left < W.l || right > W.r) cut = true;
    left = Math.max(left, W.l);
    right = Math.min(right, W.r);
    ceiling = W.t;
    floor = W.b;
  }
  const over = (k: Edges): boolean => k.b <= A.t + 16;
  const under = (k: Edges): boolean => k.t >= A.b - 16;
  // Beside: another answer shares the gap with this one.
  if (!a.big)
    for (const o of others) {
      const O = edges(o);
      if (o.big || Math.min(A.b, O.b) - Math.max(A.t, O.t) <= 4) continue;
      if (O.r <= A.l + 4 && (A.l + O.r) / 2 + 1 > left) {
        left = (A.l + O.r) / 2 + 1;
        cut = true;
      } else if (O.l >= A.r - 4 && (A.r + O.l) / 2 - 1 < right) {
        right = (A.r + O.l) / 2 - 1;
        cut = true;
      }
    }
  // Beside: a word or a picture that takes no tap. The cloth stops short of it.
  if (!a.big)
    for (const r of read) {
      const R = edges(r);
      if (Math.min(A.b, R.b) - Math.max(A.t, R.t) <= 4) continue;
      if (R.r <= A.l + 4 && Math.min(A.l, R.r + READ_GAP) > left) {
        left = Math.min(A.l, R.r + READ_GAP);
        cut = true;
      } else if (R.l >= A.r - 4 && Math.max(A.r, R.l - READ_GAP) < right) {
        right = Math.max(A.r, R.l - READ_GAP);
        cut = true;
      }
    }
  // Beside: a button of the bar. The curtain is cut short on that side, as far as it could reach up and down.
  for (const k of keepOff) {
    const K = edges(k);
    if (over(K) || under(K)) continue;
    if (K.b + BAR_GAP <= A.t - ROD_FULL - BAND_FULL || K.t - BAR_GAP >= A.b + BODY_PAD + HEM_FULL) continue;
    if (!(left - ROD_PAST < K.r + BAR_GAP && right + ROD_PAST > K.l - BAR_GAP)) continue;
    if (a.x >= k.x) left = Math.max(left, K.r + BAR_GAP + ROD_PAST);
    else right = Math.min(right, K.l - BAR_GAP - ROD_PAST);
    cut = true;
  }
  const spans = (k: Edges, pad: number): boolean => left - pad < k.r && right + pad > k.l;
  // Above and below: the bar's buttons, what is read, and the next answer.
  for (const k of keepOff) {
    const K = edges(k);
    if (!spans(K, ROD_PAST + BAR_GAP)) continue;
    if (over(K)) ceiling = Math.max(ceiling, K.b + BAR_GAP);
    else if (under(K)) floor = Math.min(floor, K.t - BAR_GAP);
  }
  for (const r of read) {
    const R = edges(r);
    if (!spans(R, ROD_PAST)) continue;
    if (R.b <= A.t + 6) ceiling = Math.max(ceiling, R.b + READ_GAP);
    else if (R.t >= A.b - 6) floor = Math.min(floor, R.t - READ_GAP);
  }
  for (const o of others) {
    const O = edges(o);
    if (!spans(O, 0)) continue;
    if (O.b <= A.t + 4) ceiling = Math.max(ceiling, A.t - shareGap(A.t - O.b).above);
    else if (O.t >= A.b - 4) floor = Math.min(floor, A.b + shareGap(O.t - A.b).below);
  }
  const w = (cut ? floor8 : size8)(right - left);
  // On whole pixels: a cloth between two pixels is blurred, and takes three times as long to paint.
  const x = Math.round((left + right) / 2);

  /** The curtain with this much room above the answer and below it. */
  const hang = (above: number, below: number): CurtainBox => {
    if (a.big) {
      const hem = hemOf(below);
      const bottom = A.b + hem;
      if (above >= ROD_FULL) {
        const band = bandOf(above - ROD_FULL);
        const top = Math.round(A.t - band);
        return { x, top, w, h: even(bottom - top), band, hem, rodY: top + ROD_TUCK - ROD_FULL / 2, rod: 'full', cut };
      }
      // No room over the surface: the rod lies along its top edge, on the surface itself, so it is see-through.
      const top = Math.round(Math.max(A.t, ceiling) + 2 + ROD_SLIM);
      return { x, top, w, h: Math.max(16, even(bottom - top)), band: 0, hem, rodY: top - ROD_SLIM / 2, rod: 'ghost', cut };
    }
    const hem = hemOf(below - BODY_PAD);
    const body = Math.ceil(a.h) + BODY_PAD + (hem ? BODY_PAD : Math.floor(Math.min(BODY_PAD, below)));
    if (above >= ROD_SLIM) {
      const rod = above >= ROD_FULL ? 'full' : 'slim';
      const band = bandOf(above - ROD_FULL);
      const top = Math.round(A.t - BODY_PAD - band);
      return { x, top, w, h: band + body + hem, band, hem, rodY: top + ROD_TUCK - (rod === 'full' ? ROD_FULL : ROD_SLIM) / 2, rod, cut };
    }
    // No room for a rod clear of the answer: a see-through one, as high as it can go (and under a bar button that reaches down past the answer's top), the cloth starting under it.
    const top = Math.ceil(Math.max(A.t - above, ceiling) + ROD_SLIM);
    return { x, top, w, h: Math.max(16, Math.ceil(A.b - top) + (hem ? BODY_PAD : Math.floor(Math.min(BODY_PAD, below)))) + hem, band: 0, hem, rodY: top - ROD_SLIM / 2, rod: 'ghost', cut };
  };

  let above = Math.max(0, A.t - ceiling);
  let below = Math.max(0, floor - A.b);
  let c = hang(above, below);
  // What a solid part must not lie on, wherever it is: another answer, and anything read. A picture an
  // answer lies on is the game's backdrop (a pond behind the fish): it is not read.
  const all = room.answers ?? [a];
  const stops: Edges[] = others.filter((o) => !o.big).map(edges);
  for (const r of read) {
    const R = edges(r);
    if (!all.some((o) => o.x > R.l && o.x < R.r && o.y > R.t && o.y < R.b)) stops.push(R);
  }
  const hits = (l: number, r: number, t: number, b: number): boolean => stops.some((k) => k.l < r - 0.5 && k.r > l + 0.5 && k.t < b - 0.5 && k.b > t + 0.5);
  // The hem would lie on a thing that reaches under the answer (a picture bigger than its tap): no hem.
  if (c.hem && hits(c.x - c.w / 2, c.x + c.w / 2, c.top + c.h - c.hem, c.top + c.h)) {
    below = 0;
    c = hang(above, below);
  }
  // The rod or the band would lie on a thing that reaches over the answer's top (a frog sitting on it): a see-through rod, no band.
  if (c.rod !== 'ghost') {
    const past = c.cut ? 0 : ROD_PAST;
    const tall = c.rod === 'full' ? ROD_FULL : ROD_SLIM;
    if (hits(c.x - c.w / 2 - past, c.x + c.w / 2 + past, c.rodY - tall / 2, c.top + c.band)) {
      above = 0;
      c = hang(above, below);
    }
  }
  // A side of the cloth would lie on a thing that stands beside the answer and reaches over its corner (a boat by a place to dig): soft sides, and no knobs on the rod.
  if (!c.cut && hits(c.x - c.w / 2 - ROD_PAST, c.x + c.w / 2 + ROD_PAST, c.rodY - ROD_FULL / 2, c.top + c.h)) {
    cut = true;
    c = hang(above, below);
  }
  return c;
}
