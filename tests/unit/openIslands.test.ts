import { existsSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import LEDA from '../../content/voice/leda.json';
import { LINES } from '../../src/content';
import { critterSpots } from '../../src/core/activities/finds/everywhere';
import { gameSignKey, LANTERN_ASSETS, signKey } from '../../src/core/lantern/assets';
import { CULTURAL_TOWNS, tileBlocksGap } from '../../src/core/lantern/culturalTowns';
import { toSegment } from '../../src/core/lantern/devMapOps';
import { doorSpot, findSpot, gameNode, HOME_DOORS, HOME_GAME_SIGN, HOME_MAP, HOME_PLAYS, HOME_SPOTS, HOME_START, livesAtDoor, restNode, SPOT_CRITTERS, spotFor, spotNode, toScreen, TRAIL_EDGES, TRAIL_NODES, trailBetween, trailNode, type HomePlay, type Pt, type TrailNode, type Visitor } from '../../src/core/lantern/homeMap';
import { ISLAND_HOUSES, LEMON_TREES, ROWING_BOATS } from '../../src/core/lantern/islandThings';
import { PIER_THINGS } from '../../src/core/lantern/islandPaint';
import { insideOutline, PAINTED_BLOCKERS } from '../../src/core/lantern/paintedGround';
import { movedOut, placeGames, roomGames, signActivities, signDoors, signRooms, signSkill, signStars, spotForActivity } from '../../src/core/lantern/signRooms';
import { inBlock, OPEN_BLOCK } from '../../src/core/lantern/tileBlocks';
import { blockCells, HOME_TILE_ID, sharpLimit, tileAt, tileId, tilePlan, tilesTouching, WORLD_BOUNDS } from '../../src/core/lantern/worldMap';
import { pickAt, WORLD_THINGS } from '../../src/core/lantern/worldThings';
import { GAME_HEIGHT, GAME_WIDTH, MIN_TOUCH_TARGET } from '../../src/core/layout';
import { archway, Navigator, type Place } from '../../src/core/navigation';
import { textHash, withVoicePack } from '../../src/core/voicePack';
import { allActivities, findWorld, SceneKey, WORLDS, zonesOf } from '../../src/core/worlds';
import { SKILL_LABEL } from '../../src/scenes/skillLabel';
import before from './homeMap-before-islands.json' with { type: 'json' };
import { overlaps, tappables, type Box } from './homeMapBoxes';

/*
 * The islands open (ow-22, .pHive/epics/open-world/docs/islands-design.md): three more columns of tiles with the white
 * houses, the pier, the stage, two islands and the hamlet, and one trail that goes round the bay. The five games of the
 * room Number Pier move to a real pier. The size of the block is in openSouth.test.ts and worldMap.test.ts, the joins of
 * the paint in tools/lantern/world/test_west_joins.py, the pins and stops of the picture map in mapSlide.test.ts and
 * mapStops.test.ts, and what needs a browser in tests/e2e/open-islands.spec.ts.
 */

const WALKS: Visitor = { painted: true, locked: false };
const LOCKED: Visitor = { painted: true, locked: true };
const FLAT: Visitor = { painted: false, locked: false };
const FIVE = ['hungry-fish', 'missing-number', 'number-line', 'order-numbers', 'skip-count'];
/** Tiles to look at only: the open sea in the bay, and the far water in the south. */
const SEA = ['5,1', '5,2', '6,2'];

const numbers = findWorld('numbers')!;
const room = zonesOf(numbers).find((z) => z.id === 'number-pier')!;
const roomAt = zonesOf(numbers).indexOf(room);
const ids = (list: readonly { id: string }[]): string[] => list.map((a) => a.id);
const onIslands = (p: Pt): boolean => tileAt(p).col >= 4;
const nodeIds = Object.keys(TRAIL_NODES) as TrailNode[];
const newNodes = nodeIds.filter((id) => !Object.hasOwn(before.nodes, id));
const doors = HOME_DOORS.filter((d) => d.placeId === 'numbers');
const sign = findSpot('pier')!;
const nodeOf = (d: (typeof doors)[number]): TrailNode => gameNode({ node: spotNode(sign) } as HomePlay, d);
const S = HOME_GAME_SIGN;
const disc = (d: { at: Pt }): Box => ({ ...toScreen(d.at), width: S.touch, height: S.touch });

describe('the land of the islands can be walked (AC1)', () => {
  it.each(blockCells({ cols: [4, 6], rows: [-1, 2] }).map((c) => [c.col, c.row]))('a trail leads from the plaza onto tile %i,%i, with nothing to find first, but on the open sea', (col, row) => {
    const here = nodeIds.filter((id) => tileAt(TRAIL_NODES[id]).col === col && tileAt(TRAIL_NODES[id]).row === row);
    if (SEA.includes(`${col},${row}`)) return expect(here).toEqual([]);
    expect(here, `junctions on tile ${col},${row}`).not.toEqual([]);
    for (const id of here) expect(trailBetween(HOME_START, id).at(-1), id).toBe(id);
  });

  it('the trail goes round the bay: with any one stretch of it closed every stop is still reached', () => {
    const stops: TrailNode[] = ['pier', 'stage', 'skipStones', 'islandOne', 'islandHouses', 'islandTwo', 'islandWest', 'hamlet', 'bayRocks', 'bay'];
    const open = (shut: number): Set<string> => {
      const seen = new Set<string>([HOME_START]);
      const todo: string[] = [HOME_START];
      while (todo.length) {
        const at = todo.pop()!;
        TRAIL_EDGES.forEach(([a, b], i) => {
          if (i === shut || (a !== at && b !== at)) return;
          const to = a === at ? b : a;
          if (seen.has(to)) return;
          todo.push(to);
          seen.add(to);
        });
      }
      return seen;
    };
    // The walk from the pier over the islands to the bay and back along the hill.
    const round = [['pier', 'islandOne'], ['islandOne', 'islandHouses'], ['islandHouses', 'islandTwo'], ['islandTwo', 'islandWest'], ['islandWest', 'hamlet'], ['hamlet', 'bay']] as const;
    for (const [a, b] of round) {
      const walk = trailBetween(a, b);
      const mid = Math.floor(walk.length / 2);
      const shut = TRAIL_EDGES.findIndex(([x, y]) => (x === walk[mid - 1] && y === walk[mid]) || (y === walk[mid - 1] && x === walk[mid]));
      expect(shut, `${a} to ${b}`).toBeGreaterThanOrEqual(0);
      const seen = open(shut);
      expect(stops.filter((id) => !seen.has(id)), `with the trail cut between ${walk[mid - 1]} and ${walk[mid]}`).toEqual([]);
    }
  });

  it.each(['the sea', 'rocks', 'stage', 'olive', 'lemon', 'house'])('%s: ground no trail crosses', (word) => {
    // Listed is enough: paintedGround.test.ts keeps every trail and junction off every outline.
    expect(PAINTED_BLOCKERS.filter((b) => new RegExp(word, 'i').test(b.about) && b.outline.some(onIslands))).not.toEqual([]);
  });

  it('every junction, sign and game of the land before keeps its id, and a junction its place', () => {
    const lost = Object.entries(before.nodes as Record<string, number[]>).filter(([id, [x, y]]) => {
      const now = TRAIL_NODES[id as TrailNode] as Pt | undefined;
      return !now || Math.hypot(now.x - x!, now.y - y!) > 40;
    });
    expect(lost).toEqual([]);
    expect(HOME_SPOTS.map((s) => s.id)).toEqual(expect.arrayContaining(before.signs));
    expect([...HOME_PLAYS.flatMap((p) => p.games.map((g) => `${p.placeId}/${g.activityId}`)), ...HOME_DOORS.map((d) => `${d.placeId}/${d.activityId}`)]).toEqual(expect.arrayContaining(before.games));
  });

  it('a junction of the islands has a name no version before had, so an older version opens on the plaza', () => {
    expect(newNodes.length).toBeGreaterThan(50);
    expect(nodeIds.filter((id) => onIslands(TRAIL_NODES[id]) && !newNodes.includes(id))).toEqual([]);
    for (const id of newNodes) {
      expect(id).toMatch(/^[A-Za-z][A-Za-z0-9-]{0,31}$/);
      expect(trailNode(id), id).toBe(id);
    }
  });
});

describe('the sign and the doors of Number Pier (AC2, AC5)', () => {
  it('is an open-air sign: the five games of the room stand there, and there is no room behind it', () => {
    expect(sign.placeId).toBeUndefined();
    expect(signRooms(sign)).toEqual([]);
    expect(ids(signDoors(sign).map((d) => d.game)).sort()).toEqual(FIVE);
    expect(ids(room.activities).sort()).toEqual(FIVE);
    for (const d of doors) expect(doorSpot(d)?.id).toBe('pier');
  });

  it('has its picture and its greeting in the recorded voice, and never asks "go in?"', () => {
    expect(signSkill(sign)).toBe('Number order and counting on');
    const asset = LANTERN_ASSETS.find((a) => a.key === signKey('pier'));
    expect(existsSync(`public/assets/lantern/${asset!.file}`)).toBe(true);
    const line = LINES.get('lantern.here.pier');
    expect(line?.text).toBe('This is Number Pier! The planks, buoys and stones all have numbers.');
    expect(LINES.has('lantern.ask.pier')).toBe(false);
    const clip = textHash(line!.text);
    expect(withVoicePack(LINES, LEDA, 'x/').get('lantern.here.pier')?.audio).toBe(`x/${clip}.ogg`);
    expect(existsSync(`public/audio/voice/leda/${clip}.ogg`)).toBe(true);
  });

  it('each game has its round picture and its painted thing', () => {
    expect(Object.keys(PIER_THINGS).sort()).toEqual(FIVE);
    for (const d of doors) {
      const asset = LANTERN_ASSETS.find((a) => a.key === gameSignKey(d.activityId));
      expect(asset, d.activityId).toBeDefined();
      expect(existsSync(`public/assets/lantern/${asset!.file}`), asset!.file).toBe(true);
      expect(d.thing.outline, d.activityId).toEqual(PIER_THINGS[d.activityId as keyof typeof PIER_THINGS]);
    }
  });

  it('the round signs stand 180 px apart on the screen or more, each big enough for a finger and off everything else', () => {
    expect(S.touch).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    for (const [i, a] of doors.entries()) {
      for (const b of doors.slice(i + 1)) expect(Math.hypot(toScreen(a.at).x - toScreen(b.at).x, toScreen(a.at).y - toScreen(b.at).y), `${a.activityId} and ${b.activityId}`).toBeGreaterThanOrEqual(180);
      for (const [name, box] of tappables().filter(([n]) => !n.startsWith('thing '))) expect(overlaps(disc(a), box), `${a.activityId} over ${name}`).toBe(false);
    }
  });

  it('the round sign nearest to a thing is its own, and no round sign lies on a thing\'s middle', () => {
    for (const d of doors) {
      const from = (o: { at: Pt }): number => Math.hypot(o.at.x - d.thing.x, o.at.y - d.thing.y);
      expect([...doors].sort((a, b) => from(a) - from(b))[0]!.activityId).toBe(d.activityId);
      for (const o of doors) expect(Math.hypot(toScreen(o.at).x - toScreen(d.thing).x, toScreen(o.at).y - toScreen(d.thing).y), `${o.activityId}'s sign on ${d.activityId}`).toBeGreaterThan(S.touch / 2);
    }
  });

  it('the guide plays beside the sign, off everything painted, and wakes at the sign next time', () => {
    for (const d of doors) {
      expect(PAINTED_BLOCKERS.filter((b) => insideOutline(d.stand, b.outline)).map((b) => b.id), d.activityId).toEqual([]);
      const [stand, own] = [toScreen(d.stand), toScreen(d.at)];
      expect(Math.hypot(stand.x - own.x, stand.y - own.y), d.activityId).toBeLessThanOrEqual(170);
      expect(TRAIL_EDGES.some((e) => e.includes(nodeOf(d))), d.activityId).toBe(true);
      expect(trailBetween(HOME_START, restNode(d.stand)).length, d.activityId).toBeGreaterThan(1);
    }
  });

  it('from the junction a game is played at, its round sign is on the screen under the top bar', () => {
    for (const d of doors) {
      const at = toScreen(TRAIL_NODES[nodeOf(d)]);
      const cam = { x: at.x - GAME_WIDTH / 2, y: at.y - GAME_HEIGHT / 2 };
      const b = disc(d);
      expect(b.x - b.width / 2 - cam.x, `${d.activityId} left`).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width / 2 - cam.x, `${d.activityId} right`).toBeLessThanOrEqual(GAME_WIDTH);
      expect(b.y - b.height / 2 - cam.y, `${d.activityId} top`).toBeGreaterThanOrEqual(118);
      expect(b.y + b.height / 2 - cam.y, `${d.activityId} bottom`).toBeLessThanOrEqual(GAME_HEIGHT);
    }
  });
});

