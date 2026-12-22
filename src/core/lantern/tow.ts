/**
 * The tandem sled's tow: the sled follows the guide's own path on a knit rope
 * (PANT-2641, plan `docs/plan/hearts-stars-shop-tandem-sled.md` §4).
 *
 * A free physics rope would let the sled cut through trees and fences, so the
 * sled never leaves the path the guide walked. While towing, the guide's
 * ground point is dropped as a breadcrumb every `CRUMB_EVERY` px into a ring
 * buffer allocated once. The sled sits on that path `ropeLen` behind the guide
 * (measured along the path) and only ever moves forward along it: walk back
 * towards the sled and the rope goes slack while the sled waits.
 *
 * Pure maths (no Phaser), no allocation per step, so unit tests can drive it
 * with a recorded path. Units are whatever the caller uses (the scene passes
 * screen px).
 */

/** The rope length in painting px; the scene multiplies it by `HOME_MAP.scale`. */
export const ROPE_LEN = 70;
/** A breadcrumb is dropped every this far walked (px). */
export const CRUMB_EVERY = 6;
/** The most breadcrumbs kept: 256 × 6 px is far more path than one rope needs. */
export const CRUMB_MAX = 256;
/** The sled's heading is the path's direction over this much path ahead of it (px). */
export const HEADING_SPAN = 40;
/** The most the sled tilts with the slope of the path (degrees, 2.5D: no top-down turn). */
export const MAX_TILT = 6;
/** The rope never sags more than this (px) before the sag factor. */
export const MAX_SAG = 40;
export const SAG_FACTOR = 0.6;

export class Tow {
  private readonly xs = new Float64Array(CRUMB_MAX);
  private readonly ys = new Float64Array(CRUMB_MAX);
  /** Path length walked up to each breadcrumb. */
  private readonly ss = new Float64Array(CRUMB_MAX);
  /** Index of the oldest breadcrumb, and how many there are. */
  private head = 0;
  private count = 0;
  private heroX = 0;
  private heroY = 0;
  /** Path length walked so far (to the guide's current point). */
  s = 0;
  /** Path length at the sled: never goes down. */
  sledS = 0;
  /** Where the sled sits on the path now. */
  sledX = 0;
  sledY = 0;
  /** Which way the sled faces (1 right, -1 left) and how much it tilts (degrees). */
  facing: 1 | -1 = 1;
  tilt = 0;

  constructor(readonly ropeLen: number) {}

  /**
   * Starts a fresh path with the guide at (`heroX`, `heroY`) and the sled
   * parked at (`sledX`, `sledY`): the sled is the first breadcrumb, the guide
   * the second, so the sled waits until the rope is taut.
   */
  reset(heroX: number, heroY: number, sledX: number, sledY: number): void {
    this.head = 0;
    this.count = 0;
    this.s = 0;
    this.sledS = 0;
    this.push(sledX, sledY, 0);
    const d = Math.hypot(heroX - sledX, heroY - sledY);
    this.s = d;
    if (d > 0) this.push(heroX, heroY, d);
    this.heroX = heroX;
    this.heroY = heroY;
    this.sledS = Math.max(0, this.s - this.ropeLen);
    this.place();
  }

  /** The guide is now at (`x`, `y`): grow the path and pull the sled along it. */
  step(x: number, y: number): void {
    const moved = Math.hypot(x - this.heroX, y - this.heroY);
    if (moved > 0) {
      this.s += moved;
      this.heroX = x;
      this.heroY = y;
      const last = (this.head + this.count - 1) % CRUMB_MAX;
      if (this.count === 0 || this.s - this.ss[last] >= CRUMB_EVERY) this.push(x, y, this.s);
    }
    // Taut: the sled is pulled up to a rope's length behind. Slack: it waits (never backwards).
    this.sledS = Math.max(this.sledS, this.s - this.ropeLen, this.ss[this.head]);
    this.place();
  }

  /** The rope is pulled tight (the sled is a full rope's length behind along the path). */
  get taut(): boolean {
    return this.s - this.sledS >= this.ropeLen - 0.5;
  }

  /** How far the rope's middle droops (px): none when the guide is a rope's length away, more as it closes in. */
  sag(): number {
    const straight = Math.hypot(this.heroX - this.sledX, this.heroY - this.sledY);
    return Math.min(MAX_SAG, Math.max(0, this.ropeLen - straight)) * SAG_FACTOR;
  }

  private push(x: number, y: number, s: number): void {
    let i: number;
    if (this.count < CRUMB_MAX) i = (this.head + this.count++) % CRUMB_MAX;
    else {
      i = this.head;
      this.head = (this.head + 1) % CRUMB_MAX;
    }
    this.xs[i] = x;
    this.ys[i] = y;
    this.ss[i] = s;
  }

  /** Writes the path point at path length `s` into `out` (x then y), between breadcrumbs or up to the guide. */
  private pointAt(s: number, out: { x: number; y: number }): void {
    let prevX = this.xs[this.head];
    let prevY = this.ys[this.head];
    let prevS = this.ss[this.head];
    if (s <= prevS) {
      out.x = prevX;
      out.y = prevY;
      return;
    }
    for (let k = 1; k <= this.count; k++) {
      // The guide's own point is the path's last point (past the newest breadcrumb).
      const tip = k === this.count;
      const i = (this.head + k) % CRUMB_MAX;
      const x = tip ? this.heroX : this.xs[i];
      const y = tip ? this.heroY : this.ys[i];
      const ps = tip ? this.s : this.ss[i];
      if (s <= ps) {
        const t = ps > prevS ? (s - prevS) / (ps - prevS) : 1;
        out.x = prevX + (x - prevX) * t;
        out.y = prevY + (y - prevY) * t;
        return;
      }
      prevX = x;
      prevY = y;
      prevS = ps;
    }
    out.x = this.heroX;
    out.y = this.heroY;
  }

  private readonly tmp = { x: 0, y: 0 };

  private place(): void {
    this.pointAt(this.sledS, this.tmp);
    this.sledX = this.tmp.x;
    this.sledY = this.tmp.y;
    this.pointAt(Math.min(this.s, this.sledS + HEADING_SPAN), this.tmp);
    const dx = this.tmp.x - this.sledX;
    const dy = this.tmp.y - this.sledY;
    if (Math.abs(dx) > 0.5) this.facing = dx > 0 ? 1 : -1;
    const len = Math.hypot(dx, dy);
    // Tilt with the slope: the nose dips going down the screen and lifts going up it.
    this.tilt = len > 0.5 ? Math.max(-MAX_TILT, Math.min(MAX_TILT, (dy / len) * MAX_TILT * this.facing)) : 0;
  }
}

/** Eases a shown value toward its target with time constant `tauMs` (frame-rate independent). */
export function ease(shown: number, target: number, dtMs: number, tauMs: number): number {
  return shown + (target - shown) * (1 - Math.exp(-dtMs / tauMs));
}
