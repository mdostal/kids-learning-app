import { describe, expect, it } from 'vitest';
import { HOME_HOUSES, HOME_SPOTS, SIGN_BUILDINGS, toScreen, TRAIL_EDGES, TRAIL_NODES, type Pt } from '../../src/core/lantern/homeMap';
import { inBlock, OPEN_BLOCK, tileAt } from '../../src/core/lantern/worldMap';
import { insideOutline, PAINTED_BLOCKERS } from '../../src/core/lantern/paintedGround';
import { WORLD_THINGS } from '../../src/core/lantern/worldThings';
import { overlaps, tappables, type Box } from './homeMapBoxes';

/** ow-15 (triage t-142): a painted building answers like its sign, and what shakes is painted there. */

/** Every building as an outline, the houses' boxes too. */
const ALL: { id: string; outline: Pt[] }[] = [
  ...HOME_HOUSES.map((h) => ({ id: h.id as string, outline: [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => ({ x: h.x + (x! * h.width) / 2, y: h.y + (y! * h.height) / 2 })) })),
  ...SIGN_BUILDINGS.map((b) => ({ id: b.id as string, outline: b.outline.map(([x, y]) => ({ x, y })) })),
];
const at = (x: number, y: number): string[] => ALL.filter((h) => insideOutline({ x, y }, h.outline)).map((h) => h.id);
/** Points all over an outline, 6 px apart, and its corners. */
function pointsIn(outline: Pt[]): Pt[] {
  const [xs, ys] = [outline.map((p) => p.x), outline.map((p) => p.y)];
  const out = [...outline];
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += 6) for (let y = Math.min(...ys); y <= Math.max(...ys); y += 6) if (insideOutline({ x, y }, outline)) out.push({ x, y });
  return out;
}
const SIGNS = SIGN_BUILDINGS.map((b) => ({ id: b.id as string, name: b.name, points: pointsIn(b.outline.map(([x, y]) => ({ x, y }))) }));

