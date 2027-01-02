import { Progress } from '../../src/core/progress';
import { WHO_RING, WHO_ROOM } from '../../src/core/whoLayout';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MAP_ARROW_ART } from '../../src/core/lantern/mapArrows';
import { critterKey, LANTERN_ASSETS, PAINTED_CRITTERS, PLACE_ASSETS, WORLD_TILE_ASSETS } from '../../src/core/lantern/assets';
import { CRITTERS } from '../../src/core/activities/finds/everywhere';
import { CORE_BLOCK, tilesOutside } from '../../src/core/lantern/tileBlocks';
import { mapSheets } from '../../src/core/lantern/mapStops';
import { blockTiles, findTile, largeTile, OPEN_BLOCK, PAINTED_BLOCK, tileAt, worldScreenBounds } from '../../src/core/lantern/worldMap';
import { ALL_HIDDEN, critterStop, gameNode, HOME_CARD, HOME_GAME_SIGN, HOME_HOUSES, HOME_MAP, HOME_MAP_WIDTH, HOME_PLAYS, HOME_SPOTS, HOME_START, nearestNode, nearestTrailPoint, placeCard, playedAtHome, restNode, spotFor, spotNode, toScreen, TRAIL_EDGES, TRAIL_NODES, trailBetween, trailNode, walkTo, type TrailNode } from '../../src/core/lantern/homeMap';
import { allActivities, findWorld, zonesOf } from '../../src/core/worlds';
import { DEFAULT_LOOK, OLD_LOOK_KEY, parseLook, resolveLook } from '../../src/core/look';
import { GAME_HEIGHT, GAME_WIDTH, MIN_TOUCH_TARGET } from '../../src/core/layout';
import { findPlace, isOpen, PLACES } from '../../src/core/places';

import { LINES } from '../../src/content';
import { STICKER_PLAY_ASSETS } from '../../src/core/stickerPlay';

const ROOT = 'public/assets/lantern';

function memoryStore(start: Record<string, string> = {}) {
  const data = new Map(Object.entries(start));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    data,
  };
}

