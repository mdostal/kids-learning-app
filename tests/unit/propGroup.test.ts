import { describe, expect, it } from 'vitest';
import { placeMember, type DevPose } from '../../src/core/lantern/devMapOps';
import { HOME_MAP, toScreen, type Pt } from '../../src/core/lantern/homeMap';
import { ACORN_XYLOPHONE, CHIME_BRIDGE } from '../../src/core/lantern/worldThings';
import { PropGroup } from '../../src/scenes/lantern/propGroup';

/**
 * Founder, 2026-12-20: a Dev Mode turn, size or move of a prop made of several pictures (the chime
 * footbridge, the acorn xylophone and its band) must do exactly what it would do to one flat picture
 * of the whole prop. Before, the parts' spots turned but some pictures stayed upright, each picture's
 * own angle was overwritten, and the parts sorted again by where their turned spots landed, so the
 * composed picture came apart.
 *
 * The pictures here are stand-ins with Phaser's transform rules (origin, size, angle clockwise with
 * screen y down); each one's four corners on screen are compared with the drawing's.
 */

const DEG = Math.PI / 180;

/** A picture with Phaser's transform: what PropGroup reads and writes. */
class Picture {
  angle: number;
  depth: number;
  private data = new Map<string, unknown>();
  constructor(
    public x: number,
    public y: number,
    readonly w: number,
    readonly h: number,
    readonly ox: number,
    readonly oy: number,
    public scaleX: number,
    public scaleY: number,
    angle: number,
    depth: number,
  ) {
    this.angle = angle;
    this.depth = depth;
  }
  setPosition(x: number, y: number): this {
    this.x = x;
    this.y = y;
    return this;
  }
  setScale(x: number, y: number): this {
    this.scaleX = x;
    this.scaleY = y;
    return this;
  }
  setAngle(a: number): this {
    this.angle = a;
    return this;
  }
  setDepth(d: number): this {
    this.depth = d;
    return this;
  }
  getData(k: string): unknown {
    return this.data.get(k);
  }
  setData(k: string, v: unknown): this {
    this.data.set(k, v);
    return this;
  }
  /** Its four corners on screen. */
  corners(): Pt[] {
    const r = this.angle * DEG;
    return [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ].map(([u, v]) => {
      const lx = (u! - this.ox) * this.w * this.scaleX;
      const ly = (v! - this.oy) * this.h * this.scaleY;
      return { x: this.x + lx * Math.cos(r) - ly * Math.sin(r), y: this.y + lx * Math.sin(r) + ly * Math.cos(r) };
    });
  }
}

/** A prop as the scene draws it: pictures of different sizes, origins, own angles and depths. */
function drawn(thing: typeof CHIME_BRIDGE): { pictures: Picture[]; centre: Pt } {
  const pictures = thing.parts.map((p, i) => {
    const at = toScreen(p.at);
    // Planks lie on the deck (depth below their y), icicles hang (origin at the top), a log stands on its cut end.
    return new Picture(at.x, at.y, 192, 192, 0.5, i % 3 === 0 ? 1 : i % 3 === 1 ? 0 : 0.5, 0.2 + 0.03 * i, 0.32 - 0.01 * i, i % 4 === 3 ? -7 : 0, at.y - 30 + 11 * i);
  });
  const centre = {
    x: Math.round(thing.parts.reduce((t, p) => t + p.at.x, 0) / thing.parts.length),
    y: Math.round(thing.parts.reduce((t, p) => t + p.at.y, 0) / thing.parts.length),
  };
  // Two characters standing by it (the beaver, a band member), drawn upright.
  pictures.push(new Picture(at(centre, 40, 30).x, at(centre, 40, 30).y, 64, 80, 0.5, 1, 0.7, 0.7, 0, at(centre, 40, 30).y));
  pictures.push(new Picture(at(centre, -55, -20).x, at(centre, -55, -20).y, 64, 80, 0.5, 1, 0.7, 0.7, 4, at(centre, -55, -20).y));
  return { pictures, centre };
}
const at = (c: Pt, dx: number, dy: number): Pt => toScreen({ x: c.x + dx, y: c.y + dy });

const POSES: DevPose[] = [
  { x: 427, y: 560, rotation: 0, scale: 1.1 },
  { x: 764, y: 565, rotation: 90, scale: 1 },
  { x: 300, y: 200, rotation: 15, scale: 0.6 },
  { x: -120, y: 900, rotation: -135, scale: 2.5 },
  { x: 632, y: -318, rotation: 180, scale: 1.3 },
  { x: 10, y: 10, rotation: 47, scale: 0.4 },
];

