/**
 * CA-05 Rainbow xylophone (docs/plan/activities.md 5.6): eight bars play a
 * scale (src/core/tune.ts). L1 is free play; L2 echoes two-note tunes and L3
 * four-note tunes.
 *
 * - Free play: every tap plays its bar. A bar played for the first time earns
 *   a point, and once all eight have sounded the star comes. Nothing is ever
 *   wrong here.
 * - Echo: the view plays a short tune, then the child copies it note by
 *   note. A right note moves on; a wrong note never sends the child back to
 *   the start, it only climbs the hint ladder (second miss: the next bar
 *   glows). Copying the whole tune ends the round.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, randInt, type Outcome, type Rng } from '../rules';
import { BARS } from '../../tune';
import { calmLevel } from './levels';

export class Xylophone extends Activity {
  readonly config: ReturnType<typeof calmLevel<'xylophone'>>;
  /** Bars played at least once (free play). */
  readonly played = new Set<number>();
  /** The tune to copy this round (echo). */
  tune: number[] = [];
  /** Which note of the tune is next. */
  pos = 0;
  round = 0;

  constructor(
    mode: Mode,
    private readonly rng: Rng,
    level?: number,
  ) {
    super(mode);
    this.config = calmLevel('xylophone', mode, level);
    if (!this.free) this.tune = this.makeTune();
  }

  get free(): boolean {
    return this.mode === 'play' || this.config.echo === 0;
  }

  get rounds(): number {
    return this.config.rounds;
  }

  /** The bar to glow for "show me": the next note, or the first bar not played yet. */
  get target(): number {
    if (this.free) {
      for (let b = 0; b < BARS; b++) if (!this.played.has(b)) return b;
      return 0;
    }
    return this.tune[this.pos] ?? 0;
  }

  /** A tune of `echo` notes that walks around the scale, never the same note twice in a row. */
  private makeTune(): number[] {
    const out: number[] = [];
    while (out.length < this.config.echo) {
      const b = randInt(this.rng, 0, BARS - 1);
      if (b !== out[out.length - 1]) out.push(b);
    }
    return out;
  }

  tap(bar: number): Outcome {
    if (this.done || bar < 0 || bar >= BARS) return IGNORED;
    if (this.free) {
      if (this.played.has(bar)) return IGNORED;
      this.played.add(bar);
      const all = this.played.size === BARS;
      return this.right(all, all);
    }
    if (bar !== this.tune[this.pos]) return this.wrong();
    this.pos++;
    if (this.pos < this.tune.length) {
      // A right note inside the tune is not a point yet: the point is the whole echo.
      return { verdict: 'right', hint: 'none', done: false, roundDone: false };
    }
    this.round++;
    const done = this.round >= this.rounds;
    const out = this.right(true, done);
    if (!done) {
      this.tune = this.makeTune();
      this.pos = 0;
    }
    return out;
  }
}
