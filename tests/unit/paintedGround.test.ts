import { describe, expect, it } from 'vitest';
import paths from '../../content/devmap/exports/2026-12-20-paths.json' with { type: 'json' };
import { toSegment } from '../../src/core/lantern/devMapOps';
import { HIDDEN_EDGES, PLAZA_RING, TRAIL_EDGES, TRAIL_NODES, type Pt } from '../../src/core/lantern/homeMap';
import { blockedSteps, insideOutline, PAINTED_BLOCKERS, shareInside } from '../../src/core/lantern/paintedGround';

/**
 * Founder, 2026-12-20: "most of the paths along the path", along the paths he drew in Dev Mode, and the
 * plaza a ring ("a big decagon type shape"). The review of the bake asked that no trail cross a
 * building or the dense pine stand west of the plaza, and that the plaza and the market have no hub of
 * spokes his paths do not make.
 */

const strokes: readonly (readonly Pt[])[] = paths.strokes.map((s) => s.points);
const edges = [...TRAIL_EDGES, ...HIDDEN_EDGES];

/** How far (painting px) a point is from the nearest of his drawn paths. */
function offStrokes(p: Pt): number {
  let best = Infinity;
  for (const s of strokes) for (let i = 1; i < s.length; i++) best = Math.min(best, toSegment(p, s[i - 1]!, s[i]!).d);
  return best;
}

/** The farthest a trail step strays from his drawn paths, sampled every 8 px. */
function strays(a: Pt, b: Pt): number {
  const n = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 8));
  let worst = 0;
  for (let i = 0; i <= n; i++) worst = Math.max(worst, offStrokes({ x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n }));
  return worst;
}

describe('trails keep off the painted ground (paintedGround)', () => {
  it('no trail runs across a building, the pine stand, a log, rocks or water, and no junction stands on one', () => {
    expect(blockedSteps(TRAIL_NODES, edges).map((b) => `${b.edge} on ${b.blocker} (${b.share})`)).toEqual([]);
  });

  it('lists the dense pine stand west of the plaza and every building the trails pass', () => {
    const ids = PAINTED_BLOCKERS.map((b) => b.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ['pines-west', 'pines-east', 'cabin-christmas', 'cabin-hanukkah', 'cabin-kwanzaa', 'writing-shelf', 'west-shop', 'stall-red', 'stall-blue', 'market-shop', 'lake'])
      expect(ids, id).toContain(id);
    for (const b of PAINTED_BLOCKERS) expect(b.outline.length, b.id).toBeGreaterThanOrEqual(3);
  });

  it('a step across an outline is caught, one beside it is not', () => {
    const square = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ];
    expect(insideOutline({ x: 50, y: 50 }, square)).toBe(true);
    expect(insideOutline({ x: 150, y: 50 }, square)).toBe(false);
    expect(shareInside({ x: -50, y: 50 }, { x: 150, y: 50 }, square)).toBeCloseTo(0.5, 1);
    expect(shareInside({ x: -50, y: 120 }, { x: 150, y: 120 }, square)).toBe(0);
    const blocker = { id: 'box', kind: 'building' as const, about: '', outline: square };
    const nodes = { a: { x: -50, y: 50 }, b: { x: 150, y: 50 }, c: { x: 150, y: 150 }, d: { x: 50, y: 50 } };
    expect(blockedSteps(nodes, [['a', 'b']], [blocker]).map((b) => b.edge)).toEqual(['d', 'a-b']);
    expect(blockedSteps({ b: nodes.b, c: nodes.c }, [['b', 'c']], [blocker])).toEqual([]);
  });
});

describe('the plaza is a ring, not a hub', () => {
  const ring = new Set<string>([...PLAZA_RING, 's17p0']);
  const middle = { x: 762, y: 495 };

  it('its ten points stand round the painted ring of footprints, the guide starting at its north point', () => {
    expect(PLAZA_RING.length).toBe(10);
    expect(PLAZA_RING).toContain('plaza');
    for (const id of PLAZA_RING) {
      const p = TRAIL_NODES[id];
      // The painted ring: about 225 px across each way and 127 up and down from its middle.
      const r = Math.hypot((p.x - middle.x) / 225, (p.y - middle.y) / 127);
      expect(r, id).toBeGreaterThan(0.85);
      expect(r, id).toBeLessThan(1.15);
    }
    // The north point, where the Hanukkah path comes in: the one spot on the ring with all three holiday signs in view.
    expect(TRAIL_NODES.plaza.y).toBeLessThan(middle.y - 100);
  });

  it('it is walked round: each point joins its two neighbours, and no trail crosses the middle', () => {
    const joined = (a: string, b: string) => TRAIL_EDGES.some(([u, v]) => (u === a && v === b) || (u === b && v === a));
    for (let i = 1; i < PLAZA_RING.length; i++) expect(joined(PLAZA_RING[i - 1]!, PLAZA_RING[i]!), `${PLAZA_RING[i - 1]}-${PLAZA_RING[i]}`).toBe(true);
    expect(joined('plaza', 's17p0') && joined('s17p0', 'plazaNE')).toBe(true);
    for (const [a, b] of edges) {
      if (ring.has(a) && ring.has(b)) {
        const i = PLAZA_RING.indexOf(a as (typeof PLAZA_RING)[number]);
        const j = PLAZA_RING.indexOf(b as (typeof PLAZA_RING)[number]);
        if (i >= 0 && j >= 0) expect(Math.abs(i - j), `${a}-${b} cuts across the ring`).toBe(1);
      }
      expect(toSegment(middle, TRAIL_NODES[a], TRAIL_NODES[b]).d, `${a}-${b} crosses the plaza's middle`).toBeGreaterThan(100);
    }
  });
});

describe('his drawn paths carry the trails (content/devmap/exports/2026-12-20-paths.json)', () => {
  it('the market hub is his: every spoke runs along a path he drew', () => {
    const spokes = TRAIL_EDGES.filter(([a, b]) => a === 'x4n1' || b === 'x4n1');
    expect(spokes.length).toBeGreaterThanOrEqual(8);
    for (const [a, b] of spokes) expect(strays(TRAIL_NODES[a], TRAIL_NODES[b]), `${a}-${b}`).toBeLessThan(40);
  });

  it('a path he drew is walked along, or it runs across painted ground where it is not', () => {
    for (const [i, s] of strokes.entries()) {
      const carried = s.filter((p) => edges.some(([a, b]) => toSegment(p, TRAIL_NODES[a], TRAIL_NODES[b]).d < 30)).length / s.length;
      if (carried >= 0.8) continue;
      const nodes: Record<string, Pt> = Object.fromEntries(s.map((p, k) => [`p${k}`, p]));
      const steps = s.slice(1).map((_, k) => [`p${k}`, `p${k + 1}`] as const);
      expect(blockedSteps(nodes, steps).length, `stroke ${i + 1} is ${Math.round(carried * 100)}% walked and crosses nothing`).toBeGreaterThan(0);
    }
  });
});
