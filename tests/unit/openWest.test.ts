import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import LEDA from '../../content/voice/leda.json';
import { LINES } from '../../src/content';
import { gameSignKey, LANTERN_ASSETS, signKey } from '../../src/core/lantern/assets';
import { CULTURAL_TOWNS, tileBlocksGap } from '../../src/core/lantern/culturalTowns';
import { findSpot, gameNode, HOME_DOORS, HOME_GAME_SIGN, HOME_MAP, HOME_PLAYS, HOME_SPOTS, HOME_START, playedAtHome, restNode, spotFor, spotNode, toScreen, TRAIL_EDGES, TRAIL_NODES, trailBetween, trailNode, type HomePlay, type Pt, type TrailNode } from '../../src/core/lantern/homeMap';
import { SIGN_PINS } from '../../src/core/lantern/mapPins';
import { insideOutline, PAINTED_BLOCKERS, type PaintedBlocker } from '../../src/core/lantern/paintedGround';
import { signCaption, signRooms, signSkill, signStars, spotForActivity } from '../../src/core/lantern/signRooms';
import { inBlock, OPEN_BLOCK } from '../../src/core/lantern/tileBlocks';
import { HOME_TILE_ID, MAP_SHEET_TILES, sharpLimit, tileAt, tilePlan, tilesTouching, WORLD_BOUNDS } from '../../src/core/lantern/worldMap';
import { WORLD_THINGS } from '../../src/core/lantern/worldThings';
import { GAME_HEIGHT, GAME_WIDTH, MAP_SHEET, MIN_TOUCH_TARGET } from '../../src/core/layout';
import { textHash, withVoicePack } from '../../src/core/voicePack';
import { findWorld, zonesOf } from '../../src/core/worlds';
import before from './homeMap-before-west.json' with { type: 'json' };
import release116 from './homeMap-1.1.6.json' with { type: 'json' };
import { overlaps, tappables, type Box } from './homeMapBoxes';

/*
 * The west opens (ow-10, .pHive/epics/open-world/docs/west-design.md, section 13): a fourth column of tiles with the
 * frozen lake, the mill and the painting orchard. Every point on the land is the builder's, measured on the painting,
 * so it is read here from the data. The size of the block itself is in openSouth.test.ts and worldMap.test.ts, the
 * pins on the picture map in signRooms.test.ts, and what needs a browser in tests/e2e/open-west.spec.ts.
 *
 * The contract these tests are written to:
 *
 *   src/core/lantern/homeMap.ts
 *     TRAIL_NODES.painting, and a sign in HOME_SPOTS of the same id (picture signs/painting.webp)
 *     HomeSpot.doors?: readonly string[]     in place of `placeId`: the games that stand there, 'calm/free-draw'
 *     interface HomeDoor extends HomeGame    a game of another place that stands on the map too
 *       placeId: string                      the place it belongs to: its star, level and sticker are that place's
 *       thing: Pt & { width; height }        the painted thing that opens it as well (centre and size, painting px);
 *                                            the easel's is its sheet
 *     HOME_DOORS: readonly HomeDoor[]        beside HOME_PLAYS; a door with no `node` of its own uses the sign's
 *   src/core/lantern/worldMap.ts
 *     sharpLimit(held: number): number       the most sharp tiles while this many normal ones are held
 *   src/core/lantern/paintedGround.ts        the new outlines say in `about` what they are (BLOCKED below)
 *   content/lines/lantern.json               'here.painting', with its clip in the Leda voice
 */

const WEST = -2;
const DOORS = ['calm/free-draw', 'calm/coloring', 'calm/dot-to-dot'];
const inWest = (p: Pt): boolean => tileAt(p).col === WEST;
const nodeIds = Object.keys(TRAIL_NODES) as TrailNode[];
const westNodes = (): TrailNode[] => nodeIds.filter((id) => inWest(TRAIL_NODES[id]));

