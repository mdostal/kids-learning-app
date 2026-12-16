/**
 * Musical toys on the home map (PANT-2650 plan §2, PANT-2651): the Frosted
 * Chime Footbridge, the Acorn Xylophone and the twilight dial bell.
 *
 * Every toy plays the same pentatonic scale (`PENTA` in tune.ts), so any notes
 * a child hits together sound pleasant. Each note is built in code from plain
 * oscillators (README originality rule): a body, a partial that gives it its
 * wood or bell colour, and a short foley sound (snow, wood or ice) under it.
 * The scene plays the three lists in the same frame, so they overlap.
 *
 * `VoiceBudget` keeps rapid taps from stacking up and clipping: a few notes at
 * once, one part no faster than every 70 ms, and a note over budget is dropped
 * (never queued, so nothing plays late). Its foley still plays, so every tap answers.
 *
 * Pure data and maths (no Phaser, no audio). The clock is injected for tests.
 */

import type { Tone } from '../sound';
import { PENTA } from '../tune';

export type ToyVoice = 'marimba' | 'celesta';
export type ToyFoley = 'snow' | 'wood' | 'ice';

/** One toy note as three lists of tones to play in the same frame. */
export interface ToyNote {
  /** The pitched note, held for the voice. */
  body: Tone[];
  /** The colour on top: marimba's wooden "tock", celesta's bell shimmer. Empty in calm mode for marimba. */
  partial: Tone[];
  /** The short surface sound under the note. Plays even when the note is dropped. */
  foley: Tone[];
}

export interface ToyOptions {
  /** Calm mode: softer (x 0.6), and no marimba "tock". */
  calm?: boolean;
  /** Lite tier: no icicle tick. */
  lite?: boolean;
}

/** Calm mode plays every toy this much softer. */
export const CALM_TOY_VOL = 0.6;

/** The longest a part may be re-struck (ms): a child drumming one plank plays about 14 notes a second at most. */
export const RETRIGGER_MS = 70;

/** How many notes may ring at once. */
export const TOY_VOICES = { rich: 6, lite: 4, calm: 3 } as const;

const VOICES: Record<ToyVoice, { ms: number; vol: number; partialMult: number; partialMs: number; partialVol: number }> = {
  marimba: { ms: 260, vol: 0.5, partialMult: 4, partialMs: 70, partialVol: 0.12 },
  celesta: { ms: 520, vol: 0.45, partialMult: 2, partialMs: 360, partialVol: 0.15 },
};

const FOLEY: Record<ToyFoley, Tone> = {
  snow: { freq: 185, to: 130, ms: 40, wave: 'triangle', vol: 0.12 },
  wood: { freq: 240, to: 180, ms: 45, wave: 'triangle', vol: 0.16 },
  ice: { freq: 2400, to: 2200, ms: 30, wave: 'sine', vol: 0.1 },
};

/** The pitch of scale degree `deg` (clamped to 0..7). */
export function toyFreq(deg: number): number {
  return PENTA[Math.min(PENTA.length - 1, Math.max(0, Math.round(deg)))];
}

/** How long a voice's note rings (ms): the budget holds the voice this long. */
export function voiceMs(voice: ToyVoice): number {
  return VOICES[voice].ms;
}

/** The foley tones for some surfaces (the icicle tick is Rich only). */
export function foleyTones(surfaces: readonly ToyFoley[], opts: ToyOptions = {}): Tone[] {
  const k = opts.calm ? CALM_TOY_VOL : 1;
  return surfaces
    .filter((s) => !(s === 'ice' && opts.lite))
    .map((s) => ({ ...FOLEY[s], vol: (FOLEY[s].vol ?? 1) * k }));
}

/** One toy note: degree `deg` of the pentatonic scale on `voice`, over `surfaces`. */
export function toyNote(voice: ToyVoice, deg: number, surfaces: readonly ToyFoley[] = [], opts: ToyOptions = {}): ToyNote {
  const v = VOICES[voice];
  const f = toyFreq(deg);
  const k = opts.calm ? CALM_TOY_VOL : 1;
  const dropPartial = opts.calm && voice === 'marimba';
  return {
    body: [{ freq: f, ms: v.ms, wave: 'sine', vol: v.vol * k }],
    partial: dropPartial ? [] : [{ freq: f * v.partialMult, ms: v.partialMs, wave: 'sine', vol: v.partialVol * k }],
    foley: foleyTones(surfaces, opts),
  };
}

