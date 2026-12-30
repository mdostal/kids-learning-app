/**
 * WR-01 Warm-up lines (docs/plan/activities.md 5.2): help the ladybug home
 * by tracing its path. The path fills with color as the finger moves.
 *
 * - A finger on the ladybug pulls it along the path. "On the ladybug" is its
 *   whole picture and a little more (REACH), on every level: the picture is
 *   wider than the narrow paths, and a finger on it must move it. So the
 *   levels differ by the shape of the path and how narrow it is drawn, not by
 *   how exactly the finger must keep to its middle.
 * - The finger leaves the ladybug: nothing fails; the bug waits at the edge of
 *   what is filled until the finger comes back to it. A finger that slides
 *   back onto it picks it up again without being lifted.
 * - The finger goes down away from the bug (further than GRAB, the picture and
 *   a fingertip of room around it): the hint ladder ("The ladybug is waiting
 *   for you", then the bug glows). The hint is about the ladybug, never the
 *   green dot: the dot stays at the start and the ladybug does not.
 * - The finger keeps drawing somewhere off the bug and the bug is not coming
 *   along (WANDER): the same words once, as help, not as a wrong try. A finger
 *   that stays on the bug (wiggling, or pulling the wrong way) is never told.
 * - The bug reaching its home finishes the round; the last round earns the star.
 *
 * L1 wide straight paths, L2 curves and slants, L3 zigzags and loops with a
 * narrower corridor (content/writing/levels.json).
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng, WRITING_TRIES_BEFORE_SHOW } from '../rules';
import { warmUpPath, type PathName } from './geometry';
import { toleranceOf, writingLevel } from './levels';
import { dist, PathFollower, type Point, type Tolerance } from './trace';

/** How much of the path counts as home. */
const HOME = 0.97;

/** The flier's picture is never smaller than this (design pixels), whatever the level's touch size. */
const FLIER_MIN = 96;
/** Room around the flier's picture where a finger going down still picks it up, with no hint. */
const GRAB_ROOM = 48;
/** Room around the flier's picture, to the side of the path, where a finger still pulls it along. */
const REACH_ROOM = 4;
/** How far a finger may draw with the flier not moving before the game says where it waits. */
const WANDER = 240;

/** The two warm-ups: WR-01's lines and WR-13's cursive moves share one engine. */
export type WarmUpActivity = 'warm-up-lines' | 'cursive-warm-up';

export class WarmUpLines extends Activity {
  readonly config: ReturnType<typeof writingLevel<'warm-up-lines'>>;
  readonly tolerance: Tolerance;
  readonly names: PathName[];
  readonly paths: Point[][];
  /** The size of the flier's picture (the ladybug, the kite). */
  readonly flier: number;
  /** How near the flier a finger going down must be to pick it up. */
  readonly grab: number;
  /** How far to the side of the path a finger may be and still pull the flier along. */
  readonly reach: number;
  round = 0;
  follower: PathFollower;
  /** A finger is down. */
  tracing = false;
  /** Where the finger was last. */
  private last: Point | null = null;
  /** How far the finger has drawn since the flier last moved. */
  private wander = 0;

  constructor(mode: Mode, rng: Rng, level?: number, activity: WarmUpActivity = 'warm-up-lines') {
    super(mode, WRITING_TRIES_BEFORE_SHOW);
    const c = (this.config = writingLevel(activity, mode, level) as ReturnType<typeof writingLevel<'warm-up-lines'>>);
    this.tolerance = toleranceOf(c);
    this.flier = Math.max(FLIER_MIN, c.target);
    this.grab = Math.max(c.start, this.flier / 2 + GRAB_ROOM);
    this.reach = Math.max(c.corridor, this.flier / 2 + REACH_ROOM);
    this.names = shuffle(rng, c.paths as PathName[]).slice(0, c.rounds);
    this.paths = this.names.map((n) => warmUpPath(n));
    this.follower = this.newFollower();
  }

  private newFollower(): PathFollower {
    return new PathFollower(this.path, this.config.corridor, this.reach);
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

  /** A finger goes down. Away from the flier it gets the hint, and may still slide onto the flier and pull it. */
  down(p: Point): Outcome {
    if (this.done || this.atHome) return IGNORED;
    this.tracing = true;
    this.last = p;
    if (dist(p, this.bug) <= this.grab) {
      this.wander = 0;
      return IGNORED;
    }
    // The hint has just been said: a good way further before the help line says it again.
    this.wander = -WANDER;
    return this.wrong();
  }

  /** The finger moves. Only a right answer when the bug gets home. */
  move(p: Point): Outcome {
    if (!this.tracing || this.done || this.atHome) return IGNORED;
    const from = this.last ?? p;
    const before = this.follower.progress;
    // Every point between the last one and this one: a fast finger must not leave the flier behind.
    this.follower.feedAll([from, p]);
    // Lost is drawing with the finger off the flier while it does not move; a finger on it is not lost.
    if (this.follower.progress !== before) this.wander = 0;
    else if (dist(p, this.bug) > this.reach) this.wander += dist(from, p);
    this.last = p;
    if (!this.atHome) return IGNORED;
    this.tracing = false;
    return this.right(true, this.round === this.paths.length - 1);
  }

  /**
   * The finger has drawn a good way off the flier and the flier has not come along: the child has
   * lost it. The view says where it waits (help, not a wrong try) and then calls toldLost().
   */
  get lost(): boolean {
    return this.tracing && this.wander >= WANDER;
  }

  /** The help was said: it comes again only after twice as much drawing, or once the flier has moved and is lost again. */
  toldLost(): void {
    this.wander = -WANDER;
  }

  up(): void {
    this.tracing = false;
    this.last = null;
    this.wander = 0;
  }

  get atHome(): boolean {
    return this.follower.share >= HOME;
  }

  /** After the bug is home: the next path. */
  nextPath(): boolean {
    if (this.round >= this.paths.length - 1) return false;
    this.round++;
    this.follower = this.newFollower();
    this.up();
    return true;
  }
}

/**
 * WR-13 Cursive warm-up (docs/plan/activities.md 5.2): fly the kite along the
 * cursive moves; its ribbon fills the path behind it. Lifting the finger
 * pauses the kite where it is, and putting it back down on the kite carries
 * on from there (the same engine as WR-01).
 * L1 one move, wide (an undercurve, an overcurve, a loop); L2 two of a move
 * joined; L3 a row of moves, narrower (content/writing/levels.json).
 * The kite is picked up and pulled like the ladybug (GRAB, REACH, WANDER).
 */
export class CursiveWarmUp extends WarmUpLines {
  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode, rng, level, 'cursive-warm-up');
  }
}
