import { DONE, IGNORED, RIGHT, Score, shuffle, wrong, type Feedback, type Rng } from '../activity';
import type { Mode } from '../progress';

/**
 * Light the menorah, night by night (facts and links in docs/sources.md).
 *
 * The menorah has 8 candle holders plus the shamash, the helper candle that
 * stands higher in the middle. Holders are numbered 0 (left) to 7 (right).
 * On night n there are n candles. The first candle goes on the right and
 * each new one goes to its left; the newest (leftmost) is lit first, then the
 * rest left to right, always with the shamash.
 *
 * - Easy: nights 1, 2 and 3. The candles are already in. Light the shamash,
 *   then tap each candle (any order) while Nubbin counts.
 * - Hard: two nights from 4 to 8. Put the candles in from the right, light the
 *   shamash, then light from the left (newest first).
 */
export const HOLDERS = 8;

export type MenorahHint =
  /** Tapped a candle before lighting the shamash. */
  | 'shamash-first'
  /** Hard: put the candles in before lighting. */
  | 'place-first'
  /** Hard: candles go in from the right. */
  | 'from-right'
  /** Hard: light the newest (leftmost unlit) candle first. */
  | 'from-left'
  /** Tapped a holder with no candle tonight. */
  | 'no-candle';

export type MenorahPhase = 'place' | 'shamash' | 'light' | 'finished';

export function nightsFor(mode: Mode, rng: Rng): number[] {
  if (mode === 'easy') return [1, 2, 3];
  return shuffle([4, 5, 6, 7, 8], rng)
    .slice(0, 2)
    .sort((a, b) => a - b);
}

/** The holders that get a candle on night n: the n rightmost. */
export function holdersForNight(n: number): number[] {
  if (!Number.isInteger(n) || n < 1 || n > HOLDERS) throw new Error(`Night must be 1 to ${HOLDERS}, not ${n}`);
  return Array.from({ length: n }, (_, i) => HOLDERS - n + i);
}

export class Menorah {
  readonly score = new Score();
  readonly nights: readonly number[];
  private nightIndex = 0;
  phase: MenorahPhase = 'shamash';
  shamashLit = false;
  /** Holders with a candle in them tonight. */
  placed = new Set<number>();
  lit = new Set<number>();

  constructor(
    readonly mode: Mode,
    rng: Rng = Math.random,
  ) {
    this.nights = nightsFor(mode, rng);
    this.startNight();
  }

  /** Tonight's night number (1 to 8). */
  get night(): number {
    return this.nights[this.nightIndex];
  }

  get nightNumber(): number {
    return this.nightIndex + 1;
  }

  /** The holder the child should fill next in Hard (rightmost empty one). */
  get nextHolder(): number | null {
    if (this.phase !== 'place') return null;
    return HOLDERS - 1 - this.placed.size;
  }

  /** The candle to light next in Hard (leftmost unlit), or null in Easy / other phases. */
  get nextCandle(): number | null {
    if (this.phase !== 'light' || this.mode === 'easy') return null;
    return [...this.placed].sort((a, b) => a - b).find((h) => !this.lit.has(h)) ?? null;
  }

  /** True once a night is fully lit and the next one is waiting. Call nextNight() to go on. */
  get nightComplete(): boolean {
    return this.phase === 'light' && this.lit.size === this.night;
  }

  tapShamash(): Feedback<MenorahHint> {
    if (this.phase === 'place') return this.score.apply(wrong('place-first'));
    if (this.phase !== 'shamash') return IGNORED;
    this.shamashLit = true;
    this.phase = 'light';
    return this.score.apply(RIGHT);
  }

  /** Tap a candle holder (0 left to 7 right): places a candle (Hard) or lights one. */
  tapHolder(h: number): Feedback<MenorahHint> {
    if (!Number.isInteger(h) || h < 0 || h >= HOLDERS) return IGNORED;
    if (this.phase === 'finished' || this.nightComplete) return IGNORED;
    if (this.phase === 'place') {
      if (this.placed.has(h)) return IGNORED;
      if (h !== this.nextHolder) return this.score.apply(wrong('from-right'));
      this.placed.add(h);
      if (this.placed.size === this.night) this.phase = 'shamash';
      return this.score.apply(RIGHT);
    }
    if (!this.placed.has(h)) return this.score.apply(wrong('no-candle'));
    if (this.lit.has(h)) return IGNORED;
    if (this.phase === 'shamash') return this.score.apply(wrong('shamash-first'));
    if (this.mode === 'hard' && h !== this.nextCandle) return this.score.apply(wrong('from-left'));
    this.lit.add(h);
    if (this.lit.size < this.night) return this.score.apply(RIGHT);
    if (this.nightIndex === this.nights.length - 1) {
      this.phase = 'finished';
      return this.score.apply(DONE);
    }
    return this.score.apply(RIGHT);
  }

  /** Move on to the next night once this one is lit. */
  nextNight(): boolean {
    if (!this.nightComplete) return false;
    this.nightIndex++;
    this.startNight();
    return true;
  }

  private startNight(): void {
    this.shamashLit = false;
    this.lit = new Set();
    if (this.mode === 'easy') {
      this.placed = new Set(holdersForNight(this.night));
      this.phase = 'shamash';
    } else {
      this.placed = new Set();
      this.phase = 'place';
    }
  }
}
