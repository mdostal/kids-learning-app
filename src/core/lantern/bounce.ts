/**
 * Cloud-tuft bouncing in Cloud Meadow's sky archipelago (PANT-2656, plan
 * docs/plan/cloud-meadow-sky-archipelago.md §3).
 *
 * Pure maths (no Phaser), in design pixels and seconds, so Vitest can check
 * it. A bounce is a ballistic arc with low, floaty gravity, defined by its
 * apex height `h` and its air time `T`: gravity `g = 8h/T²`, launch speed
 * `v0 = 4h/T`, so the guide is at `h` exactly at `T/2` and back down at `T`.
 * Heights here are positive upward; a scene subtracts them from the ground y.
 */

import { HUD_BOXES } from './places';

export interface BounceArc {
  /** Apex height above the ground point (design px). */
  h: number;
  /** Air time from take-off to landing (seconds). */
  T: number;
}

export type BounceProfileName = 'playful' | 'calm';

export interface BounceProfile {
  /** The arcs one tuft tap plays, in order (playful bounces rise). */
  bounces: readonly BounceArc[];
  /** A hop across to a neighbouring tuft. */
  hop: BounceArc;
  /** How far the tuft squashes on take-off and landing. */
  tuftSquash: { scaleX: number; scaleY: number };
  /** Stretch factor `k`: the guide reaches scaleY `1 + k` at full speed. */
  stretch: number;
}

export const BOUNCE_PROFILES: Readonly<Record<BounceProfileName, BounceProfile>> = {
  playful: {
    bounces: [
      { h: 70, T: 0.8 },
      { h: 110, T: 0.95 },
      { h: 150, T: 1.1 },
    ],
    hop: { h: 90, T: 1.0 },
    tuftSquash: { scaleX: 1.2, scaleY: 0.7 },
    stretch: 0.12,
  },
  // Slower and lower, never faster: the gentle bounce reads as floating.
  calm: {
    bounces: [{ h: 45, T: 1.2 }],
    hop: { h: 40, T: 1.3 },
    tuftSquash: { scaleX: 1.08, scaleY: 0.85 },
    stretch: 0.05,
  },
};

/** Anticipation before each take-off: tuft and guide squash together. */
export const BOUNCE_CROUCH = { seconds: 0.09, offsetY: 4, scaleY: 0.92 } as const;

/** The child's calm setting, or reduced motion on the device, picks the gentle float. */
export function bounceProfile(calm: boolean, reducedMotion: boolean): BounceProfileName {
  return calm || reducedMotion ? 'calm' : 'playful';
}

export function gravity(a: BounceArc): number {
  return (8 * a.h) / (a.T * a.T);
}

export function launchSpeed(a: BounceArc): number {
  return (4 * a.h) / a.T;
}

/** Height above the ground at time `t` (clamped to the arc). */
export function heightAt(a: BounceArc, t: number): number {
  const s = Math.min(Math.max(t, 0), a.T);
  return launchSpeed(a) * s - 0.5 * gravity(a) * s * s;
}

/** Upward speed at `t` as a share of the launch speed: 1 at take-off, 0 at the apex, −1 at landing. */
export function bounceV(a: BounceArc, t: number): number {
  const s = Math.min(Math.max(t, 0), a.T);
  return 1 - (gravity(a) * s) / launchSpeed(a);
}

/** The guide's stretch along the arc: tall and thin when fast (up or down), round at the apex. */
export function stretchAt(k: number, v: number): { scaleX: number; scaleY: number } {
  const s = Math.min(Math.abs(v), 1);
  return { scaleX: 1 - 0.6 * k * s, scaleY: 1 + k * s };
}

/** The soft shadow left on the deck: full at the ground, 0.55 scale and 0.12 alpha at the apex. */
export function shadowAt(a: BounceArc, t: number): { scale: number; alpha: number } {
  const u = a.h > 0 ? heightAt(a, t) / a.h : 0;
  return { scale: 1 - 0.45 * u, alpha: 0.3 - 0.18 * u };
}

export interface Pt {
  x: number;
  y: number;
}

/**
 * A hop from tuft A to tuft B: x and the ground y move linearly over `T`,
 * the arc rides on top. Returns the guide's feet (screen y, up is smaller)
 * and the ground point under it (where the shadow sits).
 */
export function hopAt(from: Pt, to: Pt, a: BounceArc, t: number): { feet: Pt; ground: Pt } {
  const u = Math.min(Math.max(t / a.T, 0), 1);
  const ground = { x: from.x + (to.x - from.x) * u, y: from.y + (to.y - from.y) * u };
  return { feet: { x: ground.x, y: ground.y - heightAt(a, t) }, ground };
}

/** The bottom of the top bar's buttons; the guide's head stays this far below it. */
export const HUD_BOTTOM = Math.max(...HUD_BOXES.map((b) => b.bottom));
export const HUD_CLEARANCE = 16;

/** The highest apex from a ground point that keeps the guide's head under the top bar. */
export function maxApex(groundY: number, guideHeight: number): number {
  return Math.max(0, groundY - guideHeight - HUD_BOTTOM - HUD_CLEARANCE);
}

/** An arc lowered (same air time) so its apex keeps the guide under the top bar. */
export function cappedArc(a: BounceArc, groundY: number, guideHeight: number): BounceArc {
  const cap = maxApex(groundY, guideHeight);
  return a.h <= cap ? a : { h: cap, T: a.T };
}
