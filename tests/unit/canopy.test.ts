import { describe, expect, it } from 'vitest';
import {
  bodyBox,
  CANOPY_ALPHA,
  CANOPY_FADE_IN_TAU,
  CANOPY_HYSTERESIS_PX,
  hidesBehind,
  stepCanopyAlpha,
  type Box,
  type CanopyTree,
} from '../../src/core/lantern/canopy';
import { TREE_ZONES } from '../../src/core/lantern/devMapEditor';

const fir: CanopyTree = { kind: 'fir', footX: 500, footY: 400, w: 120, h: 220 };
const spruce: CanopyTree = { kind: 'spruce', footX: 500, footY: 400, w: 140, h: 260 };
const SCALE = 0.5;

describe('canopy peek-a-boo zones (PANT-2632 plan §4)', () => {
  it('ships trunk and canopy zones for every tree kind', () => {
    expect(TREE_ZONES.spruce.canopy).toEqual({ halfW: 0.42, upMin: 0.12, upMax: 0.95 });
    expect(TREE_ZONES.fir.canopy).toEqual({ halfW: 0.4, upMin: 0.14, upMax: 0.94 });
    expect(TREE_ZONES.fir.trunk.upMax).toBe(0.2);
  });

  it('fades only when the plushie is behind the tree, never in front of it', () => {
    expect(hidesBehind(fir, 500, 360, SCALE, false)).toBe(true);
    expect(hidesBehind(fir, 500, 397, SCALE, false)).toBe(false); // within 4 px of the foot
    expect(hidesBehind(fir, 500, 430, SCALE, false)).toBe(false); // in front
  });

  it('uses the body box, so a plushie just above a short fir still fades (head in the boughs)', () => {
    // Feet above the canopy top, but the body reaches down into it.
    const feetY = fir.footY - fir.h * 0.94 - 5;
    expect(hidesBehind(fir, 500, feetY + 0.5 * 302 * SCALE, SCALE, false)).toBe(true);
    // Well beside the canopy: no fade.
    const body: Box = { left: 0, right: 0, top: 0, bottom: 0 };
    const halfBody = (bodyBox(0, 0, SCALE, body).right - body.left) / 2;
    expect(hidesBehind(spruce, 500 + 0.42 * spruce.w + halfBody + 1, 300, SCALE, false)).toBe(false);
  });

  it('holds the fade for 12 px past the edge so walking along it never flickers', () => {
    const body: Box = { left: 0, right: 0, top: 0, bottom: 0 };
    const halfBody = (bodyBox(0, 0, SCALE, body).right - body.left) / 2;
    const edge = spruce.footX + 0.42 * spruce.w + halfBody;
    expect(hidesBehind(spruce, edge + 6, 300, SCALE, false)).toBe(false);
    expect(hidesBehind(spruce, edge + 6, 300, SCALE, true)).toBe(true);
    expect(hidesBehind(spruce, edge + CANOPY_HYSTERESIS_PX + 1, 300, SCALE, true)).toBe(false);
  });

  it('eases to 0.35 and back with no overshoot', () => {
    let a = 1;
    const samples: number[] = [];
    for (let i = 0; i < 60; i++) samples.push((a = stepCanopyAlpha(a, true, 1 / 60)));
    expect(a).toBe(CANOPY_ALPHA);
    for (let i = 1; i < samples.length; i++) expect(samples[i]!).toBeLessThanOrEqual(samples[i - 1]!);
    expect(stepCanopyAlpha(1, true, CANOPY_FADE_IN_TAU)).toBeCloseTo(1 - (1 - CANOPY_ALPHA) * (1 - Math.exp(-1)), 6);
    for (let i = 0; i < 90; i++) a = stepCanopyAlpha(a, false, 1 / 60);
    expect(a).toBe(1);
  });
});
