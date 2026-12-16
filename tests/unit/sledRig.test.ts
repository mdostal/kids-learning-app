import { describe, expect, it } from 'vitest';
import { PLUSH_FRAME, PLUSH_SKINS, SEAT_FALLBACK, selectPlushPose } from '../../src/core/lantern/plushSprites';
import { MAX_TILT_DEG, MIN_TILT_DEG, seatNudgeFor, seatPoint, SLED_SEATS, slopeTiltDeg } from '../../src/core/lantern/sledRig';
import { SLED_RIDE } from '../../src/core/lantern/worldThings';

describe('sled ride rig (PANT-2632 plan §5)', () => {
  it('tilts half the slope, clamped to 6°…18°, and halves it in calm mode', () => {
    const [crest, mid, end] = SLED_RIDE as [typeof SLED_RIDE[0], typeof SLED_RIDE[0], typeof SLED_RIDE[0]];
    const down = slopeTiltDeg(crest, mid, false);
    expect(down).toBeCloseTo((0.5 * Math.atan2(96, 147) * 180) / Math.PI, 6); // ≈ 16.6°
    expect(slopeTiltDeg(crest, mid, true)).toBeCloseTo(down / 2, 6);
    expect(slopeTiltDeg(mid, end, false)).toBeGreaterThan(MIN_TILT_DEG);
    expect(slopeTiltDeg({ x: 0, y: 0 }, { x: 100, y: 2 }, false)).toBe(MIN_TILT_DEG);
    expect(slopeTiltDeg({ x: 0, y: 0 }, { x: 10, y: 100 }, false)).toBe(MAX_TILT_DEG);
    expect(slopeTiltDeg({ x: 0, y: 100 }, { x: 100, y: 0 }, false)).toBeLessThan(0);
  });

  it('seats the hero at the front anchor and the buddy behind, turning with the sled', () => {
    const out = { x: 0, y: 0 };
    expect(seatPoint(100, 200, 0, 'front', { dx: 0, dy: 0 }, 1, out)).toEqual({ x: 110, y: 194 });
    expect(seatPoint(100, 200, 0, 'back', { dx: 0, dy: 0 }, 0.5, { x: 0, y: 0 })).toEqual({ x: 89, y: 195.5 });
    // Turned 90° clockwise, the front anchor's +x points down the screen.
    const turned = seatPoint(0, 0, 90, 'front', { dx: 0, dy: 0 }, 1, out);
    expect(turned.x).toBeCloseTo(-SLED_SEATS.front.y, 6);
    expect(turned.y).toBeCloseTo(SLED_SEATS.front.x, 6);
    // The front rider always stays ahead of the back rider along the deck.
    const f = seatPoint(0, 0, 16, 'front', { dx: 0, dy: 0 }, 1, { x: 0, y: 0 });
    const b = seatPoint(0, 0, 16, 'back', { dx: 0, dy: 0 }, 1, { x: 0, y: 0 });
    expect(f.x).toBeGreaterThan(b.x);
  });

  it('defaults every skin to no seat nudge', () => {
    for (const spec of PLUSH_SKINS) expect(seatNudgeFor(spec.skin)).toEqual({ dx: 0, dy: 0 });
  });

  it('uses the fallback seat: idle frame, sunk 18 px, bottom 22% cropped, no tilt of its own', () => {
    for (const spec of PLUSH_SKINS) {
      const pose = selectPlushPose({
        spec, time: 0, mode: 'ground', action: 'seat', actionTime: 0.3,
        speaking: false, blinking: false, walkingNorth: false, vx: 0, facing: 1,
      });
      expect(pose.frame).toBe(PLUSH_FRAME.idle);
      expect(pose.offsetY).toBeCloseTo(SEAT_FALLBACK.offsetY, 6);
      expect(pose.cropBottom).toBe(0.22);
      expect(pose.rotRad).toBe(0);
    }
  });
});