describe('a sign of the pier seen from the next junctions (ow-24)', () => {
  /** The buttons of the top bar, on the screen: the book and the map, the lock and the sound. */
  const BUTTONS = [{ x: 0, y: 0, width: 275, height: 128 }, { x: 960, y: 0, width: 220, height: 118 }];
  it('is never under a button of the top bar', () => {
    for (const node of ['stage', 'pier', 'skipStones'] as const) {
      const at = toScreen(TRAIL_NODES[node]);
      for (const d of doors) {
        const b = disc(d);
        const box = { x: b.x - b.width / 2 - at.x + GAME_WIDTH / 2, y: b.y - b.height / 2 - at.y + GAME_HEIGHT / 2, width: b.width, height: b.height };
        for (const k of BUTTONS) expect(box.x < k.x + k.width && box.x + box.width > k.x && box.y < k.y + k.height && box.y + box.height > k.y, `${d.activityId} from ${node}`).toBe(false);
      }
    }
  });
});

describe('the one rule: the room Number Pier has moved out for a child who walks (AC3)', () => {
  it('for a child who can walk there; not for one locked in, nor in the flat look', () => {
    for (const id of FIVE) {
      expect(livesAtDoor('numbers', id, WALKS)?.activityId, id).toBe(id);
      for (const who of [LOCKED, FLAT]) expect(livesAtDoor('numbers', id, who), id).toBeUndefined();
    }
    expect(movedOut('numbers', room, WALKS)?.id).toBe('pier');
    for (const who of [LOCKED, FLAT]) {
      expect(movedOut('numbers', room, who)).toBeUndefined();
      expect(ids(roomGames('numbers', room, who))).toEqual(ids(room.activities));
    }
  });

  it('only Picture Pond and Number Pier have moved out', () => {
    const out = WORLDS.flatMap((w) => zonesOf(w).filter((z) => movedOut(w.id, z, WALKS)).map((z) => `${w.id}/${z.id}`));
    expect(out.sort()).toEqual(['letters/picture-pond', 'numbers/number-pier']);
  });

  it('the farm shop leads to the Shape Shop alone and says Shapes, and a locked child still walks on to Number Pier', () => {
    const shop = findSpot('shapes')!;
    expect(signSkill(shop)).toBe('Shapes');
    expect(ids(signRooms(shop))).toEqual(['shape-shop']);
    expect(ids(signRooms(shop, LOCKED)).sort()).toEqual(['number-pier', 'shape-shop']);
    const shopAt = zonesOf(numbers).findIndex((z) => z.id === 'shape-shop');
    const towards = shopAt > roomAt ? 'back' : 'next';
    expect(archway('numbers', shopAt, towards, null)).toEqual({ to: 'map', sign: 'shapes' });
    expect(archway('numbers', shopAt, towards, { kind: 'world', worldId: 'numbers' })).toEqual({ to: 'room', zone: roomAt });
    expect(archway('numbers', shopAt, towards, null, false)).toEqual({ to: 'room', zone: roomAt });
  });

  it('each star is counted once: at the sign a child finds the game', () => {
    const all = { isDone: () => true, starsIn: () => allActivities(numbers).length };
    expect(signStars(sign, all, WALKS)).toBe(5);
    const mine = HOME_SPOTS.filter((s) => s.placeId === 'numbers');
    for (const s of mine) expect(signStars(s, all, WALKS), s.id).toBe(signActivities(s, WALKS).length);
    expect(mine.reduce((n, s) => n + signStars(s, all, WALKS), 0) + 5).toBe(allActivities(numbers).length);
    expect(placeGames(numbers, WALKS).some((a) => FIVE.includes(a.id))).toBe(false);
    expect(placeGames(numbers, LOCKED)).toEqual(allActivities(numbers));
  });
});

