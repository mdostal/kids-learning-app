import { Progress } from '../../src/core/progress';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANTERN_ASSETS, PLACE_ASSETS, WORLD_TILE_ASSETS } from '../../src/core/lantern/assets';
import { findTile, tileAt } from '../../src/core/lantern/worldMap';
import { HOME_CARD, HOME_GAME_SIGN, HOME_HOUSES, HOME_MAP, HOME_MAP_WIDTH, HOME_PLAYS, HOME_SPOTS, HOME_START, nearestNode, placeCard, playedAtHome, spotForPlace, toScreen, TRAIL_EDGES, TRAIL_NODES, trailBetween, trailNode, walkTo, type TrailNode } from '../../src/core/lantern/homeMap';
import { allActivities, findWorld, zonesOf } from '../../src/core/worlds';
import { DEFAULT_LOOK, LOOK_KEY, parseLook, resolveLook } from '../../src/core/look';
import { GAME_WIDTH, MIN_TOUCH_TARGET } from '../../src/core/layout';
import { PLACES } from '../../src/core/places';
import { CAST_SKINS, roundCreature } from '../../src/lantern/rig';
import { LINES } from '../../src/content';

const ROOT = 'public/assets/lantern';

function memoryStore(start: Record<string, string> = {}) {
  const data = new Map(Object.entries(start));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), data };
}

describe('the look switch', () => {
  it('is classic unless asked', () => {
    expect(DEFAULT_LOOK).toBe('classic');
    expect(resolveLook('', memoryStore())).toBe('classic');
    expect(resolveLook('?look=sparkly', memoryStore())).toBe('classic');
    expect(parseLook('lantern')).toBe('lantern');
  });

  it('the address bar wins and is remembered on the device', () => {
    const store = memoryStore();
    expect(resolveLook('?look=lantern', store)).toBe('lantern');
    expect(resolveLook('', store)).toBe('lantern');
    expect(resolveLook('?look=classic', store)).toBe('classic');
    expect(resolveLook('', store)).toBe('classic');
  });

  it('is saved apart from progress, and survives a store that throws', () => {
    expect(LOOK_KEY).not.toMatch(/progress/);
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(resolveLook('', broken)).toBe('classic');
    expect(resolveLook('?look=lantern', broken)).toBe('lantern');
    expect(resolveLook('?look=lantern', null)).toBe('lantern');
  });
});