const painting = () => {
  const spot = findSpot('painting');
  expect(spot, 'the Painting sign').toBeDefined();
  return spot!;
};
const doors = () => {
  expect(HOME_DOORS, 'HOME_DOORS').toBeDefined();
  // The orchard's own. The six of Word Beach are in openEast.test.ts (ow-18).
  const mine = HOME_DOORS.filter((d) => d.placeId === 'calm');
  expect(mine).toHaveLength(3);
  return mine;
};
/** The junction a door is played from. */
const doorNode = (d: (typeof HOME_DOORS)[number]): TrailNode => gameNode({ node: spotNode(painting()) } as HomePlay, d);
const westThing = (tap: 'spin' | 'swing') => {
  const thing = WORLD_THINGS.find((t) => t.tap === tap && inWest(t.area));
  expect(thing, `a thing in the west that answers with "${tap}"`).toBeDefined();
  return thing!;
};

/** Points about every 20 px along a line of points. */
const along = (line: readonly Pt[]): Pt[] =>
  line.slice(1).flatMap((b, i) => {
    const a = line[i]!;
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 20));
    return Array.from({ length: n + 1 }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }));
  });

describe('the land of the west can be walked (AC1)', () => {
  it.each([-1, 0, 1, 2])('a trail leads from the plaza onto tile -2,%i, with nothing to find first', (row) => {
    const here = westNodes().filter((id) => tileAt(TRAIL_NODES[id]).row === row);
    expect(here, `junctions on tile -2,${row}`).not.toEqual([]);
    for (const id of here) expect(trailBetween(HOME_START, id).at(-1), id).toBe(id);
  });

  it('the lake and the orchard are one walk, down over tile -2,0, not a way round through the land east of it', () => {
    const path = trailBetween(westThing('spin').node, spotNode(painting()));
    expect(path.length).toBeGreaterThan(1);
    const tiles = path.slice(1).map((id) => tileAt(TRAIL_NODES[id]));
    expect(tiles.filter((t) => t.col !== WEST)).toEqual([]);
    expect(tiles.map((t) => t.row)).toContain(0);
  });

  /** What is painted there and is no ground to walk on: the word its outline's `about` has, and how many outlines at least. */
  const BLOCKED: [string, RegExp, number][] = [
    ['mill', /\bmill\b/i, 1],
    ['river, on both sides of the bridge', /\briver\b/i, 2],
    ['frozen lake', /\blake\b/i, 1],
    ['boulders', /\bboulders?\b/i, 1],
    ['easel', /\beasel\b/i, 1],
    ['two tables', /\btables?\b/i, 2],
    ['desk', /\bdesk\b/i, 1],
    ['trunks of the orchard', /\btrunks?\b/i, 1],
    ['deck', /\bdeck\b/i, 1],
  ];
  // Listed is enough: paintedGround.test.ts keeps every trail and junction off every outline.
  it.each(BLOCKED)('the %s: ground no trail crosses', (_, word, least) => {
    const there = PAINTED_BLOCKERS.filter((b) => word.test(b.about) && b.outline.some(inWest));
    expect(there.length).toBeGreaterThanOrEqual(least);
  });

  it('the outline of the lake is where the lake is: round the spot where the guide spins', () => {
    const ice = westThing('spin').parts[0]!.at;
    const lake = PAINTED_BLOCKERS.filter((b: PaintedBlocker) => /\blake\b/i.test(b.about) && insideOutline(ice, b.outline));
    expect(lake.map((b) => b.id)).toHaveLength(1);
  });

  it('nobody is sent to stand on such ground: not for a game, not by a sign', () => {
    for (const [what, at] of [...doors().map((d) => [d.activityId, d.stand] as const), ['the sign', painting().sign] as const]) {
      expect(PAINTED_BLOCKERS.filter((b) => insideOutline(at, b.outline)).map((b) => b.id), what).toEqual([]);
    }
  });
});