describe('every way to one of the five leads to the pier (AC4)', () => {
  const nav = (who: Visitor): { n: Navigator; started: Place[] } => {
    const started: Place[] = [];
    const n = new Navigator((p) => started.push(p), undefined, (w, a) => livesAtDoor(w, a, who) !== undefined);
    n.enterWorld('letters');
    n.arrived();
    started.length = 0;
    return { n, started };
  };

  it('today\'s path, the sticker book and the big map show the sign of the pier; a locked child\'s room is the farm shop\'s', () => {
    for (const id of FIVE) {
      expect(spotForActivity('numbers', id, WALKS)?.id, id).toBe('pier');
      expect(spotForActivity('numbers', id, LOCKED)?.id, id).toBe(spotFor('numbers', 'number-pier')!.id);
    }
  });

  it('a game asked for from a room opens over the map at the pier; for a locked child in the room', () => {
    for (const id of FIVE) {
      const a = nav(WALKS);
      expect(a.n.openActivity('numbers', id, true), id).toBe(true);
      expect(a.started).toEqual([{ scene: SceneKey.Hub, at: 'pier', openActivity: { worldId: 'numbers', activityId: id } }]);
      const b = nav(LOCKED);
      expect(b.n.openActivity('numbers', id), id).toBe(true);
      expect(b.started).toEqual([{ scene: SceneKey.World, worldId: 'numbers', zone: roomAt, open: id }]);
    }
  });

  it('the critter of the room is the same find, on the sand by the pier', () => {
    const c = SPOT_CRITTERS.find((x) => x.id === 'critter-numbers-number-pier')!;
    expect(critterSpots(WORLDS).map((x) => x.id)).toContain(c.id);
    expect(tileAt(c.at)).toEqual({ col: 4, row: 1 });
    expect(c.node && Math.hypot(TRAIL_NODES[c.node].x - c.at.x, TRAIL_NODES[c.node].y - c.at.y)).toBeLessThan(200);
    expect(PAINTED_BLOCKERS.filter((b) => insideOutline(c.at, b.outline))).toEqual([]);
  });
});

