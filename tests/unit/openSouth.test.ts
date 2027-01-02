import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { critterSpots } from '../../src/core/activities/finds/everywhere';
import { CULTURAL_TOWNS, CULTURAL_WORLD_RINGS, tileBlocksGap } from '../../src/core/lantern/culturalTowns';
import { toSegment } from '../../src/core/lantern/devMapOps';
import { HOME_PLAYS, HOME_SPOTS, HOME_START, SPOT_CRITTERS, spotFor, TRAIL_EDGES, TRAIL_NODES, trailBetween, trailNode, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { mapToPainting, paintingToMap, SIGN_PINS } from '../../src/core/lantern/mapPins';
import { insideOutline, PAINTED_BLOCKERS, shareInside } from '../../src/core/lantern/paintedGround';
import { OPEN_BLOCK, tilesOutside } from '../../src/core/lantern/tileBlocks';
import * as tileBlocks from '../../src/core/lantern/tileBlocks';
import { blockCells, HOME_TILE_ID, largeTile, PAINTED_BLOCK, SHOWN_BLOCK, tileAt, tileId, tilePlan, WORLD_BOUNDS, WORLD_TILES } from '../../src/core/lantern/worldMap';
import { WORLD_THINGS } from '../../src/core/lantern/worldThings';
import { MAP_SHEET } from '../../src/core/layout';
import { movedOut } from '../../src/core/lantern/signRooms';
import { archway } from '../../src/core/navigation';
import { findWorld, WORLDS, zonesOf } from '../../src/core/worlds';
import release116 from './homeMap-1.1.6.json' with { type: 'json' };

/*
 * The south opens (ow-04, .pHive/epics/open-world): a fourth row of tiles with the schoolhouse, the farm shop
 * and the duck pond. Where the trails, signs and tap areas go is the builder's choice; what is painted is not,
 * so the outlines and path lines below are read off the three painted tiles (painting px) and stay as they are.
 */

const SOUTH_ROW = 2;
/** The south's own three tiles. West of them on the same row is the orchard (openWest.test.ts, ow-10), east of them the sewing barn (openEast.test.ts, ow-18). */
const inSouth = (p: Pt): boolean => tileAt(p).row === SOUTH_ROW && Math.abs(tileAt(p).col) <= 1;
const nodeIds = Object.keys(TRAIL_NODES) as TrailNode[];
const southNodes = (): TrailNode[] => nodeIds.filter((id) => inSouth(TRAIL_NODES[id]));
const southEdges = () => TRAIL_EDGES.filter(([a, b]) => inSouth(TRAIL_NODES[a]) || inSouth(TRAIL_NODES[b]));
const p = (x: number, y: number): Pt => ({ x, y });

/** The middle of each painted thing a trail must go round, well inside its silhouette. */
const LANDMARKS: Record<string, readonly Pt[]> = {
  school: [p(-1140, 1890), p(-1000, 1740), p(-780, 1640), p(-670, 1810), p(-670, 1980), p(-900, 2110), p(-1140, 2010)],
  well: [p(-240, 1940), p(-200, 1900), p(-110, 1950), p(-110, 2060), p(-150, 2090), p(-230, 2060)],
  'farm shop': [p(190, 1750), p(290, 1590), p(520, 1630), p(690, 1710), p(690, 1840), p(440, 1980), p(230, 1840)],
  pond: [p(1210, 1790), p(1320, 1740), p(1840, 1730), p(1920, 1820), p(1820, 1890), p(1650, 1990), p(1420, 2050), p(1220, 1940)],
  'left haystack': [p(725, 1690), p(760, 1580), p(830, 1690)],
  'middle haystack': [p(840, 1770), p(880, 1660), p(950, 1770)],
  'right haystack': [p(930, 1680), p(990, 1560), p(1070, 1680)],
};

/** The middle of the painted stone paths, from the open land down (stones either side, about 90 px across). */
const SCHOOL_PATH = [p(-550, 1240), p(-560, 1430), p(-490, 1560), p(-425, 1660), p(-395, 1745), p(-345, 1830), p(-330, 1950), p(-320, 2050), p(-300, 2130)];
const SHOP_PATH = [p(1120, 1140), p(1134, 1228), p(1174, 1348), p(1194, 1468), p(1190, 1620), p(1130, 1720), p(1070, 1810), p(1040, 1900), p(1035, 2050)];
const SHOP_DOOR_PATH = [p(1035, 2060), p(880, 2055), p(700, 2030), p(610, 2000), p(570, 1950)];
const POND_PATH = [p(1035, 2060), p(1100, 2110), p(1220, 2145), p(1380, 2155), p(1550, 2140), p(1700, 2125), p(1850, 2120), p(2000, 2115), p(2130, 2110), p(2250, 2140), p(2430, 2175)];
const PAINTED_PATHS = [SCHOOL_PATH, SHOP_PATH, SHOP_DOOR_PATH, POND_PATH];
/** The west end of the stone bridge (its first pillar), at the edge of the open land. */
const BRIDGE_X = 2450;

const toLine = (q: Pt, line: readonly Pt[]): number => Math.min(...line.slice(1).map((b, i) => toSegment(q, line[i]!, b).d));
/** Points about every 20 px along a line of points. */
const along = (line: readonly Pt[]): Pt[] =>
  line.slice(1).flatMap((b, i) => {
    const a = line[i]!;
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 20);
    return Array.from({ length: n + 1 }, (_, k) => p(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n));
  });

