import { describe, expect, it, vi } from 'vitest';
import { CRUMB_EVERY, ease, MAX_TILT, Tow } from '../../src/core/lantern/tow';

const ROPE = 100;

/** Walks the guide from `a` to `b` in steps of `stepPx`, calling `each` after every step. */
function walk(tow: Tow, a: { x: number; y: number }, b: { x: number; y: number }, stepPx: number, each?: () => void): void {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / stepPx));
  for (let i = 1; i <= n; i++) {
    tow.step(a.x + ((b.x - a.x) * i) / n, a.y + ((b.y - a.y) * i) / n);
    each?.();
  }
}

/** Distance from point p to the segment a-b. */
function toSegment(p: { x: number; y: number }, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

describe('tandem sled tow (PANT-2641)', () => {
  it('waits while the rope is slack and is pulled a rope behind once taut', () => {
    const tow = new Tow(ROPE);
    tow.reset(0, 0, 0, 0);
    walk(tow, { x: 0, y: 0 }, { x: 60, y: 0 }, 3);
    expect(tow.sledX).toBe(0);
    expect(tow.taut).toBe(false);
    expect(tow.sag()).toBeGreaterThan(0);
    walk(tow, { x: 60, y: 0 }, { x: 300, y: 0 }, 3);
    expect(tow.sledX).toBeCloseTo(200, 5);
    expect(tow.taut).toBe(true);
    expect(tow.sag()).toBe(0);
    expect(tow.facing).toBe(1);
  });

  it('keeps the sled on the walked path round a corner, never cutting it', () => {
    const tow = new Tow(ROPE);
    const path = [
      { x: 0, y: 0 },
      { x: 200, y: 0 },
      { x: 200, y: 200 },
      { x: 0, y: 200 },
    ];
    tow.reset(0, 0, 0, 0);
    let lastS = tow.sledS;
    for (let k = 1; k < path.length; k++) {
      walk(tow, path[k - 1], path[k], 4, () => {
        const off = Math.min(...path.slice(1).map((p, i) => toSegment({ x: tow.sledX, y: tow.sledY }, path[i], p)));
        expect(off).toBeLessThan(1e-6);
        expect(tow.sledS).toBeGreaterThanOrEqual(lastS);
        // Along the path, the sled is never nearer the guide than a rope's length.
        expect(tow.s - tow.sledS).toBeGreaterThanOrEqual(Math.min(ROPE, tow.s) - 1e-9);
        lastS = tow.sledS;
      });
    }
    expect(tow.facing).toBe(-1);
  });

  it('walking back towards the sled gives slack with no backward motion', () => {
    const tow = new Tow(ROPE);
    tow.reset(0, 0, 0, 0);
    walk(tow, { x: 0, y: 0 }, { x: 300, y: 0 }, 5);
    const parked = tow.sledS;
    expect(tow.taut).toBe(true);
    walk(tow, { x: 300, y: 0 }, { x: 240, y: 0 }, 5, () => {
      expect(tow.sledS).toBeGreaterThanOrEqual(parked);
      expect(tow.sledX).toBeLessThanOrEqual(300);
    });
    const straight = Math.hypot(240 - tow.sledX, 0 - tow.sledY);
    expect(straight).toBeLessThan(ROPE);
    expect(tow.sag()).toBeGreaterThan(0);
  });

  it('resumes from a parked sled behind the guide (reload) without jumping', () => {
    const tow = new Tow(ROPE);
    tow.reset(500, 400, 400, 400);
    expect(tow.sledX).toBeCloseTo(400, 5);
    expect(tow.taut).toBe(true);
    walk(tow, { x: 500, y: 400 }, { x: 520, y: 400 }, 2);
    expect(tow.sledX).toBeCloseTo(420, 5);
  });

  it('tilts with the slope, never past the limit', () => {
    const tow = new Tow(ROPE);
    tow.reset(0, 0, 0, 0);
    walk(tow, { x: 0, y: 0 }, { x: 300, y: 300 }, 4);
    expect(Math.abs(tow.tilt)).toBeLessThanOrEqual(MAX_TILT);
    expect(tow.tilt).toBeGreaterThan(0);
  });

  it('survives a very long walk (ring buffer wraps) and stays on the newest path', () => {
    const tow = new Tow(ROPE);
    tow.reset(0, 0, 0, 0);
    walk(tow, { x: 0, y: 0 }, { x: 5000, y: 0 }, CRUMB_EVERY);
    walk(tow, { x: 5000, y: 0 }, { x: 5000, y: 3000 }, CRUMB_EVERY);
    expect(tow.sledX).toBeCloseTo(5000, 5);
    expect(tow.sledY).toBeCloseTo(2900, 5);
  });

  it('allocates nothing per step after warm-up', () => {
    const tow = new Tow(ROPE);
    tow.reset(0, 0, 0, 0);
    walk(tow, { x: 0, y: 0 }, { x: 2000, y: 0 }, 5);
    const hypot = vi.spyOn(Math, 'hypot');
    const made = vi.spyOn(Float64Array.prototype, 'fill');
    walk(tow, { x: 2000, y: 0 }, { x: 2000, y: 500 }, 5);
    expect(made).not.toHaveBeenCalled();
    expect(hypot).toHaveBeenCalled();
    hypot.mockRestore();
    made.mockRestore();
  });

  it('eases a shown value toward its target, frame-rate independent', () => {
    let a = 0;
    for (let i = 0; i < 6; i++) a = ease(a, 100, 15, 90);
    const b = ease(0, 100, 90, 90);
    expect(a).toBeCloseTo(b, 5);
    expect(b).toBeCloseTo(100 * (1 - Math.exp(-1)), 5);
  });
});
