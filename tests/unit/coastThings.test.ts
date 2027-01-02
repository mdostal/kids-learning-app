import { describe, expect, it } from 'vitest';
import { CLAY_OVENS, CLOTH_LINE, COAST_THINGS, LIGHTHOUSE_LAMP, OASIS_POOL, POST_BOX, SPOOLS, upperEdge } from '../../src/core/lantern/coastThings';
import { toSegment } from '../../src/core/lantern/devMapOps';
import { TRAIL_EDGES, TRAIL_NODES, type Pt } from '../../src/core/lantern/homeMap';
import { insideOutline } from '../../src/core/lantern/paintedGround';
import { LIGHTHOUSE, pickAt, WORLD_THINGS, type WorldThing } from '../../src/core/lantern/worldThings';

/*
 * More to touch on the coast (ow-19): what the lists say. How each one moves is tested in the browser
 * (tests/e2e/coast-things.spec.ts).
 */

const touched = (t: WorldThing, p: Pt): boolean =>
  Math.abs(p.x - t.area.x) <= t.area.width / 2 && Math.abs(p.y - t.area.y) <= t.area.height / 2 && (!t.outline || insideOutline(p, t.outline));

describe('the things of the coast (ow-19)', () => {
  it('are the lamp, the post box, the spools, the ovens, the cloths and the pool, and the map lists them', () => {
    expect(COAST_THINGS.map((t) => `${t.id} ${t.tap}`)).toEqual([
      'lighthouse-lamp beam', 'post-box peek', 'spool-green note', 'spool-purple note', 'spool-red note', 'clay-ovens puff', 'cloth-line swing', 'oasis-pool splash',
    ]);
    for (const t of COAST_THINGS) expect(WORLD_THINGS, t.id).toContain(t);
  });

  it('are touched where they are painted: a tap anywhere on a path beside them still walks the guide (AC2)', () => {
    for (const t of COAST_THINGS) {
      expect(t.painted, t.id).toBe(true);
      for (const [a, b] of TRAIL_EDGES) {
        const [p, q] = [TRAIL_NODES[a], TRAIL_NODES[b]];
        const n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 5);
        for (let i = 0; i <= n; i++) {
          const at = { x: p.x + ((q.x - p.x) * i) / n, y: p.y + ((q.y - p.y) * i) / n };
          expect(touched(t, at), `${t.id} on ${a}-${b}`).toBe(false);
        }
      }
    }
  });

  it('stand near a path, so a child walking by sees each one', () => {
    for (const t of COAST_THINGS) {
      const near = Math.min(...TRAIL_EDGES.map(([a, b]) => toSegment(t.parts[0]!.at, TRAIL_NODES[a], TRAIL_NODES[b]).d));
      expect(near, t.id).toBeLessThan(340);
    }
  });

  it('a spool has its own note, going up from west to east along the fence', () => {
    const notes = SPOOLS.map((t) => t.parts[0]!.note!);
    expect(SPOOLS.map((t) => t.area.x)).toEqual([...SPOOLS.map((t) => t.area.x)].sort((a, b) => a - b));
    for (const [i, note] of notes.entries()) if (i) expect(note).toBe(notes[i - 1]! + 1);
  });

  it('wherever it is touched the nearest part of it answers, and its neighbour while that one is busy', () => {
    const oven = { x: 5230, y: -90 };
    expect(insideOutline(oven, CLAY_OVENS.outline!)).toBe(true);
    expect(pickAt(CLAY_OVENS, oven, new Set())?.id).toBe('oven-front');
    expect(pickAt(CLAY_OVENS, { x: 4930, y: -300 }, new Set())?.id).toBe('oven-back');
    expect(pickAt(CLOTH_LINE, { x: 4420, y: -345 }, new Set())?.id).toBe('cloth-wide');
    expect(pickAt(CLOTH_LINE, { x: 4700, y: -290 }, new Set())?.id).toBe('cloth-long');
    expect(pickAt(OASIS_POOL, { x: 3900, y: -500 }, new Set(['water-east']))?.id).toBe('water-middle');
    expect(pickAt(SPOOLS[0]!, { x: 3865, y: 1955 }, new Set())?.id).toBe('spool');
  });

  it('the lamp and the windows of the lighthouse are two things: the roof lights the lamp, the tower its windows', () => {
    expect(touched(LIGHTHOUSE_LAMP, { x: 4690, y: -170 })).toBe(true);
    expect(touched(LIGHTHOUSE, { x: 4690, y: -170 })).toBe(false);
    expect(touched(LIGHTHOUSE, { x: 4640, y: 51 })).toBe(true);
    expect(touched(LIGHTHOUSE_LAMP, { x: 4640, y: 51 })).toBe(false);
    // No gap between them under the gallery: a tap there is never the sea behind.
    for (let x = 4610; x <= 4745; x += 5) {
      for (let y = -60; y <= 0; y += 4) {
        const both = [LIGHTHOUSE_LAMP, LIGHTHOUSE].filter((t) => touched(t, { x, y })).length;
        if (touched(LIGHTHOUSE_LAMP, { x, y: y - 4 }) || touched(LIGHTHOUSE, { x, y: y - 4 })) expect(both, `${x},${y}`).toBe(1);
      }
    }
  });

  it('a cloth gets longer from its own upper edge, also along the side that hangs askew: no strip of the painted one is laid bare', () => {
    for (const { id, cut, outline } of CLOTH_LINE.parts) {
      for (let x = cut!.x - cut!.width / 2 + 1; x < cut!.x + cut!.width / 2 - 1; x += 2) {
        const y = upperEdge(outline!, x);
        expect(insideOutline({ x, y: y - 0.5 }, outline!), `${id} over ${x}`).toBe(false);
        expect(insideOutline({ x, y: y + 0.5 }, outline!), `${id} under ${x}`).toBe(true);
      }
    }
  });

  it('what moves is cut out along an outline that fills its box', () => {
    for (const part of [...SPOOLS, CLOTH_LINE, POST_BOX].flatMap((t) => t.parts)) {
      const { cut, outline } = part;
      for (const p of outline!) {
        expect(Math.abs(p.x - cut!.x), part.id).toBeLessThanOrEqual(cut!.width / 2);
        expect(Math.abs(p.y - cut!.y), part.id).toBeLessThanOrEqual(cut!.height / 2);
      }
    }
  });
});
