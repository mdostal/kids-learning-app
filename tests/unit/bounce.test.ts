import { describe, expect, it } from 'vitest';
import {
  BOUNCE_PROFILES,
  bounceProfile,
  bounceV,
  cappedArc,
  heightAt,
  hopAt,
  HUD_BOTTOM,
  HUD_CLEARANCE,
  maxApex,
  shadowAt,
  stretchAt,
  type BounceArc,
} from '../../src/core/lantern/bounce';
import { CLOUD_MEADOW_SKY, GUIDE_HEIGHT, guideScaleAt } from '../../src/core/lantern/places';
import { PLUSH_FRAME, plushSpecFor, selectPlushPose } from '../../src/core/lantern/plushSprites';

const ALL_ARCS: BounceArc[] = [
  ...BOUNCE_PROFILES.playful.bounces,
  BOUNCE_PROFILES.playful.hop,
  ...BOUNCE_PROFILES.calm.bounces,
  BOUNCE_PROFILES.calm.hop,
];

function peak(a: BounceArc): number {
  let max = 0;
  for (let i = 0; i <= 1000; i++) max = Math.max(max, heightAt(a, (a.T * i) / 1000));
  return max;
}

describe('cloud-tuft bounce arc (PANT-2656)', () => {
  it('starts and ends on the ground and peaks at h halfway', () => {
    for (const a of ALL_ARCS) {
      expect(heightAt(a, 0)).toBeCloseTo(0, 6);
      expect(heightAt(a, a.T)).toBeCloseTo(0, 6);
      expect(Math.abs(heightAt(a, a.T / 2) - a.h)).toBeLessThanOrEqual(0.5);
      expect(Math.abs(peak(a) - a.h)).toBeLessThanOrEqual(0.5);
    }
  });

  it('clamps outside the arc', () => {
    const a = BOUNCE_PROFILES.playful.bounces[0];
    expect(heightAt(a, -1)).toBe(0);
    expect(heightAt(a, a.T + 1)).toBeCloseTo(0, 6);
  });

  it('speed runs from +1 at take-off through 0 at the apex to -1 at landing', () => {
    for (const a of ALL_ARCS) {
      expect(bounceV(a, 0)).toBeCloseTo(1, 6);
      expect(bounceV(a, a.T / 2)).toBeCloseTo(0, 6);
      expect(bounceV(a, a.T)).toBeCloseTo(-1, 6);
    }
  });

  it('playful bounces rise, three per tap', () => {
    const b = BOUNCE_PROFILES.playful.bounces;
    expect(b).toHaveLength(3);
    expect(b.map((x) => x.h)).toEqual([70, 110, 150]);
    for (let i = 1; i < b.length; i++) {
      expect(b[i].h).toBeGreaterThan(b[i - 1].h);
      expect(b[i].T).toBeGreaterThan(b[i - 1].T);
    }
  });

  it('calm is one slow, low float: lower and slower than any playful bounce', () => {
    const calm = BOUNCE_PROFILES.calm;
    expect(calm.bounces).toHaveLength(1);
    const [c] = calm.bounces;
    expect(c.h).toBeLessThanOrEqual(45);
    expect(c.T).toBeGreaterThanOrEqual(1.2);
    for (const p of BOUNCE_PROFILES.playful.bounces) {
      expect(c.h).toBeLessThan(p.h);
      expect(c.T).toBeGreaterThan(p.T);
    }
    expect(calm.hop.h).toBeLessThan(BOUNCE_PROFILES.playful.hop.h);
    expect(calm.hop.T).toBeGreaterThan(BOUNCE_PROFILES.playful.hop.T);
    expect(calm.tuftSquash.scaleY).toBeGreaterThan(BOUNCE_PROFILES.playful.tuftSquash.scaleY);
    expect(calm.stretch).toBeLessThan(BOUNCE_PROFILES.playful.stretch);
  });

  it('the calm setting or reduced motion picks the calm profile', () => {
    expect(bounceProfile(false, false)).toBe('playful');
    expect(bounceProfile(true, false)).toBe('calm');
    expect(bounceProfile(false, true)).toBe('calm');
    expect(bounceProfile(true, true)).toBe('calm');
  });

  it('stretches tall and thin with speed, round at the apex', () => {
    const k = BOUNCE_PROFILES.playful.stretch;
    expect(stretchAt(k, 0)).toEqual({ scaleX: 1, scaleY: 1 });
    expect(stretchAt(k, 1).scaleY).toBeCloseTo(1.12, 6);
    expect(stretchAt(k, -1).scaleY).toBeCloseTo(1.12, 6);
    expect(stretchAt(k, 1).scaleX).toBeLessThan(1);
    expect(stretchAt(BOUNCE_PROFILES.calm.stretch, 1).scaleY).toBeCloseTo(1.05, 6);
    expect(stretchAt(k, 5).scaleY).toBeCloseTo(1.12, 6);
  });

  it('the shadow shrinks and fades at the apex', () => {
    const a = BOUNCE_PROFILES.playful.bounces[2];
    const ground = shadowAt(a, 0);
    const apex = shadowAt(a, a.T / 2);
    expect(ground.scale).toBeCloseTo(1, 6);
    expect(ground.alpha).toBeCloseTo(0.3, 6);
    expect(apex.scale).toBeCloseTo(0.55, 2);
    expect(apex.alpha).toBeCloseTo(0.12, 2);
  });

  it('a hop moves the ground point linearly and rides the arc on top', () => {
    const a = BOUNCE_PROFILES.playful.hop;
    const from = { x: 300, y: 700 };
    const to = { x: 600, y: 680 };
    expect(hopAt(from, to, a, 0).feet).toEqual(from);
    const mid = hopAt(from, to, a, a.T / 2);
    expect(mid.ground).toEqual({ x: 450, y: 690 });
    expect(mid.feet.y).toBeCloseTo(690 - a.h, 6);
    const end = hopAt(from, to, a, a.T);
    expect(end.feet.x).toBeCloseTo(to.x, 6);
    expect(end.feet.y).toBeCloseTo(to.y, 6);
  });

  it('caps the apex so the guide stays under the top bar', () => {
    const guide = 240;
    const groundY = 600;
    const cap = maxApex(groundY, guide);
    expect(groundY - guide - cap).toBe(HUD_BOTTOM + HUD_CLEARANCE);
    const tall = { h: 500, T: 1.1 };
    const capped = cappedArc(tall, groundY, guide);
    expect(capped).toEqual({ h: cap, T: 1.1 });
    expect(groundY - guide - peak(capped)).toBeGreaterThanOrEqual(HUD_BOTTOM + HUD_CLEARANCE - 0.5);
    const low = BOUNCE_PROFILES.calm.bounces[0];
    expect(cappedArc(low, groundY, guide)).toBe(low);
    expect(maxApex(100, guide)).toBe(0);
  });

  it('every arc from each of the three real tufts keeps the guide under the top bar at its largest size', () => {
    const tufts = Object.values(CLOUD_MEADOW_SKY.tufts ?? {});
    expect(tufts).toHaveLength(3);
    // The biggest the guide is ever drawn in this place, and the size it really is on each tuft.
    const largest = GUIDE_HEIGHT * Math.max(...CLOUD_MEADOW_SKY.guideScale);
    for (const tuft of tufts) {
      const groundY = tuft.standAt.y;
      const onTuft = GUIDE_HEIGHT * guideScaleAt(CLOUD_MEADOW_SKY, groundY);
      expect(onTuft).toBeLessThanOrEqual(largest);
      for (const a of ALL_ARCS) {
        const arc = cappedArc(a, groundY, largest);
        // The authored arcs already fit: the cap is a guard, not a change to how they look.
        expect(arc).toBe(a);
        expect(groundY - largest - peak(arc)).toBeGreaterThanOrEqual(HUD_BOTTOM + HUD_CLEARANCE - 0.5);
      }
    }
  });
});