describe('the look', () => {
  it('is lantern unless asked', () => {
    expect(DEFAULT_LOOK).toBe('lantern');
    expect(resolveLook('', memoryStore())).toBe('lantern');
    expect(resolveLook('?look=sparkly', memoryStore())).toBe('lantern');
    expect(parseLook('lantern')).toBe('lantern');
  });

  it('the address bar decides one launch and nothing is remembered', () => {
    const store = memoryStore();
    expect(resolveLook('?look=classic', store)).toBe('classic');
    expect(store.data.size).toBe(0);
    expect(resolveLook('', store)).toBe('lantern');
  });

  it('a device an earlier build left in the flat look comes back to the painted one', () => {
    const store = memoryStore({ [OLD_LOOK_KEY]: 'classic' });
    expect(resolveLook('', store)).toBe('lantern');
    expect(store.data.has(OLD_LOOK_KEY)).toBe(false);
  });

  it('the specs can pin the flat screens for one page, and the address bar still wins', () => {
    const store = memoryStore();
    expect(resolveLook('', store, 'classic')).toBe('classic');
    expect(resolveLook('?look=lantern', store, 'classic')).toBe('lantern');
    expect(resolveLook('', store, 'sparkly')).toBe('lantern');
    expect(resolveLook('', store, 42)).toBe('lantern');
    expect(store.data.size).toBe(0);
  });

  it('survives a store that throws', () => {
    const broken = {
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(resolveLook('', broken)).toBe('lantern');
    expect(resolveLook('?look=classic', broken)).toBe('classic');
    expect(resolveLook('?look=lantern', null)).toBe('lantern');
  });
});

describe('home base map', () => {
  const nodes = Object.keys(TRAIL_NODES) as TrailNode[];

  it('has a sign for every place in the app, under the same ids', () => {
    for (const place of PLACES) expect(spotFor(place.id), `no sign for ${place.id}`).toBeDefined();
    const ids = HOME_SPOTS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('every sign on the map leads to an open place, a room, or games that stand beside it (no coming-soon paths, PANT-2163)', () => {
    for (const spot of HOME_SPOTS) {
      if (spot.room) continue;
      if (spot.doors) {
        // An open-air sign (ow-10): its games are of open places, and it says where they are.
        expect(spot.doors, spot.id).not.toEqual([]);
        for (const key of spot.doors) {
          const place = findPlace(key.split('/')[0]!);
          expect(place && isOpen(place), `${key} at ${spot.id} is not open`).toBe(true);
        }
        expect(LINES.has(`lantern.here.${spot.id}`), `lantern.here.${spot.id}`).toBe(true);
        continue;
      }
      expect(spot.placeId, `${spot.id} has no place behind it`).toBeDefined();
      const place = findPlace(spot.placeId!);
      expect(place && isOpen(place), `${spot.id} is not open`).toBe(true);
    }
  });

  it('every sign and junction is inside a tile, and signs are a full tap apart', () => {
    for (const p of [...nodes.map((n) => TRAIL_NODES[n]), ...HOME_SPOTS.map((s) => s.sign)]) {
      const cell = tileAt(p);
      expect(findTile(cell.col, cell.row), `point (${p.x}, ${p.y}) outside every tile`).toBeDefined();
    }
    for (const a of HOME_SPOTS) {
      for (const b of HOME_SPOTS) {
        if (a === b) continue;
        const apart = Math.hypot(a.sign.x - b.sign.x, a.sign.y - b.sign.y) * HOME_MAP.scale;
        expect(apart, `${a.id} and ${b.id} signs overlap`).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      }
    }
  });

  it('every junction can be reached from the start along the trails', () => {
    for (const edge of TRAIL_EDGES) for (const n of edge) expect(nodes).toContain(n);
    for (const n of nodes) {
      // The secret shortcut's junctions only once it is found (PANT-2652).
      const path = trailBetween(HOME_START, n, ALL_HIDDEN);
      expect(path[0]).toBe(HOME_START);
      expect(path.at(-1), `${n} is cut off`).toBe(n);
    }
  });

  it('walks the short way round and never doubles back', () => {
    // (The Counting stop is reached by the founder's market paths since 12-20, not straight down from plazaS.)
    // The plaza is a ring with nothing across its middle (12-20): from the north point the short way round is west.
    expect(trailBetween('hanukkah', 'plazaS')).toEqual(['hanukkah', 'plaza', 'plazaNW', 'plazaW', 'plazaSW', 'plazaSSW', 'plazaS']);
    expect(trailBetween('letters', 'letters')).toEqual(['letters']);
    // Standing between two junctions, heading for the far one: skip the one behind.
    const mid = { x: 735, y: 619 };
    expect(nearestNode(mid)).toBe('plazaS');
    const path = walkTo(mid, 'letters');
    expect(path[0]).toEqual(TRAIL_NODES.plazaSSW);
    expect(path.at(-1)).toEqual(TRAIL_NODES.letters);
  });

  it('lands a flown guide on the nearest walkable trail (PANT-2046)', () => {
    const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
    const onTrail = (p: { x: number; y: number }): number =>
      Math.min(
        ...TRAIL_EDGES.flatMap(([a, b]) => {
          const A = TRAIL_NODES[a];
          const B = TRAIL_NODES[b];
          const t = Math.max(0, Math.min(1, ((p.x - A.x) * (B.x - A.x) + (p.y - A.y) * (B.y - A.y)) / (dist(A, B) ** 2 || 1)));
          return [dist(p, { x: A.x + (B.x - A.x) * t, y: A.y + (B.y - A.y) * t })];
        }),
      );
    // Released over a junction, it lands on the junction.
    for (const n of nodes) expect(nearestTrailPoint(TRAIL_NODES[n], ALL_HIDDEN)).toEqual(TRAIL_NODES[n]);
    // Released off the middle of a trail, it lands between the two junctions, on the trail itself.
    const [A, B] = [TRAIL_NODES.plazaSSW, TRAIL_NODES.plazaS];
    const mid = { x: (A.x + B.x) / 2, y: (A.y + B.y) / 2 };
    const len = dist(A, B);
    const landed = nearestTrailPoint({ x: mid.x - (30 * (B.y - A.y)) / len, y: mid.y - (30 * (A.x - B.x)) / len });
    expect(landed.x).toBeCloseTo(mid.x, 6);
    expect(landed.y).toBeCloseTo(mid.y, 6);
    // Far off the trail it still comes down somewhere on the trail, not past an end.
    const far = nearestTrailPoint({ x: 2400, y: 900 });
    expect(onTrail(far)).toBeLessThanOrEqual(1);
    // The landing point is the nearest walkable one anywhere on the map.
    expect(onTrail(nearestTrailPoint({ x: 150, y: 150 }))).toBeLessThanOrEqual(1);
  });

  it('every place sign has its own line: a question before going in, or "the games are right here" for a place played on the map', () => {
    for (const spot of HOME_SPOTS) {
      if (!spot.placeId) continue;
      const atHome = playedAtHome(spot.placeId);
      expect(LINES.has(`lantern.here.${spot.id}`), `lantern.here.${spot.id}`).toBe(atHome);
      expect(LINES.has(`lantern.ask.${spot.id}`), `lantern.ask.${spot.id}`).toBe(!atHome);
    }
  });
});

describe('where the guide was left (PANT-1901)', () => {
  it('a saved junction is used only if the map still has it', () => {
    expect(trailNode('letters')).toBe('letters');
    expect(trailNode('plazaNE')).toBe('plazaNE');
    expect(trailNode(undefined)).toBeUndefined();
    expect(trailNode('a-junction-that-was-removed')).toBeUndefined();
    // Names every object has are not junctions.
    expect(trailNode('toString')).toBeUndefined();
    expect(trailNode('constructor')).toBeUndefined();
  });

  it('every junction on the map can be saved (the record keeps only short plain words)', () => {
    const p = new Progress(null);
    for (const id of Object.keys(TRAIL_NODES)) {
      p.setHomeAt(id);
      expect(p.homeAt, id).toBe(id);
    }
  });
});

describe('small places played on the map itself (PANT-1835)', () => {
  /** Screen px. */
  const S = HOME_GAME_SIGN;
  const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
  /**
   * A signpost's board and post on screen: what a game sign must not sit on. The numbers are HomeScene's
   * (SIGN_HEIGHT 166 from the foot up, a touch area at least 170 wide); a wider sign picture would need them raised.
   */
  const postBox = (spot: (typeof HOME_SPOTS)[number]) => {
    const foot = toScreen(spot.sign);
    return { left: foot.x - 85, right: foot.x + 85, top: foot.y - 181, bottom: foot.y + 15 };
  };
  const houseBox = (h: (typeof HOME_HOUSES)[number]) => {
    const at = toScreen(h);
    const w = h.width * HOME_MAP.scale;
    const hh = h.height * HOME_MAP.scale;
    return { left: at.x - w / 2, right: at.x + w / 2, top: at.y - hh / 2, bottom: at.y + hh / 2 };
  };
  /** A touch area is a square (`half` each way from its middle): is it clear of a box? */
  const squareClear = (c: { x: number; y: number }, half: number, box: { left: number; right: number; top: number; bottom: number }) =>
    c.x + half <= box.left || c.x - half >= box.right || c.y + half <= box.top || c.y - half >= box.bottom;
  /** Two square touch areas do not overlap. */
  const squaresApart = (a: { x: number; y: number }, halfA: number, b: { x: number; y: number }, halfB: number) =>
    Math.abs(a.x - b.x) >= halfA + halfB || Math.abs(a.y - b.y) >= halfA + halfB;

  it('each place played on the map has a signpost, a reachable play junction, and every one of its games on the map once', () => {
    expect(playedAtHome('maker')).toBe(true);
    expect(playedAtHome('shore')).toBe(true);
    expect(spotNode(spotFor('maker')!)).toBe('maker');
    expect(spotNode(spotFor('shore')!)).toBe('sands');
    expect(spotNode(spotFor('letters')!)).toBe('letters');
    expect(new Set(HOME_PLAYS.map((p) => p.placeId)).size, 'a place is on the map twice').toBe(HOME_PLAYS.length);
    for (const play of HOME_PLAYS) {
      const world = findWorld(play.placeId)!;
      expect(world, play.placeId).toBeDefined();
      const spot = spotFor(play.placeId);
      expect(spot, `no signpost for ${play.placeId}`).toBeDefined();
      expect(spotNode(spot!)).toBe(play.node);
      expect(trailNode(play.node), `${play.node} is not a trail junction`).toBe(play.node);
      const path = trailBetween(HOME_START, play.node);
      expect(path[0]).toBe(HOME_START);
      expect(path.at(-1), `${play.node} is cut off`).toBe(play.node);
      // Nothing is lost by not visiting the flat screen: all of its games are here, once each.
      expect(play.games.map((g) => g.activityId).sort()).toEqual(allActivities(world).map((a) => a.id).sort());
      for (const a of allActivities(world)) expect(a.kind, `${a.id} is not a game`).toBeTruthy();
    }
  });

  it('each game sign is a full tap target, on a tile, clear of signposts, houses and the other game signs', () => {
    expect(S.touch).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    expect(S.touch).toBeGreaterThanOrEqual(S.size);
    const bounds = worldScreenBounds();
    const all = HOME_PLAYS.flatMap((p) => p.games.map((g) => ({ id: `${p.placeId}/${g.activityId}`, map: g.at, at: toScreen(g.at) })));
    for (const g of all) {
      const cell = tileAt(g.map);
      expect(findTile(cell.col, cell.row), `${g.id} outside every tile`).toBeDefined();
      expect(g.at.x - S.touch / 2, g.id).toBeGreaterThanOrEqual(bounds.x);
      expect(g.at.x + S.touch / 2, g.id).toBeLessThanOrEqual(bounds.x + bounds.width);
      expect(g.at.y - S.touch / 2, g.id).toBeGreaterThanOrEqual(bounds.y);
      expect(g.at.y + S.touch / 2 + 8, g.id).toBeLessThanOrEqual(bounds.y + bounds.height);
      for (const o of all) {
        if (o === g) continue;
        expect(squaresApart(g.at, S.touch / 2, o.at, S.touch / 2), `${g.id} and ${o.id} share a touch area`).toBe(true);
        expect(far(g.at, o.at), `${g.id} and ${o.id}`).toBeGreaterThanOrEqual(S.touch + 8);
      }
      for (const spot of HOME_SPOTS) expect(squareClear(g.at, S.touch / 2, postBox(spot)), `${g.id} sits on the ${spot.id} signpost`).toBe(true);
      for (const h of HOME_HOUSES) expect(squareClear(g.at, S.touch / 2, houseBox(h)), `${g.id} sits on the ${h.id} house`).toBe(true);
    }
  });

  it('away from the games, the remembered spot is the nearest junction', () => {
    for (const id of Object.keys(TRAIL_NODES) as TrailNode[]) expect(restNode(TRAIL_NODES[id], ALL_HIDDEN), id).toBe(id);
    expect(restNode({ x: TRAIL_NODES.coast.x + 10, y: TRAIL_NODES.coast.y + 10 })).toBe('coast');
  });

  it('the guide stands on a tile beside each game, not on a sign, a short walk from the place junction, where it hides no sign', () => {
    const bounds = worldScreenBounds();
    for (const play of HOME_PLAYS) {
      const signs = play.games.map((g) => toScreen(g.at));
      for (const g of play.games) {
        // A game moved up its place's path (Dev Mode) has its own junction; the rest use the place's.
        const node = toScreen(TRAIL_NODES[gameNode(play, g)]);
        const standCell = tileAt(g.stand);
        expect(findTile(standCell.col, standCell.row), `${g.activityId} stand outside every tile`).toBeDefined();
        const stand = toScreen(g.stand);
        const own = toScreen(g.at);
        // The guide's feet are above its own sign's top edge (it stands just behind the sign), and near it.
        expect(stand.y, g.activityId).toBeLessThanOrEqual(own.y - S.size / 2);
        expect(far(stand, own), g.activityId).toBeLessThanOrEqual(170);
        for (const at of signs) expect(far(stand, at), g.activityId).toBeGreaterThanOrEqual(S.size / 2 + 10);
        expect(far(stand, node), g.activityId).toBeLessThanOrEqual(GAME_WIDTH / 2);
        // A guide resting by a game is remembered at the game's junction, so the next start shows the whole row.
        expect(restNode(g.stand), g.activityId).toBe(gameNode(play, g));
        expect(restNode({ x: g.stand.x + 0.4, y: g.stand.y - 0.4 }), g.activityId).toBe(gameNode(play, g));
        // The guide stands at the junction to say "the games are right here": it must not stand in front of
        // a sign. A sign level with its feet or lower is drawn over them; a higher one has to be off to the side.
        if (own.y < node.y) expect(Math.abs(own.x - node.x), `the guide at ${play.node} hides ${g.activityId}`).toBeGreaterThanOrEqual(S.size / 2 + 70);
        // From the junction the whole sign is on screen (the camera keeps the guide in the middle), under the top bar.
        expect(Math.abs(own.x - node.x) + S.touch / 2, g.activityId).toBeLessThanOrEqual(GAME_WIDTH / 2);
        expect(Math.abs(own.y - node.y) + S.touch / 2, g.activityId).toBeLessThanOrEqual(GAME_HEIGHT / 2 - 118);
      }
      // One critter for each of the place's flat screens, so the parade can still be finished in this look.
      expect(play.critters, play.placeId).toHaveLength(zonesOf(findWorld(play.placeId)!).length);
      expect(S.critterTouch).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      expect(S.critterTouch).toBeGreaterThanOrEqual(S.critter);
      const critters = play.critters.map(toScreen);
      play.critters.forEach((spot, i) => {
        // Each critter's touch area is its own: on a tile, no game sign, signpost, house or other critter under it.
        const cell = tileAt(spot);
        expect(findTile(cell.col, cell.row), `${play.placeId} critter outside every tile`).toBeDefined();
        const critter = critters[i]!;
        for (const at of signs) expect(squaresApart(critter, S.critterTouch / 2, at, S.touch / 2), 'critter on a game sign').toBe(true);
        for (const o of critters) if (o !== critter) expect(squaresApart(critter, S.critterTouch / 2, o, S.critterTouch / 2), 'two critters share a touch area').toBe(true);
        for (const s of HOME_SPOTS) expect(squareClear(critter, S.critterTouch / 2, postBox(s)), `critter on the ${s.id} signpost`).toBe(true);
        for (const h of HOME_HOUSES) expect(squareClear(critter, S.critterTouch / 2, houseBox(h)), `critter on the ${h.id} house`).toBe(true);
        expect(critter.x - S.critterTouch / 2).toBeGreaterThanOrEqual(bounds.x);
        expect(critter.x + S.critterTouch / 2).toBeLessThanOrEqual(bounds.x + bounds.width);
        expect(critter.y - S.critterTouch / 2).toBeGreaterThanOrEqual(bounds.y);
        expect(critter.y + S.critterTouch / 2).toBeLessThanOrEqual(bounds.y + bounds.height);
        // The guide never stands on it, and where the guide stops to find it the whole critter is on screen
        // (the camera keeps the guide in the middle) and clear of the top bar.
        for (const g of play.games) expect(far(toScreen(g.stand), critter), `${g.activityId} stand on a critter`).toBeGreaterThanOrEqual(S.critter);
        const stop = toScreen(critterStop(play, i));
        expect([toScreen(TRAIL_NODES[play.node]), ...play.games.map((g) => toScreen(g.stand))]).toContainEqual(stop);
        expect(Math.abs(critter.x - stop.x) + S.critter / 2, `${play.placeId} critter ${i} off screen`).toBeLessThanOrEqual(GAME_WIDTH / 2);
        expect(Math.abs(critter.y - stop.y) + S.critter / 2, `${play.placeId} critter ${i} off screen`).toBeLessThanOrEqual(GAME_HEIGHT / 2 - 118);
      });
    }
  });
});

describe('the "go in?" card never covers the guide', () => {
  /** Half the guide's width on screen at its largest, with room to spare. */
  const GUIDE_HALF = 130;

  it('leaves the guide clear of the card wherever the guide stands on the map', () => {
    for (let x = 60; x <= HOME_MAP_WIDTH - 60; x += 10) {
      // The camera keeps the guide in the middle until the map runs out.
      const scroll = Math.min(HOME_MAP_WIDTH - GAME_WIDTH, Math.max(0, x - GAME_WIDTH / 2));
      const placed = placeCard(x, scroll);
      expect(placed.clear, `guide at ${x}`).toBeGreaterThanOrEqual(GUIDE_HALF);
      // The guide stays on screen (it can stand 60 px from an end of the map), on the side the card is not.
      expect(placed.guideX).toBeGreaterThanOrEqual(60);
      expect(placed.guideX).toBeLessThanOrEqual(GAME_WIDTH - 60);
      expect(placed.side === 'right' ? placed.guideX < placed.cardX : placed.guideX > placed.cardX).toBe(true);
    }
  });

  it('keeps the whole card on screen', () => {
    for (const x of [60, GAME_WIDTH / 2, HOME_MAP_WIDTH / 2, HOME_MAP_WIDTH - 60]) {
      const placed = placeCard(x, 0);
      expect(placed.cardX - HOME_CARD.width / 2 - HOME_CARD.frame).toBeGreaterThan(0);
      expect(placed.cardX + HOME_CARD.width / 2 + HOME_CARD.frame).toBeLessThan(GAME_WIDTH);
    }
  });

  it('puts the card on the far side from the guide at each end of the map', () => {
    expect(placeCard(200, 0).side).toBe('right');
    expect(placeCard(HOME_MAP_WIDTH - 200, HOME_MAP_WIDTH - GAME_WIDTH).side).toBe('left');
  });
});

describe('painted art (docs/lantern/README.md)', () => {
  const onDisk = (readdirSync(ROOT, { recursive: true, encoding: 'utf8' }) as string[])
    .map((f) => f.split('\\').join('/'))
    .filter((f) => /\.(png|jpg|webp)$/.test(f))
    // The arrival's frames are rendered, not painted (tools/arrival/; scripts/arrival-check.mjs checks them).
    .filter((f) => !f.startsWith('arrival/'))
    .sort();
  const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8')) as { files: Record<string, { model?: string; prompt?: string; approved_by?: string | null }> };

  it('the app loads every painted file, and nothing else is in the folder', () => {
    // The sticker book's play pages load their stickers and pages when the book opens (sticker-playscape).
    // "Who is playing?" loads its room and ring only when there is more than one child (src/scenes/WhoScene.ts).
    const all = [...LANTERN_ASSETS, ...PLACE_ASSETS, ...WORLD_TILE_ASSETS, ...STICKER_PLAY_ASSETS, WHO_ROOM, WHO_RING, MAP_ARROW_ART, ...mapSheets(OPEN_BLOCK).map((s) => ({ key: s.texture, file: s.file }))];
    // The picture map loads its own small sheets when it opens (src/core/lantern/mapStops.ts, ow-16).
    // World tiles outside the launch block are painted and kept, but only loaded with ?world=all.
    const loaded = new Set(all.map((a) => a.file));
    const unshown = blockTiles(PAINTED_BLOCK).map((t) => t.file).filter((f) => !loaded.has(f));
    expect(unshown.length).toBeGreaterThan(0);
    // Launch tiles also exist at twice the size, loaded where the screen needs them.
    const large = blockTiles(OPEN_BLOCK).map((t) => largeTile(t)!.file);
    // A large tile of a row that is not open yet would be in neither the install nor the pack: scripts/budget.mjs fails the build.
    const waiting = onDisk.filter((f) => f.startsWith('worlds/tiles2x/') && !large.includes(f));
    expect(waiting).toEqual([]);
    expect([...loaded, ...unshown, ...large].sort()).toEqual(onDisk);
    for (const a of all) expect(existsSync(join(ROOT, a.file)), a.file).toBe(true);
    const keys = all.map((a) => a.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('the build leaves out every small tile outside the core, and nothing else of them; no large tile is in the install (ow-07)', () => {
    expect(tilesOutside(CORE_BLOCK, ['c0r1.webp', 'c-1r-1.webp', 'c0r2.webp', 'c-2r0.webp', 'c0r3.webp', 'c-3r0.webp', 'c3r0.webp', 'readme.txt'])).toEqual(['c0r3.webp', 'c-3r0.webp', 'c3r0.webp']);
    const config = readFileSync('vite.config.ts', 'utf8');
    expect(config).toMatch(/tilesOutside\(\s*CORE_BLOCK\b/);
    // That none is really in the built list is checked in tests/e2e/open-south.spec.ts and by scripts/budget.mjs.
    expect(config).not.toContain("['tiles', 'tiles2x'].flatMap");
  });

  it('every painted file says where it came from', () => {
    expect(Object.keys(manifest.files).sort()).toEqual(onDisk);
    for (const [file, record] of Object.entries(manifest.files)) {
      expect(record.model, file).toBeTruthy();
      expect(record.prompt, file).toBeTruthy();
      expect(record, file).toHaveProperty('approved_by');
    }
  });

  it('ships no cut-out faces or body parts, even for fallback rendering', () => {
    expect(onDisk.filter(file => /^(characters|faces)\//.test(file))).toEqual([]);
  });

  it('a painted critter is loaded and worn; one without a painting keeps its flat picture (PANT-2051)', () => {
    const files = new Map(LANTERN_ASSETS.map((a) => [a.key, a.file]));
    for (const art of CRITTERS) {
      if (PAINTED_CRITTERS.includes(art)) {
        expect(critterKey(art), art).toBe(`lantern.critter.${art}`);
        expect(files.get(critterKey(art)), art).toBe(`critters/${art}.webp`);
      } else {
        expect(critterKey(art), art).toBe(`critter-${art}`);
      }
    }
    expect(new Set(PAINTED_CRITTERS).size).toBe(PAINTED_CRITTERS.length);
    // The map and the painted rooms both ask for the critter's texture through critterKey.
    for (const scene of ['src/scenes/lantern/HomeScene.ts', 'src/scenes/lantern/WorldScene.ts']) {
      expect(readFileSync(scene, 'utf8'), scene).not.toMatch(/`critter-\$\{c\.art\}`/);
    }
  });

  it('painted art stays out of the flat look, and the flat look out of it', () => {
    expect(readFileSync('src/scenes/textures.ts', 'utf8')).not.toMatch(/assets\/lantern/);
    expect(readFileSync('src/scenes/textures.ts', 'utf8')).not.toMatch(/\.(png|jpg|webp)/);
  });
});
