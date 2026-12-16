/**
 * Distance-driven stride maths (PANT-2632, plan §2 in docs/plan/grounded-walk-footprints-occlusion-sled.md).
 *
 * One stride phase drives the walkA/walkB frame swap, the plant squash, the footprint and the
 * footstep foley, so all four land on the same frame. The phase comes from distance walked, not
 * the clock, so feet never slide when the speed or the skin's walk rate changes.
 */

/** Ground walking speed of a puppet (px/s). */
export const WALK_SPEED = 245;

/** Forward lean while walking (degrees), ramped in over LEAN_IN_S and out over LEAN_OUT_S. */
export const WALK_LEAN_DEG = 1.35;
export const LEAN_IN_S = 0.12;
export const LEAN_OUT_S = 0.16;

/** On arrival, stamp one closing print when the last plant was this many steps ago or more. */
export const CLOSING_STEP_FRACTION = 0.4;

/** Distance between two foot plants for a skin: keeps today's cadence of 2 × walkRate plants/s at WALK_SPEED. */
export function stepPxFor(walkRate: number): number {
  return WALK_SPEED / (2 * walkRate);
}

/** Stride phase (radians) after `dist` px: a foot plants at every multiple of π. */
export function stridePhaseAt(dist: number, stepPx: number): number {
  return (Math.PI * dist) / stepPx;
}

/** How high the swinging foot is lifted (0 planted … 1 mid-stride); the curve the walk pose uses. */
export function strideLift(phase: number): number {
  return Math.pow(Math.abs(Math.sin(phase)), 1.65);
}

/** Index of the last plant at or before `dist` (plant k sits at k × stepPx). */
export function plantIndex(dist: number, stepPx: number): number {
  return Math.floor(dist / stepPx);
}

/**
 * The foot that plants at plant `k` (k ≥ 1): the foot that was swinging just before the
 * crossing, i.e. sign(sin) over ((k − 1)π, kπ). Plants alternate +1, −1, +1, …
 */
export function footForPlant(k: number): -1 | 1 {
  return k % 2 === 1 ? 1 : -1;
}

/** Ease the 0…1 lean amount toward walking (1) or standing (0) over dt seconds. */
export function stepLean(lean: number, walking: boolean, dt: number): number {
  return walking ? Math.min(1, lean + dt / LEAN_IN_S) : Math.max(0, lean - dt / LEAN_OUT_S);
}
