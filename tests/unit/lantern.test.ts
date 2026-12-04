import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANTERN_ASSETS, PLACE_ASSETS } from '../../src/core/lantern/assets';
import { HOME_CARD, HOME_MAP, HOME_MAP_WIDTH, HOME_SPOTS, HOME_START, nearestNode, placeCard, spotForPlace, TRAIL_EDGES, TRAIL_NODES, trailBetween, walkTo, type TrailNode } from '../../src/core/lantern/homeMap';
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

  it('every sign and junction is inside the painting, and signs are a full tap apart', () => {
    const { width, height } = HOME_MAP.image;
    for (const p of [...nodes.map((n) => TRAIL_NODES[n]), ...HOME_SPOTS.map((s) => s.sign)]) {
      expect(p.x).toBeGreaterThan(0);
      expect(p.x).toBeLessThan(width);
      expect(p.y).toBeGreaterThan(0);
      expect(p.y).toBeLessThan(height);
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

  it('every place sign has its own question, 20 words at most like all lines', () => {
    for (const spot of HOME_SPOTS) if (spot.placeId) expect(LINES.has(`lantern.ask.${spot.id}`), spot.id).toBe(true);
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
    const all = [...LANTERN_ASSETS, ...PLACE_ASSETS];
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