describe('one open block (AC1)', () => {
  // Six columns since the coast opened (ow-18); four before it (ow-10).
  it('is columns -2 to 6, rows -1 to 2, and the old name is gone', () => {
    expect(OPEN_BLOCK).toEqual({ cols: [-2, 6], rows: [-1, 2] });
    expect(Object.keys(tileBlocks)).not.toContain('LAUNCH_BLOCK');
  });

  it('is what a child walks: the thirty-six tiles shown', () => {
    expect(SHOWN_BLOCK).toBe(OPEN_BLOCK);
    expect(WORLD_TILES.map((t) => `${t.col},${t.row}`).sort()).toEqual(blockCells({ cols: [-2, 6], rows: [-1, 2] }).map((c) => `${c.col},${c.row}`).sort());
  });

  it('is what has large tiles: every tile of it, on disk, and no other', () => {
    const large = blockCells(PAINTED_BLOCK).filter((c) => largeTile(c) !== null);
    expect(large.map((c) => tileId(c.col, c.row))).toEqual(blockCells({ cols: [-2, 6], rows: [-1, 2] }).map((c) => tileId(c.col, c.row)));
    for (const c of large) expect(existsSync(`public/assets/lantern/${largeTile(c)!.file}`), tileId(c.col, c.row)).toBe(true);
  });

  // The files in the built install list are checked in tests/e2e/open-south.spec.ts.
  it('is what the build installs, small: the build leaves out the small tiles outside this same block', () => {
    expect(readFileSync('vite.config.ts', 'utf8')).toMatch(/tilesOutside\(\s*OPEN_BLOCK\b/);
    const files = readdirSync('public/assets/lantern/worlds/tiles');
    const out = tilesOutside(OPEN_BLOCK, files);
    for (const col of [-2, -1, 0, 1, 2, 3]) expect(files.filter((f) => !out.includes(f))).toContain(`c${col}r2.webp`);
    expect(out.filter((f) => /^c(-2|-1|0|1|2|3)r(-1|0|1|2)\.webp$/.test(f))).toEqual([]);
  });
});

describe('the trails of the south (AC2)', () => {
  it.each([-1, 0, 1])('a trail leads from the plaza onto tile %i,2, with nothing to find first', (col) => {
    const here = southNodes().filter((id) => tileAt(TRAIL_NODES[id]).col === col);
    expect(here, `junctions on tile ${col},2`).not.toEqual([]);
    for (const id of here) expect(trailBetween(HOME_START, id).at(-1), id).toBe(id);
  });

  it('every trail on the new land runs along a painted path; only a last step to a stop leaves it', () => {
    const ends = new Set(nodeIds.filter((id) => TRAIL_EDGES.filter((e) => e.includes(id)).length === 1));
    const steps = southEdges();
    expect(steps).not.toEqual([]);
    for (const [a, b] of steps) {
      const worst = Math.max(...along([TRAIL_NODES[a], TRAIL_NODES[b]]).map((q) => Math.min(...PAINTED_PATHS.map((line) => toLine(q, line)))));
      expect(worst, `${a}-${b} strays from the painted path`).toBeLessThanOrEqual(ends.has(a) || ends.has(b) ? 180 : 65);
    }
  });

  it.each([
    ['the path past the toy blocks to the schoolhouse', SCHOOL_PATH.slice(1, -1)],
    ['the path from the market to the farm shop', SHOP_PATH.slice(1)],
    ['the path to the farm shop\'s door', SHOP_DOOR_PATH.slice(0, -1)],
    ['the path along the pond', POND_PATH.slice(0, 7)],
  ])('%s is walked', (_, line) => {
    const off = along(line).filter((q) => Math.min(...TRAIL_EDGES.map(([a, b]) => toSegment(q, TRAIL_NODES[a], TRAIL_NODES[b]).d)) > 65);
    expect(off).toEqual([]);
  });

  it.each(Object.entries(LANDMARKS))('the %s is ground no trail crosses, and none does', (_, outline) => {
    const middle = p(outline.reduce((n, q) => n + q.x, 0) / outline.length, outline.reduce((n, q) => n + q.y, 0) / outline.length);
    // Listed, so the check in paintedGround.test.ts and Dev Mode know it.
    expect(PAINTED_BLOCKERS.filter((b) => insideOutline(middle, b.outline)).map((b) => b.id)).not.toEqual([]);
    for (const [a, b] of TRAIL_EDGES) expect(shareInside(TRAIL_NODES[a], TRAIL_NODES[b], outline), `${a}-${b}`).toBe(0);
  });

  it('the trail turns before the bridge at the east edge', () => {
    expect(southNodes()).not.toEqual([]);
    for (const [a, b] of southEdges()) for (const id of [a, b]) if (inSouth(TRAIL_NODES[id])) expect(TRAIL_NODES[id].x, id).toBeLessThan(BRIDGE_X);
  });
});

describe('two rooms at most behind a sign (AC3)', () => {
  it('every room of Letters, Counting and Writing is its sign\'s own or one archway from it', () => {
    const far: string[] = [];
    for (const id of ['letters', 'numbers', 'writing']) {
      const zones = zonesOf(findWorld(id)!);
      for (const [i, zone] of zones.entries()) {
        if (movedOut(id, zone, { painted: true, locked: false })) continue; // its games stand on the map (ow-18)
        const sign = spotFor(id, zone.id)!;
        expect(sign.zoneIds, zone.id).toContain(zone.id);
        const from = zones.findIndex((z) => z.id === sign.zoneId);
        const near = (['back', 'next'] as const).map((side) => archway(id, from, side, null)).some((a) => a?.to === 'room' && a.zone === i);
        if (from !== i && !near) far.push(`${id}/${zone.id} from the ${sign.id} sign`);
      }
    }
    expect(far).toEqual([]);
  });

  it.each([
    { place: 'letters', main: 'word-tree', other: 'picture-pond', tile: '-1,2', about: 'the schoolhouse opens the Word Tree library; Picture Pond is its room too, for a child locked in' },
    { place: 'numbers', main: 'shape-shop', other: 'number-pier', tile: '0,2', about: 'the farm shop opens the Shape Shop, Number Pier through its archway' },
  ])('$about', ({ place, main, other, tile }) => {
    const sign = spotFor(place, main)!;
    const at = tileAt(sign.sign);
    expect(`${at.col},${at.row}`, `the ${sign.id} sign`).toBe(tile);
    expect(sign.zoneId).toBe(main);
    expect([...sign.zoneIds!].sort()).toEqual([main, other].sort());
    // The row of rooms is cut there: from either side the archway leads outside, to the sign of the room it is in.
    const zones = zonesOf(findWorld(place)!);
    const otherAt = zones.findIndex((z) => z.id === other);
    expect(archway(place, otherAt, 'back', null)).toEqual({ to: 'map', sign: sign.id });
    expect(archway(place, otherAt - 1, 'next', null)).toEqual({ to: 'map', sign: spotFor(place, zones[otherAt - 1]!.id)!.id });
  });
});

describe('the picture map shows 4 x 4 tiles, the west stop first (AC4; ow-16)', () => {
  const W = MAP_SHEET.world;
  const top = { x: WORLD_BOUNDS.x, y: WORLD_BOUNDS.y };
  const end = { x: 1376 * 2, y: 768 * 3 };

  it('shows its tiles from corner to corner, as painted and not cut off at the bottom', () => {
    const a = mapToPainting({ x: W.x, y: W.y });
    const b = mapToPainting({ x: W.x + W.width, y: W.y + W.height });
    for (const [got, want] of [[a.x, top.x], [a.y, top.y], [b.x, end.x], [b.y, end.y]] as const) expect(got).toBeCloseTo(want, 3);
    expect(paintingToMap(end).y).toBeLessThanOrEqual(MAP_SHEET.paper.bottom);
    // As painted, not squashed to fit.
    const o = paintingToMap(p(0, 0));
    const q = paintingToMap(p(1000, 1000));
    expect((q.x - o.x) / (q.y - o.y)).toBeCloseTo(1, 1);
  });

  it('has a pin for the schoolhouse and the farm shop, below the pins of the land north of them', () => {
    for (const [place, zone, north] of [['letters', 'word-tree', 'letters'], ['numbers', 'shape-shop', 'numbers']] as const) {
      const sign = spotFor(place, zone)!;
      expect(sign.id, zone).not.toBe(north);
      expect(SIGN_PINS[sign.id], sign.id).toBeDefined();
      expect(SIGN_PINS[sign.id]!.y).toBeGreaterThan(SIGN_PINS[north]!.y);
    }
  });
});

describe('things to touch and to find on the new land (AC5)', () => {
  // Every painted thing that answers a tap is in WORLD_THINGS (worldThings.ts); their reaction is tapped in the browser.
  it.each([
    ['school bell', p(-945, 1650)],
    ['duck on the farm shop\'s tile', p(1315, 1850)],
    ['big duck', p(1445, 1870)],
    ['duckling', p(1390, 1908)],
  ])('the %s answers a touch', (_, at) => {
    const things = WORLD_THINGS.filter((t) => Math.abs(at.x - t.area.x) <= t.area.width / 2 && Math.abs(at.y - t.area.y) <= t.area.height / 2);
    expect(things.map((t) => t.id)).not.toEqual([]);
  });

  it('one critter hides there, one the game already has, and none has left the map', () => {
    const there = [...SPOT_CRITTERS.map((c) => c.at), ...HOME_PLAYS.flatMap((play) => play.critters)].filter(inSouth);
    expect(there).toHaveLength(1);
    const known = critterSpots(WORLDS).map((c) => c.id);
    for (const c of SPOT_CRITTERS) expect(known).toContain(c.id);
    // One place each before this story; a child who looks for one of them still finds one there.
    expect(new Set(SPOT_CRITTERS.map((c) => c.placeId))).toEqual(new Set(['christmas', 'hanukkah', 'kwanzaa', 'letters', 'writing', 'numbers', 'woods', 'calm']));
  });
});

describe('a child who goes back to 1.1.6 (AC6)', () => {
  // 1.1.6's own rules, copied from commit e2ae1ab9: src/core/progress.ts (HOME_AT_RE, on saving and on reading),
  // src/core/lantern/homeMap.ts (trailNode) and src/scenes/lantern/HomeScene.ts (startNode: the saved junction, else the plaza).
  const HOME_AT_RE = /^[A-Za-z][A-Za-z0-9-]{0,31}$/;
  const nodes116: Record<string, number[]> = release116.nodes;
  const opensAt = (homeAt: string): string => (HOME_AT_RE.test(homeAt) && Object.hasOwn(nodes116, homeAt) ? homeAt : release116.start);

  it('every place on the new land where the guide can rest is saved, and opens on the plaza in 1.1.6', () => {
    expect(southNodes()).not.toEqual([]);
    for (const id of southNodes()) {
      // A name neither version accepts would be dropped when it is saved.
      expect(id).toMatch(HOME_AT_RE);
      // A name 1.1.6 already uses for a junction of its own would put the guide somewhere the child never was.
      expect(opensAt(id), id).toBe('plaza');
    }
    const [x, y] = nodes116[release116.start]!;
    expect(tileAt(p(x!, y!))).toEqual({ col: 0, row: 0 });
  });
});

describe('a child who comes from 1.1.6', () => {
  it('wakes where the guide was left: every junction of 1.1.6 still opens within a short step of its old place', () => {
    const lost = Object.entries(release116.nodes as Record<string, number[]>).filter(([id, [x, y]]) => {
      const now = trailNode(id);
      return !now || Math.hypot(TRAIL_NODES[now].x - x!, TRAIL_NODES[now].y - y!) > 40;
    });
    expect(lost).toEqual([]);
    // The one whose name went when the shop's path was drawn through it opens at that very spot.
    expect(TRAIL_NODES[trailNode('s11p10')!]).toEqual({ x: 1153, y: 1125 });
  });
});

describe('the far towns (AC8)', () => {
  it.each(CULTURAL_TOWNS.map((t) => t.id))('%s keeps one clear tile from the open block', (id) => {
    const town = CULTURAL_TOWNS.find((t) => t.id === id)!;
    expect(CULTURAL_WORLD_RINGS.minBufferTiles).toBeGreaterThanOrEqual(1);
    expect(OPEN_BLOCK?.rows).toEqual([-1, 2]);
    expect(tileBlocksGap(town.boundary, OPEN_BLOCK)).toBeGreaterThanOrEqual(1);
  });
});

describe('tiles held while a child walks (AC9)', () => {
  it('over every trail and back, never more than sixteen (twelve before the west, ow-10), and every tile of the lowest row is among them', () => {
    const shown = new Set<string>([HOME_TILE_ID]);
    const seen = new Set<string>();
    let most = 0;
    const stand = (at: Pt): void => {
      const plan = tilePlan(at, shown);
      for (const t of plan.load) shown.add(t.id);
      // Counted before anything is let go: both are in memory for a moment.
      most = Math.max(most, shown.size);
      for (const id of plan.drop) shown.delete(id);
      for (const id of shown) seen.add(id);
    };
    for (const id of nodeIds) {
      const there = trailBetween(HOME_START, id).map((n) => TRAIL_NODES[n] as Pt);
      if (there.length < 2) continue;
      for (const at of [...along(there), ...along([...there].reverse())]) stand(at);
    }
    expect(most).toBeLessThanOrEqual(16);
    expect([...seen].filter((id) => id.endsWith('r2')).sort()).toEqual(['c-1r2', 'c-2r2', 'c0r2', 'c1r2', 'c2r2', 'c3r2', 'c4r2', 'c5r2', 'c6r2']);
  });

  it('every sign of the open land stands on a tile that is held from its junction', () => {
    const south = HOME_SPOTS.filter((s) => inSouth(s.sign));
    expect(south).toHaveLength(2);
    for (const s of south) expect(tilePlan(TRAIL_NODES[s.id], new Set()).load.map((t) => `${t.col},${t.row}`)).toContain(`${tileAt(s.sign).col},${tileAt(s.sign).row}`);
  });
});
