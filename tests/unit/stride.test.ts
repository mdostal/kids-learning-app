import { describe, expect, it } from 'vitest';
import { PLUSH_FRAME, PLUSH_SKINS, selectPlushPose, type PlushSkinSpec } from '../../src/core/lantern/plushSprites';
import {
  footForPlant,
  LEAN_IN_S,
  LEAN_OUT_S,
  plantIndex,
  stepLean,
  stepPxFor,
  stridePhaseAt,
  strideLift,
  WALK_SPEED,
} from '../../src/core/lantern/stride';

const walkPose = (spec: PlushSkinSpec, phase: number) =>
  selectPlushPose({
    spec, time: 0, mode: 'walking', action: null, actionTime: 0,
    speaking: false, blinking: false, walkingNorth: false, vx: WALK_SPEED, facing: 1,
    stridePhase: phase, lean: 1,
  });

/** Walk `total` px in per-frame chunks of `chunk` px, collecting plants the way PuppetView fires onStep. */
function walk(total: number, chunk: number, stepPx: number): { at: number; foot: -1 | 1 }[] {
  const plants: { at: number; foot: -1 | 1 }[] = [];
  let dist = 0;
  while (dist < total) {
    const moved = Math.min(chunk, total - dist);
    const before = plantIndex(dist, stepPx);
    dist += moved;
    for (let k = before + 1; k <= plantIndex(dist, stepPx); k++) plants.push({ at: k * stepPx, foot: footForPlant(k) });
  }
  return plants;
}

describe('distance-driven stride cadence (PANT-2632 plan §2)', () => {
  it('keeps each skin at 2 × walkRate plants per second at walking speed', () => {
    expect(stepPxFor(2.8)).toBeCloseTo(43.75, 2); // Lantern
    expect(stepPxFor(3.15)).toBeCloseTo(38.89, 2); // Pip
    for (const spec of PLUSH_SKINS) {
      const stepPx = stepPxFor(spec.walkRate);
      expect(stepPx).toBeGreaterThanOrEqual(38.8);
      expect(stepPx).toBeLessThanOrEqual(43.8);
      expect(WALK_SPEED / stepPx).toBeCloseTo(2 * spec.walkRate, 6);
    }
  });

  it('fires exactly floor(N / stepPx) steps over N px, whatever the frame size', () => {
    for (const spec of PLUSH_SKINS) {
      const stepPx = stepPxFor(spec.walkRate);
      for (const total of [10, 200, 735, 1234.5]) {
        for (const chunk of [WALK_SPEED / 60, WALK_SPEED / 30, 17.3]) {
          expect(walk(total, chunk, stepPx)).toHaveLength(Math.floor(total / stepPx));
        }
      }
    }
  });

  it('plants every step where the lifted foot is down (lift < 0.02)', () => {
    for (const spec of PLUSH_SKINS) {
      const stepPx = stepPxFor(spec.walkRate);
      for (const p of walk(600, WALK_SPEED / 60, stepPx)) {
        expect(strideLift(stridePhaseAt(p.at, stepPx))).toBeLessThan(0.02);
      }
    }
  });

  it('alternates feet', () => {
    const plants = walk(500, 4, stepPxFor(3));
    expect(plants.length).toBeGreaterThan(5);
    for (let i = 1; i < plants.length; i++) expect(plants[i]!.foot).toBe(-plants[i - 1]!.foot);
    expect(plants[0]!.foot).toBe(1);
  });

  it('swaps walkA ↔ walkB exactly at each plant (phase = kπ ± ε)', () => {
    const spec = PLUSH_SKINS[0]!;
    const eps = 1e-3;
    for (let k = 1; k <= 6; k++) {
      const before = walkPose(spec, k * Math.PI - eps).frame;
      const after = walkPose(spec, k * Math.PI + eps).frame;
      expect(new Set([before, after])).toEqual(new Set([PLUSH_FRAME.walkA, PLUSH_FRAME.walkB]));
      // The foot that just planted was the one swinging before the crossing.
      expect(before).toBe(footForPlant(k) === 1 ? PLUSH_FRAME.walkA : PLUSH_FRAME.walkB);
    }
  });

  it('squashes hardest on the plant and stretches mid-stride', () => {
    const spec = PLUSH_SKINS[0]!;
    const plant = walkPose(spec, Math.PI);
    const mid = walkPose(spec, Math.PI * 1.5);
    expect(plant.scaleX).toBeGreaterThan(mid.scaleX);
    expect(plant.scaleY).toBeLessThan(mid.scaleY);
    expect(plant.offsetY).toBeCloseTo(0, 6);
  });

  it('ramps the forward lean in over 120 ms and out over 160 ms', () => {
    expect(stepLean(0, true, LEAN_IN_S / 2)).toBeCloseTo(0.5, 6);
    expect(stepLean(0, true, LEAN_IN_S)).toBe(1);
    expect(stepLean(1, false, LEAN_OUT_S / 2)).toBeCloseTo(0.5, 6);
    expect(stepLean(1, false, LEAN_OUT_S)).toBe(0);
    const spec = PLUSH_SKINS[0]!;
    const half = selectPlushPose({
      spec, time: 0, mode: 'walking', action: null, actionTime: 0,
      speaking: false, blinking: false, walkingNorth: false, vx: 0, facing: 1, stridePhase: 0.5, lean: 0.5,
    });
    expect(half.rotRad).toBeCloseTo(walkPose(spec, 0.5).rotRad / 2, 6);
  });
});