describe('a painted building answers like its sign (ow-15)', () => {
  // Read off the painting (painting px): the middle of each thing and the parts that look like something to press.
  it.each([
    ['sounds', 'the book house: roof, wall, window', [[-980, 980], [-1020, 1200], [-1084, 1203]]],
    ['sounds', 'its two big books', [[-850, 1150], [-690, 1130]]],
    ['writing', 'the bookshelf', [[-570, 400], [-570, 520], [-500, 640]]],
    ['writing', 'the big books in the north-west', [[-1230, 620], [-1100, 620], [-990, 480], [-850, 430], [-800, 560]]],
    ['writing', 'the two little doors', [[-868, 628], [-1102, 745]]],
    ['mail', 'the shop by the letter box: roof, awning, door', [[-250, 560], [-330, 690], [-330, 760]]],
    ['mail', 'the letter box', [[-140, 790], [-140, 900]]],
    ['letters', 'the red and the green block', [[-430, 1290], [-250, 1230]]],
    ['numbers', 'the wooden market shop', [[990, 850], [980, 970]]],
    ['woods', 'the hollow log', [[420, -490], [330, -470]]],
    ['house', 'the cottage: roof, window, door, far wall', [[2590, 1190], [2533, 1338], [2455, 1300], [2640, 1290]]],
    ['house', 'the cottage beside it: roof and door, low on the door too', [[2560, 960], [2525, 1085], [2540, 1110]]],
    ['shapes', "the shop's blank wooden sign", [[880, 1900], [882, 1960]]],
  ] as [string, string, [number, number][]][])('%s: %s', (sign, _what, points) => {
    expect(points.filter(([x, y]) => !at(x, y).includes(sign))).toEqual([]);
  });

  it('each stands on open land, by a sign that exists, and no point is two buildings of different signs', () => {
    for (const b of SIGNS) {
      expect(HOME_SPOTS.some((s) => s.id === b.id), b.name).toBe(true);
      expect(b.points.filter((p) => !inBlock(OPEN_BLOCK, tileAt(p).col, tileAt(p).row)), b.name).toEqual([]);
      expect(b.points.filter((p) => at(p.x, p.y).some((id) => id !== b.id)), b.name).toEqual([]);
    }
  });

  it("none lies round the sign of another, or over another sign's game or a thing that answers by itself", () => {
    const over = (b: (typeof SIGNS)[number], box: Box): boolean => b.points.some((p) => overlaps({ ...toScreen(p), width: 0, height: 0 }, box));
    const wrong: string[] = [];
    for (const b of SIGNS) {
      for (const [name, box] of tappables()) {
        if (name.startsWith('sign ') && name !== `sign ${b.id}` && over(b, { ...box, width: 170, height: 196 })) wrong.push(`${b.name} round ${name}`);
        if (/^(game|thing) /.test(name) && over(b, box)) wrong.push(`${b.name} under ${name}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  // One path ends right at a painted door. The whole door answers (it looks like something to press), down to just above the guide's place.
  const DOORSTEP = { building: 'yard-cottage', node: 's23p3', gap: 3 };

  it('the path stays the path: every trail passes at least 20 px clear of every building', () => {
    const near: string[] = [];
    for (const b of SIGNS) {
      for (const [from, to] of TRAIL_EDGES) {
        const [p, q] = [TRAIL_NODES[from], TRAIL_NODES[to]];
        const [dx, dy] = [q.x - p.x, q.y - p.y];
        const gap = Math.min(...b.points.map((c) => {
          const t = Math.max(0, Math.min(1, ((c.x - p.x) * dx + (c.y - p.y) * dy) / (dx * dx + dy * dy || 1)));
          return Math.hypot(c.x - p.x - t * dx, c.y - p.y - t * dy);
        }));
        const least = b.name === DOORSTEP.building && (from === DOORSTEP.node || to === DOORSTEP.node) ? DOORSTEP.gap : 20;
        if (gap < least) near.push(`${b.name}: ${from}-${to} ${Math.round(gap)} px`);
      }
    }
    expect(near).toEqual([]);
  });
});

describe('what shakes is painted there (ow-15)', () => {
  it('no shaking tree stands on a book, a log or bare ground', () => {
    // The olive trees (ow-23) are traced leaf by leaf: tests/unit/islandToys.test.ts.
    const shaking = WORLD_THINGS.filter((t) => t.tap === 'shake' && t.drops !== 'olives').map((t) => t.id).sort();
    // Looked at on the painting, 2027-01-01. The four others stood where a tree was painted before the land was painted anew.
    expect(shaking).toEqual(['firs-east', 'firs-north', 'firs-nw', 'firs-south', 'firs-west', 'haystacks']);
    for (const t of WORLD_THINGS.filter((w) => w.tap === 'shake')) {
      for (const part of t.parts) {
        const on = (at: Pt): string[] => PAINTED_BLOCKERS.filter((b) => b.kind !== 'pines' && !b.id.startsWith('haystack') && insideOutline(at, b.outline)).map((b) => b.id);
        // The crown of an olive tree may be seen before the sea; then it is its foot that stands on the ground.
        const foot = t.drops === 'olives' && on(part.at).length ? { x: part.cut!.x, y: part.cut!.y + part.cut!.height / 2 + 12 } : part.at;
        expect(on(foot), `${t.id}/${part.id}`).toEqual([]);
      }
    }
  });

  it('the haystacks drop straw and are cut along their outline; the well splashes', () => {
    const hay = WORLD_THINGS.find((t) => t.id === 'haystacks')!;
    expect(hay.drops).toBe('straw');
    expect(hay.parts).toHaveLength(3);
    for (const p of hay.parts) expect(p.outline!.length, p.id).toBeGreaterThan(8);
    expect(WORLD_THINGS.find((t) => t.id === 'well')?.tap).toBe('splash');
  });
});
