import { describe, expect, it } from 'vitest';
import { HOME_HOUSES, HOME_MAP, HOME_SPOTS, SIGN_BUILDINGS, toScreen } from '../../src/core/lantern/homeMap';
import { inBlock, OPEN_BLOCK, tileAt } from '../../src/core/lantern/worldMap';
import { PAINTED_BLOCKERS } from '../../src/core/lantern/paintedGround';
import { WORLD_THINGS } from '../../src/core/lantern/worldThings';
import { overlaps, tappables, type Box } from './homeMapBoxes';

/** ow-15 (triage t-142): a painted building answers like its sign, and what shakes is painted there. */

const ALL = [...HOME_HOUSES, ...SIGN_BUILDINGS];
const at = (x: number, y: number): string[] =>
  ALL.filter((h) => Math.abs(x - h.x) * 2 <= h.width && Math.abs(y - h.y) * 2 <= h.height).map((h) => h.id);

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
    ['house', 'the cottage: roof, window, door, far wall', [[2590, 1190], [2533, 1338], [2455, 1300], [2640, 1380]]],
    ['house', 'the cottage beside it: roof and door', [[2560, 960], [2525, 1085]]],
    ['shapes', "the shop's blank wooden sign", [[880, 1900], [882, 1960]]],
  ] as [string, string, [number, number][]][])('%s: %s', (sign, _what, points) => {
    expect(points.filter(([x, y]) => !at(x, y).includes(sign))).toEqual([]);
  });

  it('no point of the map is two buildings of different signs, and each is on open land', () => {
    const box = (h: (typeof ALL)[number]): Box => ({ ...toScreen(h), width: h.width * HOME_MAP.scale, height: h.height * HOME_MAP.scale });
    for (const [i, a] of ALL.entries()) {
      expect(HOME_SPOTS.some((s) => s.id === a.id), a.id).toBe(true);
      for (const [x, y] of [[-1, -1], [1, 1]] as const) {
        const cell = tileAt({ x: a.x + (x * a.width) / 2, y: a.y + (y * a.height) / 2 });
        expect(inBlock(OPEN_BLOCK, cell.col, cell.row), `${a.id} at ${a.x},${a.y}`).toBe(true);
      }
      for (const b of ALL.slice(i + 1)) if (a.id !== b.id) expect(overlaps(box(a), box(b)), `${a.id} over ${b.id}`).toBe(false);
      // A sign lies over a building and keeps its own tap, but the building of one sign never lies round the sign of another.
      for (const [name, sign] of tappables()) if (name.startsWith('sign ') && name !== `sign ${a.id}`) expect(overlaps(box(a), { ...sign, width: 170, height: 196 }), `${a.id} round ${name}`).toBe(false);
    }
  });
});

describe('what shakes is painted there (ow-15)', () => {
  it('no shaking tree stands on a book, a log or bare ground', () => {
    const shaking = WORLD_THINGS.filter((t) => t.tap === 'shake').map((t) => t.id).sort();
    // Looked at on the painting, 2027-01-01. The four others stood where a tree was painted before the land was painted anew.
    expect(shaking).toEqual(['firs-east', 'firs-north', 'firs-nw', 'firs-south', 'firs-west', 'haystacks']);
    const inOutline = (p: { x: number; y: number }, o: readonly { x: number; y: number }[]): boolean => {
      let hit = false;
      for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
        const [a, b] = [o[i]!, o[j]!];
        if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit;
      }
      return hit;
    };
    for (const t of WORLD_THINGS.filter((w) => w.tap === 'shake')) {
      for (const part of t.parts) {
        expect(PAINTED_BLOCKERS.filter((b) => b.kind !== 'pines' && !b.id.startsWith('haystack') && inOutline(part.at, b.outline)).map((b) => b.id), `${t.id}/${part.id}`).toEqual([]);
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
