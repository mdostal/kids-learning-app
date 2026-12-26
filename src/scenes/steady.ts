import type Phaser from 'phaser';

/**
 * Moves that go out and come back: a pop on a tap, a "no" wiggle, a little hop, a pulse.
 *
 * Why this file exists (founder, 2026-12-25: "the stone keeps increasing in size slowly as she plays"):
 * a there-and-back tween made by hand reads where the thing is NOW as the place to come back to. A
 * second tap while the first bounce is still in the air reads a size that is already too big, and that
 * size becomes the new normal. Every fast tap adds a little, for ever.
 *
 * Here the rest value (the size, place or angle a thing has when it is still) is written down when the
 * first move starts and is the only value any later move comes back to. A new move on a thing still
 * moving ends the old one, puts the thing back at rest, and starts from there. So however a child taps,
 * the thing ends exactly where it began.
 *
 * Every there-and-back move in the game goes through here: tests/unit/steadyMotion.test.ts fails on a
 * hand-made one, and the motion sweep (tools/motion/sweep.mjs, docs/dev.md "Motion sweep") mashes every
 * game and fails on anything that did not come back.
 */

/** What a move may change. `scale` means both scaleX and scaleY. */
export type MoveProp = 'x' | 'y' | 'scale' | 'scaleX' | 'scaleY' | 'angle' | 'rotation' | 'alpha';
type Axis = Exclude<MoveProp, 'scale'>;

/** How far to go: a value, or worked out from the rest value (`(rest) => rest * 1.15`). */
export type Peak = number | ((rest: number) => number);
export type Move = Partial<Record<MoveProp, Peak>>;

export interface MoveOptions {
  /** One way, in ms (the way back takes the same). */
  duration?: number;
  ease?: string;
  delay?: number;
  /** Extra there-and-backs after the first; -1 keeps going until `settle`. */
  repeat?: number;
  hold?: number;
  repeatDelay?: number;
  /** Runs when the move has come back to rest by itself (not when a newer move or `settle` ended it). */
  onComplete?: () => void;
}

type Mover = object;

interface Flight {
  rest: Map<Axis, number>;
  tween: Phaser.Tweens.Tween;
}

const flights = new WeakMap<Mover, Flight[]>();

function axes(move: Move): Map<Axis, Peak> {
  const out = new Map<Axis, Peak>();
  for (const [key, peak] of Object.entries(move) as [MoveProp, Peak | undefined][]) {
    if (peak === undefined) continue;
    if (key === 'scale') {
      if (!out.has('scaleX')) out.set('scaleX', peak);
      if (!out.has('scaleY')) out.set('scaleY', peak);
    } else out.set(key, peak);
  }
  return out;
}

function put(target: Mover, rest: Map<Axis, number>): void {
  const t = target as Record<Axis, number>;
  for (const [axis, value] of rest) t[axis] = value;
}

/** End the moves on `target` that touch any of `touching` (all of them when left out) and put it back at rest. */
function end(target: Mover, touching?: Iterable<Axis>): void {
  const list = flights.get(target);
  if (!list) return;
  const wanted = touching ? new Set(touching) : null;
  const keep: Flight[] = [];
  for (const flight of list) {
    if (wanted && ![...flight.rest.keys()].some((axis) => wanted.has(axis))) {
      keep.push(flight);
      continue;
    }
    // Back at rest first, then the stop: whoever hears the stop (the motion watch) sees the thing at rest.
    put(target, flight.rest);
    flight.tween.stop();
  }
  if (keep.length) flights.set(target, keep);
  else flights.delete(target);
}

/**
 * Move `targets` out to `move` and back to where they rest. Safe to call again at any moment: the
 * thing never ends anywhere but at rest. A repeating move (`repeat: -1`) is ended with `settle`.
 * Returns false when nothing moved (every target was owned by a tween made elsewhere).
 */