describe('names (AC1)', () => {
  it('every junction, sign and game of the land before keeps its id, and a junction its place', () => {
    const lost = Object.entries(before.nodes as Record<string, number[]>).filter(([id, [x, y]]) => {
      const now = TRAIL_NODES[id as TrailNode] as Pt | undefined;
      return !now || Math.hypot(now.x - x!, now.y - y!) > 40;
    });
    expect(lost).toEqual([]);
    expect(HOME_SPOTS.map((s) => s.id)).toEqual(expect.arrayContaining(before.signs));
    expect(HOME_PLAYS.flatMap((p) => p.games.map((g) => `${p.placeId}/${g.activityId}`))).toEqual(expect.arrayContaining(before.games));
  });

  it('a junction of the west has a name no version before had, so an older version opens on the plaza', () => {
    expect(westNodes()).not.toEqual([]);
    for (const id of westNodes()) {
      expect(id).toMatch(/^[A-Za-z][A-Za-z0-9-]{0,31}$/); // what a saved place may be called (src/core/progress.ts)
      expect(Object.hasOwn(before.nodes, id), `${id} was a junction before`).toBe(false);
      expect(Object.hasOwn(release116.nodes, id), `${id} was a junction in 1.1.6`).toBe(false);
      expect(trailNode(id), id).toBe(id);
    }
  });
});

describe('the Painting sign (AC2)', () => {
  it('is an open-air sign: the three games stand there, and there is no room behind it', () => {
    const spot = painting();
    expect([...(spot.doors ?? [])].sort()).toEqual([...DOORS].sort());
    expect(spot.placeId).toBeUndefined();
    expect(spot.room).toBeFalsy();
    expect(signRooms(spot)).toEqual([]);
    expect(inWest(spot.sign), 'it stands in the west').toBe(true);
    expect(spotNode(spot)).toBe('painting');
  });

  it('says Painting, tells a grown-up what is learned, and has its picture', () => {
    const spot = painting();
    expect(spot.word).toBe('Painting');
    expect(signCaption(spot)).toBe('Painting');
    expect(signSkill(spot)).toBe('Drawing and painting');
    const asset = LANTERN_ASSETS.find((a) => a.key === signKey('painting'));
    expect(asset, 'the picture is loaded').toBeDefined();
    expect(existsSync(`public/assets/lantern/${asset!.file}`), asset!.file).toBe(true);
  });

  // ow-14: the three games live here only, so their stars are counted here and not at Cloud Meadow's sign.
  it('shows the stars of its three games, and none of Cloud Meadow\'s own', () => {
    expect(signStars(painting(), { isDone: () => true, starsIn: () => 10 }, { painted: true, locked: false })).toBe(3);
    expect(signStars(painting(), { isDone: (_w, a) => a === 'mazes' || a === 'coloring', starsIn: () => 2 }, { painted: true, locked: false })).toBe(1);
  });

  it('greets with a line of its own, in the recorded voice, and never asks "go in?"', () => {
    const line = LINES.get('lantern.here.painting');
    expect(line?.text).toBe('The painting orchard! Paint, color, or join the dots. Tap one!');
    expect(LINES.has('lantern.ask.painting')).toBe(false);
    const clip = textHash(line!.text);
    expect(withVoicePack(LINES, LEDA, 'x/').get('lantern.here.painting')?.audio).toBe(`x/${clip}.ogg`);
    expect(existsSync(`public/audio/voice/leda/${clip}.ogg`)).toBe(true);
  });
});