describe('home base map', () => {
  const nodes = Object.keys(TRAIL_NODES) as TrailNode[];

  it('has a sign for every place in the app, under the same ids', () => {
    for (const place of PLACES) expect(spotForPlace(place.id), `no sign for ${place.id}`).toBeDefined();
    const ids = HOME_SPOTS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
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
      const path = trailBetween(HOME_START, n);
      expect(path[0]).toBe(HOME_START);
      expect(path.at(-1), `${n} is cut off`).toBe(n);
    }
  });

  it('walks the short way round and never doubles back', () => {
    expect(trailBetween('hanukkah', 'numbers')).toEqual(['hanukkah', 'plazaN', 'plaza', 'plazaS', 'numbers']);
    expect(trailBetween('letters', 'letters')).toEqual(['letters']);
    // Standing between two junctions, heading for the far one: skip the one behind.
    const mid = { x: 700, y: 610 };
    expect(nearestNode(mid)).toBe('plazaS');
    const path = walkTo(mid, 'letters');
    expect(path[0]).toEqual(TRAIL_NODES.plazaSW);
    expect(path.at(-1)).toEqual(TRAIL_NODES.letters);
  });

  it('every place sign has its own line: a question before going in, or "the games are right here" for a place played on the map', () => {
    for (const spot of HOME_SPOTS) {
      if (!spot.placeId) continue;
      const id = playedAtHome(spot.placeId) ? `lantern.here.${spot.id}` : `lantern.ask.${spot.id}`;
      expect(LINES.has(id), id).toBe(true);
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

  it('a place played on the map has one screen, a signpost, and every one of its games on the map', () => {
    expect(HOME_PLAYS.length).toBeGreaterThan(0);
    for (const play of HOME_PLAYS) {
      const world = findWorld(play.placeId)!;
      expect(world, play.placeId).toBeDefined();
      expect(zonesOf(world), `${play.placeId} has more screens than the map can hold`).toHaveLength(1);
      expect(spotForPlace(play.placeId)?.id).toBe(play.node);
      // Nothing is lost by not visiting the flat screen: all of its games are here, once each.
      expect(play.games.map((g) => g.activityId).sort()).toEqual(allActivities(world).map((a) => a.id).sort());
      for (const a of allActivities(world)) expect(a.kind, `${a.id} is not a game`).toBeTruthy();
    }
  });

  it('each game sign is a full tap target, on the map, clear of signposts, houses and the other game signs', () => {
    expect(S.touch).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
    expect(S.touch).toBeGreaterThanOrEqual(S.size);
    const all = HOME_PLAYS.flatMap((p) => p.games.map((g) => ({ id: `${p.placeId}/${g.activityId}`, at: toScreen(g.at) })));
    const height = HOME_MAP.image.height * HOME_MAP.scale;
    for (const g of all) {
      expect(g.at.x - S.touch / 2, g.id).toBeGreaterThanOrEqual(0);
      expect(g.at.x + S.touch / 2, g.id).toBeLessThanOrEqual(HOME_MAP_WIDTH);
      expect(g.at.y - S.touch / 2, g.id).toBeGreaterThanOrEqual(0);
      expect(g.at.y + S.touch / 2 + 8, g.id).toBeLessThanOrEqual(height);
      for (const o of all) {
        if (o === g) continue;
        expect(squaresApart(g.at, S.touch / 2, o.at, S.touch / 2), `${g.id} and ${o.id} share a touch area`).toBe(true);
        expect(far(g.at, o.at), `${g.id} and ${o.id}`).toBeGreaterThanOrEqual(S.touch + 8);
      }
      for (const spot of HOME_SPOTS) expect(squareClear(g.at, S.touch / 2, postBox(spot)), `${g.id} sits on the ${spot.id} signpost`).toBe(true);
      for (const h of HOME_HOUSES) expect(squareClear(g.at, S.touch / 2, houseBox(h)), `${g.id} sits on the ${h.id} house`).toBe(true);
    }
  });

  it('the guide stands beside each game, not on a sign, and a short walk from the place junction', () => {
    for (const play of HOME_PLAYS) {
      const node = toScreen(TRAIL_NODES[play.node]);
      const signs = play.games.map((g) => toScreen(g.at));
      for (const g of play.games) {
        const stand = toScreen(g.stand);
        const own = toScreen(g.at);
        // The guide's feet are above its own sign's top edge (it stands just behind the sign), and near it.
        expect(stand.y, g.activityId).toBeLessThanOrEqual(own.y - S.size / 2);
        expect(far(stand, own), g.activityId).toBeLessThanOrEqual(170);
        for (const at of signs) expect(far(stand, at), g.activityId).toBeGreaterThanOrEqual(S.size / 2 + 10);
        expect(far(stand, node), g.activityId).toBeLessThanOrEqual(320);
      }
      // The critter's touch area is its own: no game sign, signpost or house under it.
      const critter = toScreen(play.critter);
      expect(S.critterTouch).toBeGreaterThanOrEqual(MIN_TOUCH_TARGET);
      expect(S.critterTouch).toBeGreaterThanOrEqual(S.critter);
      for (const at of signs) expect(squaresApart(critter, S.critterTouch / 2, at, S.touch / 2), 'critter on a game sign').toBe(true);
      for (const spot of HOME_SPOTS) expect(squareClear(critter, S.critterTouch / 2, postBox(spot)), `critter on the ${spot.id} signpost`).toBe(true);
      for (const h of HOME_HOUSES) expect(squareClear(critter, S.critterTouch / 2, houseBox(h)), `critter on the ${h.id} house`).toBe(true);
      expect(critter.x - S.critterTouch / 2).toBeGreaterThanOrEqual(0);
      expect(critter.x + S.critterTouch / 2).toBeLessThanOrEqual(HOME_MAP_WIDTH);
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
    .sort();
  const manifest = JSON.parse(readFileSync(join(ROOT, 'manifest.json'), 'utf8')) as { files: Record<string, { model?: string; prompt?: string; approved_by?: string | null }> };

  it('the app loads every painted file, and nothing else is in the folder', () => {
    const all = [...LANTERN_ASSETS, ...PLACE_ASSETS, ...WORLD_TILE_ASSETS];
    expect(all.map((a) => a.file).sort()).toEqual(onDisk);
    for (const a of all) expect(existsSync(join(ROOT, a.file)), a.file).toBe(true);
    const keys = all.map((a) => a.key);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('every painted file says where it came from', () => {
    expect(Object.keys(manifest.files).sort()).toEqual(onDisk);
    for (const [file, record] of Object.entries(manifest.files)) {
      expect(record.model, file).toBeTruthy();
      expect(record.prompt, file).toBeTruthy();
      expect(record, file).toHaveProperty('approved_by');
    }
  });

  it('every picture a character wears is loaded', () => {
    const keys = new Set(LANTERN_ASSETS.map((a) => a.key));
    for (const skin of CAST_SKINS) {
      for (const [slot, attachment] of Object.entries(roundCreature.skins[skin] ?? {})) {
        if (attachment) expect(keys.has((attachment as { texture: string }).texture), `${skin}.${slot}`).toBe(true);
      }
    }
  });

  it('painted art stays out of the flat look, and the flat look out of it', () => {
    expect(readFileSync('src/scenes/textures.ts', 'utf8')).not.toMatch(/assets\/lantern/);
    expect(readFileSync('src/scenes/textures.ts', 'utf8')).not.toMatch(/\.(png|jpg|webp)/);
  });
});
