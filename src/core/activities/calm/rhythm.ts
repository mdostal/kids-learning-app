/**
 * CA-07 Rhythm drums (docs/plan/activities.md 5.6): tap a drum along with a
 * bouncing frog, then copy short rhythms. L1 any tap counts; L2 copy three
 * even beats; L3 copy rhythms with long and short beats.
 *
 * Timing is wide on purpose (plan: ±250 ms, wider at the grown-up's slow
 * tempo, src/core/tune.ts TEMPO). Taps are judged by the gaps between them,
 * so a slow start never counts. A pause longer than two long beats starts
 * the copy again from the first tap, without calling it wrong.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { TEMPO, matchRhythm, type Beat, type Tempo } from '../../tune';
import { calmLevel } from './levels';

/** L3 rhythms: four beats with at least one long one (the last beat's length is not heard, so it is short). */
export const LONG_SHORT: readonly Beat[][] = [
  [2, 1, 1, 1],
  [1, 2, 1, 1],
  [1, 1, 2, 1],
  [2, 1, 2, 1],
];

export class RhythmDrums extends Activity {
  readonly config: ReturnType<typeof calmLevel<'rhythm'>>;
  readonly beatMs: number;
  readonly windowMs: number;
  round = 0;
  /** The rhythm to copy this round. */
  pattern: Beat[] = [];
  /** Tap times (ms) of the copy so far. */
  taps: number[] = [];
  private last = -1;

  constructor(
    mode: Mode,
    private readonly rng: Rng,
    tempo: Tempo = 'normal',
    level?: number,
  ) {
    super(mode);
    this.config = calmLevel('rhythm', mode, level);
    ({ beatMs: this.beatMs, windowMs: this.windowMs } = TEMPO[tempo]);
    if (!this.free) this.pattern = this.makePattern();
  }

  /** L1: tap along, any tap counts. */
  get free(): boolean {
    return this.config.beats === 0;
  }

  get rounds(): number {
    return this.free ? this.config.taps : this.config.rounds;
  }

  private makePattern(): Beat[] {
    if (!this.config.long) return Array.from({ length: this.config.beats }, () => 1 as Beat);
    const pool = LONG_SHORT.filter((p) => p.join() !== this.pattern.join());
    return [...shuffle(this.rng, pool)[0]];
  }

  /** Start the copy again (the view calls this after playing the rhythm). */
  listen(): void {
    this.taps = [];
    this.last = -1;
  }

  /** A drum tap at time `ms` (the pointer's own time stamp). */
  tap(ms: number): Outcome {
    if (this.done) return IGNORED;
    if (this.free) {
      this.round++;
      const done = this.round >= this.config.taps;
      return this.right(done, done);
    }
    if (this.last >= 0 && ms - this.last > 2 * 2 * this.beatMs + this.windowMs) this.taps = [];
    this.last = ms;
    this.taps.push(ms);
    if (this.taps.length < this.pattern.length) return IGNORED;
    const ok = matchRhythm(this.taps, this.pattern, this.beatMs, this.windowMs);
    this.taps = [];
    this.last = -1;
    if (!ok) return this.wrong();
    this.round++;
    const done = this.round >= this.config.rounds;
    const out = this.right(true, done);
    if (!done) this.pattern = this.makePattern();
    return out;
  }
}