describe('the second doors (AC3)', () => {
  it('are three games of Cloud Meadow, the ones the sign names, each once', () => {
    expect(doors().map((d) => `${d.placeId}/${d.activityId}`).sort()).toEqual([...DOORS].sort());
  });

  // ow-14: the three live in the orchard only. They stay Cloud Meadow's by id, so nothing earned moves; today's path
  // and the sticker book show the Painting sign for them, and Cloud Meadow's for a child locked in (no map to walk).
  it('the three keep their ids under Cloud Meadow, which keeps its rooms; their sign is Painting for a child who can walk there', () => {
    const [meadow] = zonesOf(findWorld('calm')!);
    expect(meadow!.activities.map((a) => a.id)).toEqual(['coloring', 'free-draw', 'mazes', 'dot-to-dot', 'memory', 'jigsaw']);
    expect(playedAtHome('calm')).toBe(false);
    expect(spotFor('calm')?.id).toBe('calm');
    for (const key of DOORS) {
      expect(spotForActivity('calm', key.split('/')[1]!, { painted: true, locked: false })?.id, key).toBe('painting');
      expect(spotForActivity('calm', key.split('/')[1]!, { painted: true, locked: true })?.id, `${key}, locked in`).toBe('calm');
    }
  });

  it('each has its round picture', () => {
    for (const d of doors()) {
      const asset = LANTERN_ASSETS.find((a) => a.key === gameSignKey(d.activityId));
      expect(asset, d.activityId).toBeDefined();
      expect(existsSync(`public/assets/lantern/${asset!.file}`), asset!.file).toBe(true);
    }
    const keys = LANTERN_ASSETS.map((a) => a.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  const S = HOME_GAME_SIGN;
  const disc = (d: { at: Pt }): Box => ({ ...toScreen(d.at), width: S.touch, height: S.touch });
  const thing = (d: { thing: Pt & { width: number; height: number } }): Box => ({ ...toScreen(d.thing), width: d.thing.width * HOME_MAP.scale, height: d.thing.height * HOME_MAP.scale });

  it('the round sign and the painted thing are two touch areas, big enough for a finger, clear of all the others on the map', () => {
    const mine = doors().flatMap((d) => [[`sign of ${d.activityId}`, disc(d)], [`thing of ${d.activityId}`, thing(d)]] as [string, Box][]);
    for (const [i, [name, box]] of mine.entries()) {
      expect(Math.min(box.width, box.height), name).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      for (const [other, b] of [...mine.slice(i + 1), ...tappables()]) expect(overlaps(box, b), `${name} over ${other}`).toBe(false);
    }
  });

  it('the easel\'s sheet stays free: no round sign has its middle within 90 px of it', () => {
    const sheet = doors().find((d) => d.activityId === 'free-draw')!.thing;
    for (const d of doors()) {
      const dx = Math.max(0, Math.abs(d.at.x - sheet.x) - sheet.width / 2);
      const dy = Math.max(0, Math.abs(d.at.y - sheet.y) - sheet.height / 2);
      expect(Math.hypot(dx, dy), d.activityId).toBeGreaterThanOrEqual(90);
    }
  });

  it('from where the guide greets the child, all three round signs and things are on the screen, under the top bar', () => {
    const world = { left: WORLD_BOUNDS.x * HOME_MAP.scale, top: WORLD_BOUNDS.y * HOME_MAP.scale };
    const at = toScreen(TRAIL_NODES[spotNode(painting())]);
    const cam = { x: Math.max(world.left, at.x - GAME_WIDTH / 2), y: Math.max(world.top, at.y - GAME_HEIGHT / 2) };
    for (const d of doors()) {
      for (const [what, b] of [['sign', disc(d)], ['thing', { ...thing(d), width: MIN_TOUCH_TARGET, height: MIN_TOUCH_TARGET }]] as const) {
        expect(b.x - b.width / 2 - cam.x, `${d.activityId} ${what} left`).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width / 2 - cam.x, `${d.activityId} ${what} right`).toBeLessThanOrEqual(GAME_WIDTH);
        expect(b.y - b.height / 2 - cam.y, `${d.activityId} ${what} top`).toBeGreaterThanOrEqual(118);
        expect(b.y + b.height / 2 - cam.y, `${d.activityId} ${what} bottom`).toBeLessThanOrEqual(GAME_HEIGHT);
      }
    }
  });

  it('the guide plays from beside the sign, as at the Maker Barn, and wakes there next time', () => {
    for (const d of doors()) {
      const [stand, own] = [toScreen(d.stand), toScreen(d.at)];
      expect(inWest(d.at) && inWest(d.stand), d.activityId).toBe(true);
      expect(stand.y, `${d.activityId}: behind its sign`).toBeLessThanOrEqual(own.y - S.size / 2);
      expect(Math.hypot(stand.x - own.x, stand.y - own.y), d.activityId).toBeLessThanOrEqual(170);
      expect(restNode(d.stand), d.activityId).toBe(doorNode(d));
      expect(TRAIL_EDGES.some((e) => e.includes(doorNode(d))), d.activityId).toBe(true);
    }
  });
});

describe('the picture map (AC5)', () => {
  it('has the Painting pin, west of the book house\'s', () => {
    expect(SIGN_PINS.painting).toBeDefined();
    expect(SIGN_PINS.painting!.x).toBeLessThan(SIGN_PINS.sounds!.x);
  });

  it('writes a name 15 px high or more on a 1024 x 768 tablet', () => {
    expect(MAP_SHEET.caption.font * Math.min(1024 / GAME_WIDTH, 768 / GAME_HEIGHT)).toBeGreaterThanOrEqual(15);
  });
});

describe('memory (AC6)', () => {
  /** A sharp tile is twice the size each way: four normal ones once decoded. The most held before the west: 12 and 4 sharp. */
  const SHARP = 4;
  const BEFORE = 12 + 4 * SHARP;

  it('up to twelve normal tiles, four sharp ones; above that three', () => {
    for (let held = 1; held <= 16; held++) expect(sharpLimit(held), `${held} held`).toBe(held <= 12 ? 4 : 3);
    // The picture map's sheets count (ow-16): with nine tiles held, one sheet leaves room for four sharp ones, two do not.
    expect([1, 2].map((sheets) => sharpLimit(9 + sheets * MAP_SHEET_TILES))).toEqual([4, 3]);
  });

  it('over every trail there and back at most 16 normal tiles are held, and never more in all than before the west', () => {
    const [w, h] = [GAME_WIDTH / HOME_MAP.scale, GAME_HEIGHT / HOME_MAP.scale];
    const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
    const B = WORLD_BOUNDS;
    const shown = new Set<string>([HOME_TILE_ID]);
    const west = new Set<string>();
    let most = 0;
    let inAll = 0;
    const stand = (at: Pt): void => {
      const plan = tilePlan(at, shown);
      for (const t of plan.load) shown.add(t.id);
      // Counted before anything is let go: both are in memory for a moment.
      const held = shown.size;
      // The camera keeps the guide in the middle, but shows nothing past the open land. A sharp tile is kept until it is 120 px out of view.
      const view = { x: clamp(at.x - w / 2, B.x, B.x + B.width - w), y: clamp(at.y - h / 2, B.y, B.y + B.height - h), width: w, height: h };
      const sharp = Math.min(tilesTouching(view, 120).length, sharpLimit(held));
      most = Math.max(most, held);
      inAll = Math.max(inAll, held + sharp * SHARP);
      for (const id of plan.drop) shown.delete(id);
      for (const id of shown) if (id.startsWith('c-2')) west.add(id);
    };
    for (const id of nodeIds) {
      const there = trailBetween(HOME_START, id).map((n) => TRAIL_NODES[n] as Pt);
      if (there.length < 2) continue;
      for (const at of [...along(there), ...along([...there].reverse())]) stand(at);
    }
    expect([...west].sort()).toEqual(['c-2r-1', 'c-2r0', 'c-2r1', 'c-2r2']);
    expect(most).toBeLessThanOrEqual(16);
    expect(inAll).toBeLessThanOrEqual(BEFORE);
  });

  it('the map asks this rule how many it may hold', () => {
    expect(readFileSync('src/scenes/lantern/HomeScene.ts', 'utf8')).toMatch(/\bsharpLimit\(/);
  });
});

describe('things that answer a touch (AC8)', () => {
  it('the frozen lake spins the guide and the lantern on the deck swings, each seen from a junction of the west', () => {
    for (const tap of ['spin', 'swing'] as const) {
      const thing = westThing(tap);
      expect(tileAt(thing.area).row, thing.id).toBe(-1);
      expect(inWest(TRAIL_NODES[thing.node]), thing.id).toBe(true);
    }
  });

  it('the guide can stand where he spins: not above the highest line he may walk on', () => {
    // WALK_BOUNDS.minY in HomeScene.ts: 0.22 of a tile below the north edge of the land.
    const highest = WORLD_BOUNDS.y + HOME_MAP.image.height * 0.22;
    for (const part of westThing('spin').parts) expect(part.at.y, part.id).toBeGreaterThanOrEqual(highest);
  });
});

describe('the far towns (AC9)', () => {
  it.each(['greece', 'italy'])('%s keeps one free tile from the open land, and its middle', (id) => {
    const town = CULTURAL_TOWNS.find((t) => t.id === id)!;
    expect(OPEN_BLOCK.cols[0]).toBe(WEST);
    expect(tileBlocksGap(town.boundary, OPEN_BLOCK)).toBeGreaterThanOrEqual(1);
    const cell = tileAt(town.anchor);
    expect(inBlock(town.boundary, cell.col, cell.row)).toBe(true);
    expect(cell.col).toBe(-4);
  });
});
