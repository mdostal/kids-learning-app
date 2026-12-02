/**
 * WR-01 Warm-up lines (docs/plan/activities.md 5.2): help the ladybug home
 * by tracing its path. The path fills with color as the finger moves.
 *
 * - The finger goes down near the ladybug: the bug follows it along the path.
 * - The finger leaves the path: nothing fails; the bug waits at the edge of
 *   what is filled until the finger comes back to it.
 * - The finger goes down away from the bug: the hint ladder ("Start at the
 *   green dot", then the dot glows).
 * - The bug reaching its home finishes the round; the last round earns the star.
 *
 * L1 wide straight paths, L2 curves and slants, L3 zigzags and loops with a
 * narrower corridor (content/writing/levels.json).
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { warmUpPath, type PathName } from './geometry';
import { toleranceOf, writingLevel } from './levels';
import { dist, PathFollower, type Point, type Tolerance } from './trace';

/** How much of the path counts as home. */
const HOME = 0.97;

export class WarmUpLines extends Activity {
  readonly config: ReturnType<typeof writingLevel<'warm-up-lines'>>;
  readonly tolerance: Tolerance;
  readonly names: PathName[];
  readonly paths: Point[][];
  round = 0;
  follower: PathFollower;
  /** A finger is down on the bug and moving it. */
  tracing = false;

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = writingLevel('warm-up-lines', mode, level));
    this.tolerance = toleranceOf(c);
    this.names = shuffle(rng, c.paths as PathName[]).slice(0, c.rounds);
    this.paths = this.names.map((n) => warmUpPath(n));
    this.follower = new PathFollower(this.path, c.corridor);
  }

  get path(): Point[] {
    return this.paths[Math.min(this.round, this.paths.length - 1)];
  }

  /** Where the ladybug is (the start dot before the child begins). */
  get bug(): Point {
    return this.follower.point;
  }

  get home(): Point {
    return this.path[this.path.length - 1];
  }

  get rounds(): number {
    return this.paths.length;
  }

  /** A finger goes down. */
  down(p: Point): Outcome {
    if (this.done || this.atHome) return IGNORED;
    if (dist(p, this.bug) > this.tolerance.start) {
      this.tracing = false;
      return this.wrong();
    }
    this.tracing = true;
    return IGNORED;
  }

  /** The finger moves. Only a right answer when the bug gets home. */
  move(p: Point): Outcome {
    if (!this.tracing || this.done || this.atHome) return IGNORED;
    this.follower.feed(p);
    if (!this.atHome) return IGNORED;
    this.tracing = false;
    return this.right(true, this.round === this.paths.length - 1);
  }

  up(): void {
    this.tracing = false;
  }

  get atHome(): boolean {
    return this.follower.share >= HOME;
  }

  /** After the bug is home: the next path. */
  nextPath(): boolean {
    if (this.round >= this.paths.length - 1) return false;
    this.round++;
    this.follower = new PathFollower(this.path, this.config.corridor);
    this.tracing = false;
    return true;
  }
}
