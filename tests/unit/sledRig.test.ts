import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PLUSH_CELL,
  PLUSH_FRAME,
  PLUSH_SEAT_ATLASES,
  PLUSH_SKINS,
  plushLookOfKey,
  plushSpecFor,
  SEAT_FALLBACK,
  selectPlushPose,
  type PlushPoseInput,
} from '../../src/core/lantern/plushSprites';
import { LANTERN_ASSETS } from '../../src/core/lantern/assets';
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

  const seatInput = (spec: PlushPoseInput['spec'], extra: Partial<PlushPoseInput> = {}): PlushPoseInput => ({
    spec, time: 0, mode: 'ground', action: 'seat', actionTime: 0.3,
    speaking: false, blinking: false, walkingNorth: false, vx: 0, facing: 1, ...extra,
  });

  it('uses the fallback seat for a skin without seated art: idle frame, sunk 18 px, bottom 22% cropped, no tilt of its own', () => {
    for (const spec of PLUSH_SKINS.filter((s) => !s.seat)) {
      const pose = selectPlushPose(seatInput(spec));
      expect(pose.texture).toBeUndefined();
      expect(pose.frame).toBe(PLUSH_FRAME.idle);
      expect(pose.offsetY).toBeCloseTo(SEAT_FALLBACK.offsetY, 6);
      expect(pose.cropBottom).toBe(0.22);
      expect(pose.rotRad).toBe(0);
    }
  });

  // Founder 12-20: "Draw the rabbit in a sitting position for the sprite as well on the sled, not with legs cut off."
  it('Nubbin rides in the seated frame for each look, legs whole (no crop), seat on the foot baseline', () => {
    const nubbin = plushSpecFor('nubbin')!;
    expect(nubbin.seat).toEqual({ key: 'lantern.plush.nubbin.seat', file: 'plush/nubbin-seat.webp', looks: [null, 'mittens', 'winter'] });
    for (const [look, cell] of [[null, 0], ['mittens', 1], ['winter', 2]] as const) {
      const pose = selectPlushPose(seatInput(nubbin, { look, blinking: true }));
      expect(pose.texture, String(look)).toBe('seat');
      expect(pose.frame, String(look)).toBe(cell);
      expect(pose.cropBottom).toBeUndefined();
      expect(Math.abs(pose.offsetY)).toBeLessThanOrEqual(SEAT_FALLBACK.joltPx);
      expect(pose.rotRad).toBe(0);
    }
    // The look comes from the texture the puppet wears.
    expect(plushLookOfKey(nubbin, nubbin.key)).toBeNull();
    expect(plushLookOfKey(nubbin, 'lantern.plush.nubbin.mittens')).toBe('mittens');
    expect(plushLookOfKey(nubbin, 'lantern.plush.nubbin.winter')).toBe('winter');
    // A hat anchor for every seat cell, so a Dress-up hat sits on the seated head.
    expect(nubbin.seatHatAnchor).toHaveLength(3);
    // If the seat atlas failed to load, the ride still works with the cropped fallback.
    const fallback = selectPlushPose(seatInput(nubbin, { seatArt: false }));
    expect(fallback.texture).toBeUndefined();
    expect(fallback.cropBottom).toBe(SEAT_FALLBACK.cropBottom);
  });

  it('the seat atlas is on disk, one 256x320 cell per look, and the game loads it', () => {
    const loaded = new Map(LANTERN_ASSETS.map((a) => [a.key, a]));
    expect(PLUSH_SEAT_ATLASES.length).toBeGreaterThan(0);
    for (const seat of PLUSH_SEAT_ATLASES) {
      const path = join(__dirname, '../../public/assets/lantern', seat.file);
      expect(existsSync(path), seat.file).toBe(true);
      // WebP VP8X header: canvas width-1 and height-1 as 24-bit little-endian at bytes 24 and 27.
      const b = readFileSync(path);
      expect(b.toString('ascii', 0, 4) + b.toString('ascii', 8, 12)).toBe('RIFFWEBP');
      expect(b.toString('ascii', 12, 16)).toBe('VP8X');
      const w = 1 + b.readUIntLE(24, 3);
      const h = 1 + b.readUIntLE(27, 3);
      expect({ w, h }).toEqual({ w: PLUSH_CELL.width * seat.looks.length, h: PLUSH_CELL.height });
      expect(loaded.get(seat.key)).toMatchObject({ file: seat.file, frame: { frameWidth: PLUSH_CELL.width, frameHeight: PLUSH_CELL.height } });
    }
  });
});