describe('houses, boats and lemons answer a tap (AC6)', () => {
  it('each window lights along its own painted glass, inside its house, and the nearest one to the finger first', () => {
    expect(ISLAND_HOUSES).toHaveLength(13);
    for (const t of ISLAND_HOUSES) {
      expect(t.tap, t.id).toBe('knock');
      expect(WORLD_THINGS).toContain(t);
      for (const part of t.parts) {
        expect(part.pane!.length, `${t.id}/${part.id}`).toBeGreaterThanOrEqual(4);
        for (const p of part.pane!) expect(insideOutline(p, t.outline!), `${t.id}/${part.id} ${p.x},${p.y}`).toBe(true);
        expect(insideOutline(part.at, part.pane!), `${t.id}/${part.id}`).toBe(true);
        expect(pickAt(t, part.at, new Set())?.id).toBe(part.id);
      }
      expect(pickAt(t, t.parts[0]!.at, new Set(t.parts.map((p) => p.id)))).toBeUndefined();
    }
  });

  it('a boat splashes on the water beside it, not on its deck', () => {
    expect(ROWING_BOATS.map((t) => t.id)).toEqual(['boat-pier', 'boat-south', 'boat-east', 'boat-north']);
    for (const t of ROWING_BOATS) {
      expect(t.tap).toBe('splash');
      for (const part of t.parts) {
        const edge = Math.min(...t.outline!.map((p, i) => toSegment(part.at, p, t.outline![(i + 1) % t.outline!.length]!).d));
        expect(!insideOutline(part.at, t.outline!) || edge < 14, `${t.id}/${part.id} (${Math.round(edge)} px from the side)`).toBe(true);
      }
    }
  });

  it('each lemon painted on a tree that answers is picked itself: a tap on one left out would take its neighbour off (ow-24)', async () => {
    const { data, info } = await sharp('public/assets/lantern/worlds/tiles/c4r2.webp').removeAlpha().raw().toBuffer({ resolveWithObject: true });
    const [x0, y0] = [4 * info.width, 2 * info.height];
    const yellow = (x: number, y: number): boolean => {
      const i = ((y - y0) * info.width + x - x0) * 3;
      const [r, g, b] = [data[i]!, data[i + 1]!, data[i + 2]!];
      return r > 165 && b < r * 0.31 && (g - b) / (r - b) > 0.52 && (g - b) / (r - b) < 0.92;
    };
    const near = [-4, -2, 0, 2, 4];
    let seen = 0;
    for (const t of LEMON_TREES) {
      const { x, y, width, height } = t.area;
      for (let py = Math.ceil(y - height / 2); py <= y + height / 2; py += 2) {
        for (let px = Math.ceil(x - width / 2); px <= x + width / 2; px += 2) {
          if (px < x0 + 4 || py < y0 + 4 || py > y0 + info.height - 5 || !insideOutline({ x: px, y: py }, t.outline!)) continue;
          // Beyond the side of the screen nobody sees it.
          if (Math.abs(toScreen({ x: px, y: py }).x - toScreen(TRAIL_NODES[t.node]).x) > GAME_WIDTH / 2 - 20) continue;
          if (!near.every((dx) => near.every((dy) => yellow(px + dx, py + dy)))) continue;
          seen++;
          const hit = LEMON_TREES.flatMap((o) => o.parts).some((p) => Math.hypot(p.at.x - px, p.at.y - py) < p.r + 2);
          expect(hit, `${t.id}: a lemon at ${px}, ${py}`).toBe(true);
        }
      }
    }
    expect(seen, 'the lemons are found in the painting').toBeGreaterThan(LEMON_TREES.flatMap((t) => t.parts).length * 5);
  });

  it('each lemon that is picked leaves clean leaves: the patch it is mended with lies on no lemon', () => {
    const all = LEMON_TREES.flatMap((t) => t.parts);
    expect(all.length).toBeGreaterThanOrEqual(8);
    for (const t of LEMON_TREES) {
      for (const part of t.parts) {
        const from = { x: part.at.x + part.mend!.clean.x, y: part.at.y + part.mend!.clean.y };
        for (const o of all) expect(Math.hypot(o.at.x - from.x, o.at.y - from.y), `${t.id}/${part.id} mended from ${Math.round(from.x)},${Math.round(from.y)}`).toBeGreaterThan(part.r + o.r);
      }
    }
  });
});

