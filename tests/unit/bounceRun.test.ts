import { describe, expect, it } from 'vitest';
import { BOUNCE_CROUCH, BOUNCE_PROFILES, heightAt } from '../../src/core/lantern/bounce';
import { BounceRun, FINISHED, LANDED, liteHeightAt, neighbours, TOOK_OFF } from '../../src/core/lantern/bounceRun';
import {
  CLOUD_LANDING_TONE,
  CLOUD_PRINT_RATE,
  CLOUD_PRINT_TIERS,
  CLOUD_PRINT_SWELL,
  CLOUD_LANDING_SCALE,
} from '../../src/core/lantern/cloudPrints';
import { PLUSH_SKINS } from '../../src/core/lantern/plushSprites';
import { stepPxFor, WALK_SPEED } from '../../src/core/lantern/stride';

const at = { x: 330, y: 640 };
const DT = 1 / 60;

/** Step a run to its end at 60 fps, collecting every flag and the highest lift. */
function play(run: BounceRun): { flags: number[]; peak: number; frames: number } {
  const flags: number[] = [];
  let peak = 0;
  let frames = 0;
  while (run.busy && frames < 10_000) {
    flags.push(run.advance(DT));
    peak = Math.max(peak, run.lift);
    frames++;
  }
  return { flags, peak, frames };
}

const count = (flags: number[], bit: number) => flags.filter((f) => f & bit).length;