describe('bouncing plush pose (PANT-2656)', () => {
  const spec = plushSpecFor('lantern')!;
  const base = {
    spec, time: 1, actionTime: 0, speaking: false, blinking: false, walkingNorth: false, vx: 0, facing: 1 as const,
  };

  it('stretches with bounceV and is round at the apex', () => {
    const fast = selectPlushPose({ ...base, mode: 'bouncing', action: null, bounceV: 1 });
    const apex = selectPlushPose({ ...base, mode: 'bouncing', action: null, bounceV: 0 });
    const falling = selectPlushPose({ ...base, mode: 'bouncing', action: null, bounceV: -1 });
    expect(fast.scaleY).toBeCloseTo(1.12, 6);
    expect(falling.scaleY).toBeCloseTo(1.12, 6);
    expect(fast.scaleX).toBeLessThan(1);
    expect(apex.scaleY).toBe(1);
    expect(fast.offsetY).toBe(0);
    const calm = selectPlushPose({ ...base, mode: 'bouncing', action: null, bounceV: 1, bounceStretch: BOUNCE_PROFILES.calm.stretch });
    expect(calm.scaleY).toBeCloseTo(1.05, 6);
  });

  it('raises the arms only on a cheer at the top', () => {
    expect(selectPlushPose({ ...base, mode: 'bouncing', action: 'cheer', bounceV: 0 }).frame).toBe(PLUSH_FRAME.cheer);
    expect(selectPlushPose({ ...base, mode: 'bouncing', action: null, bounceV: 0 }).frame).toBe(PLUSH_FRAME.idle);
  });

  it('crouches before take-off', () => {
    const crouch = selectPlushPose({ ...base, mode: 'ground', action: 'crouch' });
    expect(crouch.offsetY).toBe(4);
    expect(crouch.scaleY).toBeCloseTo(0.92, 6);
  });
});