describe('memory (AC8)', () => {
  it('over every trail there and back at most 16 normal tiles are held, at most three sharp ones above twelve, and the islands\' twelve are all seen', () => {
    const [w, h] = [GAME_WIDTH / HOME_MAP.scale, GAME_HEIGHT / HOME_MAP.scale];
    const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi);
    const B = WORLD_BOUNDS;
    const along = (line: readonly Pt[]): Pt[] =>
      line.slice(1).flatMap((b, i) => {
        const a = line[i]!;
        const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 20));
        return Array.from({ length: n + 1 }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }));
      });
    const shown = new Set<string>([HOME_TILE_ID]);
    const seen = new Set<string>();
    let most = 0;
    let inAll = 0;
    const stand = (at: Pt): void => {
      const plan = tilePlan(at, shown);
      for (const t of plan.load) shown.add(t.id);
      const held = shown.size;
      const view = { x: clamp(at.x - w / 2, B.x, B.x + B.width - w), y: clamp(at.y - h / 2, B.y, B.y + B.height - h), width: w, height: h };
      most = Math.max(most, held);
      inAll = Math.max(inAll, held + 4 * Math.min(tilesTouching(view, 120).length, sharpLimit(held)));
      for (const id of plan.drop) shown.delete(id);
      for (const id of shown) seen.add(id);
    };
    for (const id of nodeIds) {
      const there = trailBetween(HOME_START, id).map((n) => TRAIL_NODES[n] as Pt);
      if (there.length < 2) continue;
      for (const at of [...along(there), ...along([...there].reverse())]) stand(at);
    }
    expect(blockCells({ cols: [4, 6], rows: [-1, 2] }).map((c) => tileId(c.col, c.row)).filter((id) => !seen.has(id))).toEqual([]);
    expect(most).toBeLessThanOrEqual(16);
    expect(inAll).toBeLessThanOrEqual(12 + 4 * 4);
  });
});

