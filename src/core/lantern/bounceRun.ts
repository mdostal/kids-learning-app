/**
 * One tuft tap's bounce sequence as a timeline (PANT-2656, plan
 * docs/plan/cloud-meadow-sky-archipelago.md §3.2, §3.5 and §4).
 *
 * Pure (no Phaser), so Vitest can step it. A run is a list of arcs: three
 * rising bounces in place (one in calm), or one hop from tuft to tuft. Each
 * arc is a crouch (Rich only) and then the air time. `advance(dt)` moves the
 * clock and returns what happened during that step as bit flags, so the scene
 * can squash the tuft, puff a print and play the landing sound. It never
 * allocates after `start`, so it is safe to step every frame.
 */

import { BOUNCE_CROUCH, bounceV, heightAt, type BounceArc, type Pt } from './bounce';

export type BounceStage = 'idle' | 'crouch' | 'air';

/** `advance` flags: the guide left the tuft, touched down, or the whole run is over. */
export const TOOK_OFF = 1;
export const LANDED = 2;
export const FINISHED = 4;

/**
 * Lite's lift: one tween up with `Sine.easeOut` for T/2 and back down with
 * `Sine.easeIn` (plan §4) is exactly `h·sin(πt/T)`, with the same apex and air
 * time as the Rich arc. Lite has no stretch, so it needs no speed.
 */
export function liteHeightAt(a: BounceArc, t: number): number {
  const s = Math.min(Math.max(t, 0), a.T);
  return a.h * Math.sin((Math.PI * s) / a.T);
}

export class BounceRun {
  stage: BounceStage = 'idle';
  /** The arc being played (index into `arcs`). */
  arc = 0;
  arcs: readonly BounceArc[] = [];
  /** Time spent in the current stage (s). */
  t = 0;
  /** Height of the feet above the ground point (design px, up is positive). */
  lift = 0;
  /** Upward speed as a share of the launch speed (−1..1); 0 on Lite and on the ground. */
  v = 0;
  /** The point on the deck under the guide (where the shadow sits). */
  readonly ground: Pt = { x: 0, y: 0 };
  /** Touchdowns so far in this run. */
  landings = 0;
  /** Set to end the run at the next touchdown (a walk was asked for mid-air: plan §3.5). */
  cut = false;
  private lite = false;
  private crouchSeconds: number = BOUNCE_CROUCH.seconds;
  private readonly from: Pt = { x: 0, y: 0 };
  private readonly to: Pt = { x: 0, y: 0 };

  /** True from the crouch of the first arc until the last touchdown. */
  get busy(): boolean {
    return this.stage !== 'idle';
  }

  /**
   * Begin a run from `from` to `to` (the same point for bouncing in place). Each arc moves the
   * ground point a share of the way, so a one-arc run is a hop (`hopAt`). Lite skips the crouch:
   * its guide only squashes on landing.
   */
  start(arcs: readonly BounceArc[], from: Pt, to: Pt, lite: boolean): void {
    this.arcs = arcs;
    this.arc = 0;
    this.t = 0;
    this.lift = 0;
    this.v = 0;
    this.landings = 0;
    this.cut = false;
    this.lite = lite;
    this.crouchSeconds = lite ? 0 : BOUNCE_CROUCH.seconds;
    this.from.x = from.x;
    this.from.y = from.y;
    this.to.x = to.x;
    this.to.y = to.y;
    this.ground.x = from.x;
    this.ground.y = from.y;
    this.stage = arcs.length === 0 ? 'idle' : 'crouch';
  }

  /** Stop at once, on the ground where the guide is now. */
  stop(): void {
    this.stage = 'idle';
    this.lift = 0;
    this.v = 0;
  }

  /** Move the clock on by `dt` seconds; returns TOOK_OFF / LANDED / FINISHED flags. */
  advance(dt: number): number {
    let events = 0;
    let left = Math.max(0, dt);
    // A long frame can carry the clock across a stage boundary; spend what is left in the next stage.
    for (let guard = 0; guard < 8 && this.stage !== 'idle'; guard++) {
      if (this.stage === 'crouch') {
        const need = this.crouchSeconds - this.t;
        if (left < need) {
          this.t += left;
          left = 0;
          break;
        }
        left -= need;
        this.stage = 'air';
        this.t = 0;
        events |= TOOK_OFF;
        continue;
      }
      const a = this.arcs[this.arc];
      const need = a.T - this.t;
      if (left < need) {
        this.t += left;
        left = 0;
        this.sample(a);
        break;
      }
      left -= need;
      this.t = a.T;
      this.sample(a);
      this.lift = 0;
      this.v = 0;
      this.landings++;
      events |= LANDED;
      this.arc++;
      this.t = 0;
      if (this.cut || this.arc >= this.arcs.length) {
        this.stage = 'idle';
        events |= FINISHED;
        break;
      }
      this.stage = 'crouch';
      if (left === 0) break;
    }
    return events;
  }

  /** The highest arc of this run is under way (the guide's arms go up on it: plan §3.2). */
  get onTopArc(): boolean {
    return this.stage === 'air' && this.arcs.length > 1 && this.arc === this.arcs.length - 1;
  }

  private sample(a: BounceArc): void {
    const n = this.arcs.length;
    const u0 = this.arc / n;
    const u = u0 + Math.min(this.t / a.T, 1) / n;
    this.ground.x = this.from.x + (this.to.x - this.from.x) * u;
    this.ground.y = this.from.y + (this.to.y - this.from.y) * u;
    if (this.lite) {
      this.lift = liteHeightAt(a, this.t);
      this.v = 0;
    } else {
      this.lift = heightAt(a, this.t);
      this.v = bounceV(a, this.t);
    }
  }
}

/** Neighbouring tufts (next to each other, left to right): a tap on one hops across (plan §3.5). */
export function neighbours(order: readonly string[], a: string, b: string): boolean {
  const i = order.indexOf(a);
  const j = order.indexOf(b);
  return i >= 0 && j >= 0 && Math.abs(i - j) === 1;
}
