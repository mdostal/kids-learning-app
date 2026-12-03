/**
 * CA-08 Breathing buddy (docs/plan/activities.md 5.6): Nubbin's balloon
 * grows for "breathe in" and shrinks for "breathe out". One level; the
 * grown-up picks 3, 5 or 10 breaths (default 5). There is nothing to get
 * wrong: the child taps the balloon to start and the breaths are paced for
 * them (src/core/tune.ts BREATH). Each breath is a point; the last one earns
 * the star.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, type Outcome } from '../rules';
import { BREATH_COUNTS, type BreathCount } from '../../tune';
import { calmLevel } from './levels';

export class BreathingBuddy extends Activity {
  readonly config = calmLevel('breathing', 'easy');
  readonly count: BreathCount;
  started = false;

  constructor(mode: Mode, breaths: number = 5) {
    super(mode);
    this.count = (BREATH_COUNTS as readonly number[]).includes(breaths) ? (breaths as BreathCount) : 5;
  }

  /** The child tapped the balloon: the breaths begin. */
  start(): boolean {
    if (this.started || this.done) return false;
    this.started = true;
    return true;
  }

  /** One whole breath (in and out) finished. */
  breathe(): Outcome {
    if (!this.started || this.done) return IGNORED;
    const done = this.points + 1 >= this.count;
    return this.right(true, done);
  }
}