describe('the far towns (AC9)', () => {
  it.each(CULTURAL_TOWNS.map((t) => t.id))('%s keeps one clear tile from the open land, and its way out starts on it', (id) => {
    const town = CULTURAL_TOWNS.find((t) => t.id === id)!;
    expect(tileBlocksGap(town.boundary, OPEN_BLOCK)).toBeGreaterThanOrEqual(1);
    const cell = tileAt(town.launchGate);
    expect(inBlock(OPEN_BLOCK, cell.col, cell.row)).toBe(true);
  });
});

describe('what is written about the limits (AC10)', () => {
  it('the limit of the install is the founder\'s, and as it was', () => {
    expect(readFileSync('scripts/budget.mjs', 'utf8')).toMatch(/maxBytes:\s*55\s*\*/);
  });
});

describe('the label of Number Pier with the words on signs', () => {
  it('stands clear of the round signs, of their labels and of the guide, however wide the tablet’s font draws them', () => {
    // Two lines of words, each twice as high as its letters, in the widest box. Labels closer than 8 px are moved apart.
    const largest = (k: 'place' | 'homeGame', at: Pt): Box => {
      const box = { width: SKILL_LABEL[k].wrap + 2 * SKILL_LABEL[k].padX, height: 4 * SKILL_LABEL[k].font + 2 * SKILL_LABEL[k].padY };
      return { x: at.x, y: at.y + box.height / 2, ...box };
    };
    const guide = (at: Pt): Box => ({ x: toScreen(at).x, y: toScreen(at).y - 70, width: 110, height: 150 });
    expect(sign.labelUnder).toBe(true);
    const foot = toScreen(sign.sign);
    const label = largest('place', { x: foot.x, y: foot.y + 12 });
    const near = { ...label, width: label.width + 16, height: label.height + 16 };
    for (const d of doors) {
      expect(overlaps(near, disc(d)), d.activityId).toBe(false);
      expect(overlaps(near, largest('homeGame', { x: toScreen(d.at).x, y: toScreen(d.at).y + S.size / 2 + 6 })), `label of ${d.activityId}`).toBe(false);
      expect(overlaps(label, guide(d.stand)), `the guide at ${d.activityId}`).toBe(false);
    }
    expect(overlaps(label, guide(TRAIL_NODES[spotNode(sign)])), 'the guide as he greets').toBe(false);
  });
});