describe('tuft bounce timeline (PANT-2656)', () => {
  it('plays three rising bounces in place: crouch, take off, land, three times', () => {
    const run = new BounceRun();
    const arcs = BOUNCE_PROFILES.playful.bounces;
    run.start(arcs, at, at, false);
    expect(run.stage).toBe('crouch');
    const { flags, peak, frames } = play(run);
    expect(count(flags, TOOK_OFF)).toBe(3);
    expect(count(flags, LANDED)).toBe(3);
    expect(count(flags, FINISHED)).toBe(1);
    expect(run.landings).toBe(3);
    expect(Math.abs(peak - 150)).toBeLessThanOrEqual(1);
    const total = arcs.reduce((s, a) => s + a.T + BOUNCE_CROUCH.seconds, 0);
    expect(Math.abs(frames * DT - total)).toBeLessThanOrEqual(DT * 2);
    expect(run.ground).toEqual(at);
    expect(run.lift).toBe(0);
  });

  it('calm is a single slow float', () => {
    const run = new BounceRun();
    run.start(BOUNCE_PROFILES.calm.bounces, at, at, false);
    const { flags, peak } = play(run);
    expect(count(flags, LANDED)).toBe(1);
    expect(peak).toBeLessThanOrEqual(45);
  });

  it('follows the ballistic arc on Rich and the sine tween on Lite, with the same apex and air time', () => {
    const a = BOUNCE_PROFILES.playful.bounces[2];
    const rich = new BounceRun();
    rich.start([a], at, at, false);
    rich.advance(BOUNCE_CROUCH.seconds + a.T * 0.4);
    expect(rich.stage).toBe('air');
    expect(rich.lift).toBeCloseTo(heightAt(a, a.T * 0.4), 6);
    expect(rich.v).toBeGreaterThan(0);
    const lite = new BounceRun();
    lite.start([a], at, at, true);
    // No crouch on Lite: it is in the air straight away, and never stretches.
    expect(lite.advance(a.T / 2) & TOOK_OFF).toBeTruthy();
    expect(lite.lift).toBeCloseTo(a.h, 6);
    expect(lite.v).toBe(0);
    expect(liteHeightAt(a, 0)).toBeCloseTo(0, 6);
    expect(liteHeightAt(a, a.T)).toBeCloseTo(0, 6);
    expect(liteHeightAt(a, a.T / 2)).toBeCloseTo(a.h, 6);
  });

  it('a hop carries the ground point from tuft to tuft', () => {
    const to = { x: 590, y: 640 };
    const run = new BounceRun();
    const hop = BOUNCE_PROFILES.playful.hop;
    run.start([hop], at, to, false);
    run.advance(BOUNCE_CROUCH.seconds + hop.T / 2);
    expect(run.ground.x).toBeCloseTo((at.x + to.x) / 2, 6);
    expect(run.lift).toBeCloseTo(hop.h, 6);
    const { flags } = play(run);
    expect(count(flags, LANDED)).toBe(1);
    expect(run.ground.x).toBeCloseTo(to.x, 6);
  });

  it('a cut run finishes the arc it is on, then stops on the ground', () => {
    const run = new BounceRun();
    run.start(BOUNCE_PROFILES.playful.bounces, at, at, false);
    run.advance(BOUNCE_CROUCH.seconds + 0.3);
    run.cut = true;
    const { flags } = play(run);
    expect(count(flags, LANDED)).toBe(1);
    expect(run.busy).toBe(false);
    expect(run.lift).toBe(0);
  });

  it('a long frame crosses stage boundaries without losing time', () => {
    const run = new BounceRun();
    const arcs = BOUNCE_PROFILES.playful.bounces;
    run.start(arcs, at, at, false);
    const f = run.advance(BOUNCE_CROUCH.seconds + arcs[0].T + 0.01);
    expect(f & TOOK_OFF).toBeTruthy();
    expect(f & LANDED).toBeTruthy();
    expect(run.stage).toBe('crouch');
    expect(run.arc).toBe(1);
  });

  it('raises the arms on the top arc of a series only', () => {
    const run = new BounceRun();
    run.start(BOUNCE_PROFILES.playful.bounces, at, at, false);
    let seen = false;
    while (run.busy) {
      run.advance(DT);
      if (run.onTopArc) {
        seen = true;
        expect(run.arc).toBe(2);
      }
    }
    expect(seen).toBe(true);
    run.start(BOUNCE_PROFILES.calm.bounces, at, at, false);
    while (run.busy) {
      run.advance(DT);
      expect(run.onTopArc).toBe(false);
    }
  });

  it('does not allocate while stepping (the ground point is reused)', () => {
    const run = new BounceRun();
    run.start(BOUNCE_PROFILES.playful.bounces, at, at, false);
    const ground = run.ground;
    play(run);
    expect(run.ground).toBe(ground);
  });

  it('only neighbouring tufts hop', () => {
    const order = ['tuft-left', 'tuft-middle', 'tuft-right'];
    expect(neighbours(order, 'tuft-left', 'tuft-middle')).toBe(true);
    expect(neighbours(order, 'tuft-right', 'tuft-middle')).toBe(true);
    expect(neighbours(order, 'tuft-left', 'tuft-right')).toBe(false);
    expect(neighbours(order, 'tuft-left', 'tuft-left')).toBe(false);
    expect(neighbours(order, 'tuft-left', 'nope')).toBe(false);
  });
});

describe('cotton-puff prints (PANT-2656)', () => {
  it('a slot is never reused while its puff is still fading', () => {
    const fastest = Math.max(...PLUSH_SKINS.map((s) => WALK_SPEED / stepPxFor(s.walkRate)));
    expect(CLOUD_PRINT_RATE).toBeCloseTo(fastest, 6);
    for (const tier of Object.values(CLOUD_PRINT_TIERS)) {
      expect((tier.pool / CLOUD_PRINT_RATE) * 1000).toBeGreaterThanOrEqual(tier.fadeMs);
    }
    expect(CLOUD_PRINT_TIERS.rich).toEqual({ pool: 20, fadeMs: 1600 });
    expect(CLOUD_PRINT_TIERS.lite).toEqual({ pool: 10, fadeMs: 900 });
    expect(CLOUD_PRINT_SWELL).toBe(1.3);
    expect(CLOUD_LANDING_SCALE).toBe(1.8);
  });

  it('the landing fwump is a soft low sine', () => {
    expect(CLOUD_LANDING_TONE).toEqual([{ freq: 160, to: 120, ms: 120, wave: 'sine', vol: 0.1 }]);
  });
});