const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);
const dir = (a: Pt, b: Pt): number => (Math.atan2(b.y - a.y, b.x - a.x) / DEG + 360) % 360;
const turnDiff = (a: number, b: number): number => ((a - b) % 360 + 540) % 360 - 180;

describe('a prop group moves, turns and sizes as one flat picture (PropGroup, placeMember)', () => {
  for (const thing of [CHIME_BRIDGE, ACORN_XYLOPHONE]) {
    for (const pose of POSES) {
      it(`${thing.id} at ${pose.rotation}°, size ${pose.scale}: every distance and angle on screen is the drawing's, sized`, () => {
        const { pictures, centre } = drawn(thing);
        const before = pictures.map((p) => ({ corners: p.corners(), angle: p.angle, depth: p.depth }));
        const group = new PropGroup(centre);
        for (const p of pictures) group.add(p as never);
        group.place(pose);
        const after = pictures.map((p) => ({ corners: p.corners(), angle: p.angle, depth: p.depth }));
        const all0 = before.flatMap((b) => b.corners);
        const all1 = after.flatMap((a) => a.corners);
        // Every pair of corners, of one picture or two: distance times the size, direction turned by the turn.
        for (let i = 0; i < all0.length; i += 3) {
          for (let j = i + 1; j < all0.length; j += 2) {
            expect(dist(all1[i]!, all1[j]!)).toBeCloseTo(dist(all0[i]!, all0[j]!) * pose.scale, 6);
            if (dist(all0[i]!, all0[j]!) > 1) expect(Math.abs(turnDiff(dir(all1[i]!, all1[j]!), dir(all0[i]!, all0[j]!) + pose.rotation))).toBeLessThan(1e-6);
          }
        }
        for (const [k, a] of after.entries()) {
          // Each picture's own angle turned by the same amount: no picture stays upright or loses its tilt.
          expect(Math.abs(turnDiff(a.angle, before[k]!.angle + pose.rotation))).toBeLessThan(1e-9);
          // And it rests there: a tap's wiggle comes back to it.
          expect(pictures[k]!.getData('restAngle')).toBe(a.angle);
        }
        // The drawing order never changes as it turns.
        const order = (xs: { depth: number }[]) => xs.map((x, i) => [x.depth, i] as const).sort((p, q) => p[0] - q[0] || p[1] - q[1]).map(([, i]) => i);
        expect(order(after)).toEqual(order(before));
        // The group's middle lands on the pose.
        expect(group.fromDrawn(centre)).toEqual({ x: pose.x, y: pose.y });
      });
    }
  }

  it('placed twice, or placed and put back, it is the drawing again: nothing drifts', () => {
    const { pictures, centre } = drawn(CHIME_BRIDGE);
    const before = pictures.map((p) => ({ x: p.x, y: p.y, angle: p.angle, sx: p.scaleX, sy: p.scaleY, depth: p.depth }));
    const group = new PropGroup(centre);
    for (const p of pictures) group.add(p as never);
    group.place({ x: 100, y: 100, rotation: 90, scale: 2 });
    group.place({ x: 100, y: 100, rotation: 90, scale: 2 });
    group.place({ x: centre.x, y: centre.y, rotation: 0, scale: 1 });
    for (const [k, p] of pictures.entries()) {
      const b = before[k]!;
      expect(p.x).toBeCloseTo(b.x, 9);
      expect(p.y).toBeCloseTo(b.y, 9);
      expect(p.angle).toBeCloseTo(b.angle, 9);
      expect(p.scaleX).toBeCloseTo(b.sx, 9);
      expect(p.scaleY).toBeCloseTo(b.sy, 9);
      expect(p.depth).toBeCloseTo(b.depth, 9);
    }
  });

  it('the map scale is the same both ways, so a turn on the painting is the same turn on screen', () => {
    const m = { at: { x: 500, y: 600 }, angle: 10, scaleX: 0.3, scaleY: 0.2, depth: 700 };
    const centre = { x: 450, y: 560 };
    const p = placeMember(m, centre, { x: 450, y: 560, rotation: 90, scale: 1 }, HOME_MAP.scale);
    // 50 right and 40 down on the painting, turned a quarter clockwise: 40 left and 50 down.
    expect(p.x).toBeCloseTo((450 - 40) * HOME_MAP.scale, 9);
    expect(p.y).toBeCloseTo((560 + 50) * HOME_MAP.scale, 9);
    expect(p.angle).toBe(100);
  });
});
