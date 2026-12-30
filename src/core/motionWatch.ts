/**
 * The motion watch: finds things that did not come back (founder, 2026-12-25: "the stone keeps
 * increasing in size slowly as she plays").
 *
 * It is told when a move on a thing begins and ends. Moves on the same value of the same thing that
 * overlap in time make one group. When every move of a group was a there-and-back move (a bounce, a
 * wiggle, a hop), the thing must be exactly where it was before the group began once the last one
 * ends. If it is not, that is a `drift`: the fault a child sees as a thing growing or creeping away
 * under fast taps. A second never-ending move started on a value that already has one is a
 * `stacked-loop`: the two fight, and the thing ends up somewhere new when they stop.
 *
 * A group with a one-way move in it (a card growing in, a thing flying to its place) is meant to end
 * somewhere new, so it is not judged.
 *
 * Plain TypeScript, no Phaser: src/ui/motionWatch.ts feeds it from the running game, the motion
 * sweep (tools/motion/sweep.mjs) and the browser tests read it.
 */

export type WatchedValue = 'x' | 'y' | 'scaleX' | 'scaleY' | 'angle' | 'rotation' | 'alpha';

export const WATCHED: readonly WatchedValue[] = ['x', 'y', 'scaleX', 'scaleY', 'angle', 'rotation', 'alpha'];

/** How far from rest still counts as back (a rounding step, not a fault). */
export const TOLERANCE: Record<WatchedValue, number> = { x: 0.75, y: 0.75, scaleX: 0.004, scaleY: 0.004, angle: 0.5, rotation: 0.01, alpha: 0.02 };

export interface MotionFault {
  kind: 'drift' | 'stacked-loop';
  /** What moved, in words a person can find it by (scene, name or type, picture). */
  thing: string;
  value: WatchedValue;
  /** Where it was before the moves began, and where it was left. */
  rest: number;
  now: number;
  /** How many moves overlapped. */
  moves: number;
  /** Milliseconds on the watch's clock when it was found. */
  at: number;
}

interface Group {
  rest: number;
  open: Set<unknown>;
  /** Every move so far was there-and-back. */
  allBack: boolean;
  forever: Set<unknown>;
  moves: number;
}

export interface MoveNote {
  value: WatchedValue;
  /** A there-and-back move (yoyo): it means to end where it began. */
  back: boolean;
  /** It never ends by itself. */
  forever: boolean;
}

export class MotionWatch {
  private readonly groups = new WeakMap<object, Map<WatchedValue, Group>>();
  private readonly found: MotionFault[] = [];

  constructor(private readonly now: () => number = () => 0) {}

  /**
   * A move begins. `read` gives the thing's value now; `thing` names it for the report. `alive` says
   * whether an earlier move is still running: one that was killed without a word (Phaser's
   * killTweensOf) is dropped unjudged, since nobody can say where it was meant to leave the thing.
   */
  begin(
    move: unknown,
    target: object,
    notes: readonly MoveNote[],
    read: (value: WatchedValue) => number,
    thing: () => string,
    alive: (move: unknown) => boolean = () => true,
  ): void {
    let byValue = this.groups.get(target);
    if (!byValue) this.groups.set(target, (byValue = new Map()));
    for (const note of notes) {
      const current = read(note.value);
      if (!Number.isFinite(current)) continue;
      let group = byValue.get(note.value);
      if (group) {
        for (const old of group.open) {
          if (alive(old)) continue;
          group.open.delete(old);
          group.forever.delete(old);
        }
        if (group.open.size === 0) {
          byValue.delete(note.value);
          group = undefined;
        }
      }
      if (!group) byValue.set(note.value, (group = { rest: current, open: new Set(), allBack: true, forever: new Set(), moves: 0 }));
      if (note.forever && group.forever.size > 0) {
        this.note({ kind: 'stacked-loop', thing: thing(), value: note.value, rest: group.rest, now: current, moves: group.forever.size + 1, at: this.now() });
      }
      group.open.add(move);
      group.moves++;
      if (!note.back) group.allBack = false;
      if (note.forever) group.forever.add(move);
    }
  }

  /**
   * A move ended (by itself, stopped, or its thing is gone). Call it once whatever ran at the move's
   * end has run (what puts a thing back by hand counts). `gone` skips the judging: the thing was destroyed.
   */
  end(move: unknown, target: object, read: (value: WatchedValue) => number, thing: () => string, gone = false): void {
    const byValue = this.groups.get(target);
    if (!byValue) return;
    for (const [value, group] of byValue) {
      if (!group.open.delete(move)) continue;
      group.forever.delete(move);
      if (group.open.size > 0) continue;
      byValue.delete(value);
      if (gone || !group.allBack) continue;
      const current = read(value);
      if (Number.isFinite(current) && Math.abs(current - group.rest) > TOLERANCE[value]) {
        this.note({ kind: 'drift', thing: thing(), value, rest: group.rest, now: current, moves: group.moves, at: this.now() });
      }
    }
    if (byValue.size === 0) this.groups.delete(target);
  }

  private note(fault: MotionFault): void {
    // One line per thing and value: the latest, with the furthest it was left from rest.
    const same = this.found.find((f) => f.kind === fault.kind && f.thing === fault.thing && f.value === fault.value);
    if (!same) {
      this.found.push(fault);
      return;
    }
    if (Math.abs(fault.now - fault.rest) > Math.abs(same.now - same.rest)) Object.assign(same, fault);
    else same.at = fault.at;
  }

  faults(): MotionFault[] {
    return this.found.map((f) => ({ ...f }));
  }

  reset(): void {
    this.found.length = 0;
  }
}