export function thereAndBack(
  scene: Phaser.Scene,
  targets: Mover | readonly Mover[],
  move: Move,
  opts: MoveOptions = {},
): boolean {
  const list: readonly Mover[] = Array.isArray(targets) ? (targets as readonly Mover[]) : [targets as Mover];
  const wanted = axes(move);
  if (wanted.size === 0) return false;
  let left = list.length;
  let started = 0;
  for (const target of list) {
    end(target, wanted.keys());
    // A tween made somewhere else (a card still growing in, a thing flying to its place) owns these values
    // until it lands: a bounce on top would write down a rest value from the middle of that move.
    if (movedElsewhere(scene, target, wanted)) {
      left--;
      continue;
    }
    const t = target as Record<Axis, number>;
    const rest = new Map<Axis, number>();
    const to: Record<string, number> = {};
    for (const [axis, peak] of wanted) {
      const now = t[axis];
      if (typeof now !== 'number' || !Number.isFinite(now)) continue;
      rest.set(axis, now);
      to[axis] = typeof peak === 'function' ? peak(now) : peak;
    }
    if (rest.size === 0) {
      left--;
      continue;
    }
    const flight: Flight = { rest, tween: undefined as unknown as Phaser.Tweens.Tween };
    flight.tween = scene.tweens.add({
      targets: target,
      ...to,
      duration: opts.duration ?? 110,
      yoyo: true, // steady-ok: this is the one place a there-and-back tween is made
      ...(opts.ease ? { ease: opts.ease } : {}),
      ...(opts.delay ? { delay: opts.delay } : {}),
      ...(opts.repeat ? { repeat: opts.repeat } : {}),
      ...(opts.hold ? { hold: opts.hold } : {}),
      ...(opts.repeatDelay ? { repeatDelay: opts.repeatDelay } : {}),
      onComplete: () => {
        put(target, rest);
        const mine = (flights.get(target) ?? []).filter((f) => f !== flight);
        if (mine.length) flights.set(target, mine);
        else flights.delete(target);
        if (--left === 0) opts.onComplete?.();
      },
    });
    flights.set(target, [...(flights.get(target) ?? []), flight]);
    started++;
  }
  // Nothing could move (see movedElsewhere): what was to follow the move still follows.
  if (started === 0) opts.onComplete?.();
  return started > 0;
}

/** True when a tween not made here is changing one of these values on `target` right now. */
function movedElsewhere(scene: Phaser.Scene, target: Mover, wanted: Map<Axis, Peak>): boolean {
  const manager = scene.tweens as Phaser.Tweens.TweenManager & { getTweensOf?: (t: object) => Phaser.Tweens.Tween[] };
  if (typeof manager.getTweensOf !== 'function') return false;
  const mine = new Set((flights.get(target) ?? []).map((f) => f.tween));
  for (const tween of manager.getTweensOf(target)) {
    if (mine.has(tween)) continue;
    const t = tween as unknown as { isDestroyed?: () => boolean; isPendingRemove?: () => boolean; data?: ({ key?: string } | null)[] };
    if (t.isDestroyed?.() || t.isPendingRemove?.()) continue;
    if ((t.data ?? []).some((d) => d?.key !== undefined && wanted.has(d.key as Axis))) return true;
  }
  return false;
}

/** Stop any there-and-back move on these things and put them back at rest (before a thing is moved for real, or reused). */
export function settle(targets: Mover | readonly Mover[]): void {
  const list: readonly Mover[] = Array.isArray(targets) ? (targets as readonly Mover[]) : [targets as Mover];
  for (const target of list) end(target);
}

/** True while a there-and-back move made here is still in the air on `target`. */
export function inFlight(target: Mover): boolean {
  return (flights.get(target)?.length ?? 0) > 0;
}

/** The value `axis` comes back to: its rest value while a move is in the air, else what it is now. */
export function restOf(target: Mover, axis: Axis): number {
  for (const flight of flights.get(target) ?? []) {
    const rest = flight.rest.get(axis);
    if (rest !== undefined) return rest;
  }
  return (target as Record<Axis, number>)[axis];
}

/** A pop: a little bigger and back (`by` 1.15 is 15% bigger). */
export function bounce(scene: Phaser.Scene, targets: Mover | readonly Mover[], by = 1.15, opts: MoveOptions = {}): void {
  thereAndBack(scene, targets, { scale: (rest) => rest * by }, { duration: 110, ...opts });
}

/** A "no" wiggle: a few quick steps to the side and back. */
export function wiggle(scene: Phaser.Scene, targets: Mover | readonly Mover[], dx = 12, opts: MoveOptions = {}): boolean {
  return thereAndBack(scene, targets, { x: (rest) => rest + dx }, { duration: 60, repeat: 2, ...opts });
}

/** A hop: up a little (`dy` px) and back down. */
export function hop(scene: Phaser.Scene, targets: Mover | readonly Mover[], dy = 14, opts: MoveOptions = {}): void {
  thereAndBack(scene, targets, { y: (rest) => rest - dy }, { duration: 140, ...opts });
}
