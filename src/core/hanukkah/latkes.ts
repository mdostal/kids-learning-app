import { DONE, IGNORED, RIGHT, Score, wrong, type Feedback } from '../activity';
import type { Mode } from '../progress';

/**
 * Make latkes (facts and links in docs/sources.md): grate the potatoes, mix,
 * scoop latkes into the (pretend) pan, flip each one when it turns golden,
 * then add a topping: applesauce or sour cream, both are right.
 *
 * - Easy: 3 latkes; the next tool glows, so a child can follow along.
 * - Hard: 5 latkes and nothing glows; tapping a tool too early gets a hint
 *   about what comes first.
 */
export type LatkeStep = 'grate' | 'mix' | 'scoop' | 'fry' | 'topping';
export const STEPS: readonly LatkeStep[] = ['grate', 'mix', 'scoop', 'fry', 'topping'];

export type Topping = 'applesauce' | 'sour-cream';

export type LatkeHint =
  /** Tapped a later tool too early: the hint names the step to do now. */
  | `now-${LatkeStep}`
  /** Scooped more latkes than the pan holds. */
  | 'enough'
  /** Tried to flip a latke that is not golden yet. */
  | 'wait-golden';

/** Taps on the potato to grate it. */
export const GRATE_TAPS = 3;
/** How long one side takes to turn golden, in ms. */
export const SIDE_ONE_MS = 2500;
/** How long the second side takes once flipped, in ms. */
export const SIDE_TWO_MS = 1800;

export type LatkeState = 'pale' | 'golden' | 'flipped' | 'cooked';

export function latkesFor(mode: Mode): number {
  return mode === 'easy' ? 3 : 5;
}

export class Latkes {
  readonly score = new Score();
  readonly target: number;
  step: LatkeStep = 'grate';
  grated = 0;
  /** One entry per latke in the pan. */
  pan: { state: LatkeState; ms: number }[] = [];
  topping: Topping | null = null;

  constructor(readonly mode: Mode) {
    this.target = latkesFor(mode);
  }

  /** In Easy the next tool glows; in Hard nothing does. */
  get glowing(): LatkeStep | null {
    return this.mode === 'easy' && !this.score.done ? this.step : null;
  }

  /** Use a tool: the potato (grate), the bowl (mix), the spoon (scoop). */
  use(tool: 'grate' | 'mix' | 'scoop'): Feedback<LatkeHint> {
    if (this.score.done) return IGNORED;
    if (tool !== this.step) {
      // Scooping again once the pan is full is a counting slip, not an order slip.
      if (tool === 'scoop' && this.step === 'fry') return this.score.apply(wrong('enough'));
      if (STEPS.indexOf(tool) < STEPS.indexOf(this.step)) return IGNORED; // already done
      return this.score.apply(wrong(`now-${this.step}`));
    }
    if (tool === 'grate') {
      this.grated++;
      if (this.grated === GRATE_TAPS) this.step = 'mix';
    } else if (tool === 'mix') this.step = 'scoop';
    else {
      this.pan.push({ state: 'pale', ms: 0 });
      if (this.pan.length === this.target) this.step = 'fry';
    }
    return this.score.apply(RIGHT);
  }

  /** Time passes in the pan. Returns true if any latke changed. */
  tick(ms: number): boolean {
    let changed = false;
    for (const l of this.pan) {
      if (l.state === 'golden' || l.state === 'cooked') continue;
      l.ms += ms;
      if (l.state === 'pale' && l.ms >= SIDE_ONE_MS) {
        l.state = 'golden';
        changed = true;
      } else if (l.state === 'flipped' && l.ms >= SIDE_TWO_MS) {
        l.state = 'cooked';
        changed = true;
      }
    }
    if (this.step === 'fry' && this.pan.length === this.target && this.pan.every((l) => l.state === 'cooked')) {
      this.step = 'topping';
      changed = true;
    }
    return changed;
  }

  /** Tap a latke in the pan to flip it. */
  flip(i: number): Feedback<LatkeHint> {
    const l = this.pan[i];
    if (!l || this.score.done) return IGNORED;
    if (l.state === 'pale') return this.score.apply(wrong('wait-golden'));
    if (l.state !== 'golden') return IGNORED;
    l.state = 'flipped';
    l.ms = 0;
    return this.score.apply(RIGHT);
  }

  /** Put a topping on: applesauce or sour cream are both right. */
  addTopping(t: Topping): Feedback<LatkeHint> {
    if (this.score.done) return IGNORED;
    if (this.step !== 'topping') return this.score.apply(wrong(`now-${this.step}`));
    this.topping = t;
    return this.score.apply(DONE);
  }
}