/** A run of degrees `gapMs` apart as one list (the acorn rolling down the logs, the dial bell). */
export function toyRun(voice: ToyVoice, degrees: readonly number[], gapMs: number, opts: ToyOptions = {}): Tone[] {
  const v = VOICES[voice];
  const k = opts.calm ? CALM_TOY_VOL : 1;
  return degrees.flatMap((d, i) => {
    const note: Tone = { freq: toyFreq(d), ms: Math.min(v.ms, gapMs), wave: 'sine', vol: v.vol * k };
    const rest = gapMs - note.ms;
    return i < degrees.length - 1 && rest > 0 ? [note, { freq: 0, ms: rest }] : [note];
  });
}

/** How many voices a tier and mode allow. */
export function voiceLimit(tier: 'rich' | 'lite', calm = false): number {
  return calm ? TOY_VOICES.calm : TOY_VOICES[tier];
}

/**
 * Counts the notes ringing now. `tryStart` says whether a new note may play:
 * not if the same part was struck under RETRIGGER_MS ago, and not if `max`
 * voices already ring. A refused note is dropped and counted, never queued.
 */
export class VoiceBudget {
  private ends: number[] = [];
  private lastHit = new Map<string, number>();
  private _dropped = 0;

  constructor(
    private max: number,
    private readonly now: () => number,
  ) {}

  /** Change the limit (quality tier or calm mode switched). Notes already ringing finish. */
  setMax(max: number): void {
    this.max = Math.max(1, Math.floor(max));
  }

  get limit(): number {
    return this.max;
  }

  /** Notes ringing now. */
  get active(): number {
    this.prune(this.now());
    return this.ends.length;
  }

  /** Notes refused so far (a running total for the test hook). */
  get dropped(): number {
    return this._dropped;
  }

  /** May part `key` start a note held for `holdMs`? If yes, the voice is taken. */
  tryStart(key: string, holdMs: number): boolean {
    const t = this.now();
    this.prune(t);
    const last = this.lastHit.get(key);
    if (last !== undefined && t - last < RETRIGGER_MS) {
      this._dropped++;
      return false;
    }
    if (this.ends.length >= this.max) {
      this._dropped++;
      return false;
    }
    this.lastHit.set(key, t);
    this.ends.push(t + holdMs);
    return true;
  }

  private prune(t: number): void {
    if (this.ends.length === 0) return;
    this.ends = this.ends.filter((end) => end > t);
  }
}

/** A full crossing must take no longer than this (ms), and the beaver claps at most this often. */
export const CROSSING_MS = 6000;
export const BEAVER_COOLDOWN_MS = 20_000;

/**
 * Watches the footbridge planks stepped on (by index, west to east) and says when the
 * guide has crossed the whole bridge one way: every plank in order, from one end to
 * the other, within `CROSSING_MS`. Standing on a plank adds nothing; turning back starts
 * over from where the guide turned. After a crossing the beaver rests for `BEAVER_COOLDOWN_MS`.
 */
export class CrossingWatch {
  private from = -1;
  private last = -1;
  private dir = 0;
  private start = 0;
  private clappedAt = -Infinity;

  constructor(private readonly planks: number) {}

  /** The guide stepped on plank `i` at `now` (ms). True when that completes a crossing and the beaver is ready. */
  step(i: number, now: number): boolean {
    if (i === this.last) return false;
    const d = i - this.last;
    const next = this.last >= 0 && Math.abs(d) === 1;
    if (next && (this.dir === 0 || Math.sign(d) === this.dir) && now - this.start <= CROSSING_MS) {
      this.dir = Math.sign(d);
      this.last = i;
    } else if (next) {
      // Turned back (or dawdled): a new crossing starts from the plank just left.
      this.from = this.last;
      this.last = i;
      this.dir = Math.sign(d);
      this.start = now;
    } else {
      this.from = i;
      this.last = i;
      this.dir = 0;
      this.start = now;
    }
    const end = this.planks - 1;
    const crossed = (this.from === 0 && this.last === end) || (this.from === end && this.last === 0);
    if (!crossed || now - this.clappedAt < BEAVER_COOLDOWN_MS) return false;
    this.clappedAt = now;
    this.from = this.last = -1;
    this.dir = 0;
    return true;
  }
}
