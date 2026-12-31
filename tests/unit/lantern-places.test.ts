import { describe, expect, it } from 'vitest';
import { GUIDE_HEIGHT, guideScaleAt, HALO_PAD, hotspotsOf, HUD_BOXES, PAINTED_PLACES, paintedPlace, pinAt, PLAQUE, plaqueAt, PREVIEW_PLACES, previewPlaceId, type Hotspot } from '../../src/core/lantern/places';
import { GAME_HEIGHT, GAME_WIDTH, MIN_TOUCH_TARGET } from '../../src/core/layout';
import { findWorld, SPOT_SIGN, zonesOf } from '../../src/core/worlds';

const box = (h: Hotspot) => ({ left: h.x - h.width / 2, right: h.x + h.width / 2, top: h.y - h.height / 2, bottom: h.y + h.height / 2 });
const overlap = (a: Hotspot, b: Hotspot): number => {
  const [p, q] = [box(a), box(b)];
  return Math.max(0, Math.min(p.right, q.right) - Math.max(p.left, q.left)) * Math.max(0, Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top));
};

describe('painted places (lantern look, PANT-1834)', () => {
  it('its picture is WebP: JPEG rooms took 3 MB more of the first download (t-136, tools/lantern/to_webp.py --room)', () => {
    for (const p of [...PAINTED_PLACES, ...PREVIEW_PLACES]) expect(p.file, p.id).toMatch(/\.webp$/);
  });

  it('every Doodle Path zone is one, and an unpainted zone is not', () => {
    expect(paintedPlace('writing', 'main')?.id).toBe('big-letters-cabin');
    expect(paintedPlace('writing', 'little-letters')?.id).toBe('little-letters-garden-room');
    expect(paintedPlace('writing', 'loop-lane')?.id).toBe('loop-lane-attic');
    expect(paintedPlace('writing', 'paper-porch')?.id).toBe('paper-porch');
    // The Reading Cabin (PANT-2636 / PANT-3000) is the Letter Garden's painted first zone; Sprout Patch is second.
    expect(paintedPlace('letters', 'main')?.id).toBe('reading-cabin');
    expect(paintedPlace('letters', 'sprout-patch')?.id).toBe('sprout-patch-shed');
    expect(paintedPlace('letters', 'block-bridge')?.id).toBe('block-bridge-playroom');
    expect(paintedPlace('letters', 'picture-pond')?.id).toBe('picture-pond-clearing');
    expect(paintedPlace('letters', 'word-tree')?.id).toBe('word-tree-library');
    expect(paintedPlace('numbers', 'main')?.id).toBe('tide-pools-hut');
    expect(paintedPlace('numbers', 'hop-dock')?.id).toBe('hop-dock');
    expect(paintedPlace('numbers', 'number-pier')?.id).toBe('number-pier');
    expect(paintedPlace('numbers', 'shape-shop')?.id).toBe('shape-shop');
    expect(paintedPlace('woods', 'main')?.id).toBe('leafy-trail');
    expect(paintedPlace('woods', 'firefly-glen')?.id).toBe('firefly-glen');
    expect(paintedPlace('calm', 'main')?.id).toBe('cloud-meadow-sky');
    expect(paintedPlace('calm', 'music-pond')?.id).toBe('music-pond');
    expect(paintedPlace('kwanzaa', 'harvest-yard')?.id).toBe('harvest-yard');
    expect(paintedPlace('christmas', 'main')?.id).toBe('christmas-living-room');
    expect(paintedPlace('christmas', 'gingerbread-lane')?.id).toBe('gingerbread-lane');
    expect(paintedPlace('christmas', 'snow-yard')?.id).toBe('snow-yard');
    expect(paintedPlace('hanukkah', 'main')?.id).toBe('hanukkah-dining-room');
    expect(paintedPlace('hanukkah', 'window-street')?.id).toBe('window-street');
    expect(paintedPlace('kwanzaa', 'main')?.id).toBe('kwanzaa-family-room');
    expect(paintedPlace('house', 'main')?.id).toBe('dress-up-house');
    const house = paintedPlace('house', 'main')!;
    expect(Object.keys(house.seats ?? {}).sort()).toEqual(['bench', 'beside-toy-box', 'chair', 'window-seat']);
    expect(Object.keys(house.props ?? {}).sort()).toEqual(['atelier', 'cobbler', 'dollhouse', 'lantern', 'outfits', 'runway', 'salon', 'toy-box']);
    expect(Object.keys(house.spots)).toEqual([]);
  });

  it('keeps the runway tap box clear of the clinic and other house controls', () => {
    const house = paintedPlace('house', 'main')!;
    const runway = house.props!.runway!;
    expect(runway.width).toBeGreaterThanOrEqual(88);
    expect(runway.height).toBeGreaterThanOrEqual(88);
    const clinic = { x: 873, y: 172, width: 136, height: 136 };
    const others = [...hotspotsOf(house).filter(h => h.name !== 'runway').map(h => h.at), clinic];
    for (const at of others) {
      const gap = Math.max(Math.abs(runway.x - at.x) - (runway.width + at.width) / 2,
        Math.abs(runway.y - at.y) - (runway.height + at.height) / 2);
      expect(gap).toBeGreaterThan(0);
    }
  });

  it('a preview place opens only when asked for, and only in its own zone (PANT-2656)', () => {
    expect(previewPlaceId('?place=cloud-meadow-sky')).toBe('cloud-meadow-sky');
    expect(previewPlaceId('')).toBeNull();
    expect(paintedPlace('calm', 'main', 'cloud-meadow-sky')?.id).toBe('cloud-meadow-sky');
    expect(paintedPlace('calm', 'music-pond', 'cloud-meadow-sky')?.id).toBe('music-pond');
    expect(paintedPlace('calm', 'main', 'no-such-place')?.id).toBe('cloud-meadow-sky');
    for (const p of PREVIEW_PLACES) expect(PAINTED_PLACES.some((q) => q.id === p.id), p.id).toBe(false);
  });

  it('the sky archipelago has three tufts and medallions at least 112 px (PANT-2656)', () => {
    const sky = paintedPlace('calm', 'main')!;
    expect(sky.minTouch).toBe(112);
    expect(sky.medallions).toBe(true);
    expect(Object.keys(sky.tufts ?? {})).toEqual(['tuft-left', 'tuft-middle', 'tuft-right']);
    for (const [id, t] of Object.entries(sky.tufts ?? {})) {
      // The guide bounces on the tuft's top, which is on the walk deck.
      expect(t.standAt.x, id).toBe(t.x);
      expect(t.standAt.y, id).toBeLessThan(t.y);
      expect(t.standAt.y, id).toBeGreaterThanOrEqual(sky.floor.y);
    }
    const depths = (sky.layers ?? []).map((l) => l.depth);
    expect(depths).toEqual([...depths].sort((a, b) => a - b));
    expect(sky.layers?.filter((l) => l.depth > 0).map((l) => l.texture)).toEqual(['lantern.place.cloud-meadow.l4']);
    // Only layers with no hotspots on them move.
    expect(sky.layers?.filter((l) => l.drift || l.sway).map((l) => l.depth)).toEqual([-30, 900]);
  });

  it.each(['atelier', 'cobbler', 'dollhouse'])('%s keeps 24 px between its tap box and every other one, and the top bar', (id) => {
    const house = paintedPlace('house', 'main')!;
    const target = house.props![id]!;
    const edges = (h: Hotspot) => ({ l: h.x - h.width / 2, r: h.x + h.width / 2, t: h.y - h.height / 2, b: h.y + h.height / 2 });
    const a = edges(target);
    for (const { name, at } of hotspotsOf(house).filter((h) => h.name !== id)) {
      const o = edges(at);
      const gap = Math.max(o.l - a.r, a.l - o.r, o.t - a.b, a.t - o.b);
      expect(gap, name).toBeGreaterThanOrEqual(24);
    }
    for (const hud of HUD_BOXES) expect(a.l < hud.right && a.r > hud.left && a.t < hud.bottom + 24).toBe(false);
  });

  for (const place of [...PAINTED_PLACES, ...PREVIEW_PLACES]) {
    describe(place.id, () => {
      const world = findWorld(place.worldId)!;
      const zones = zonesOf(world);
      const index = zones.findIndex((z) => z.id === place.zoneId);
      const zone = zones[index]!;
      const inFloor = (p: { x: number; y: number }) => p.x >= place.floor.x && p.x <= place.floor.x + place.floor.width && p.y >= place.floor.y && p.y <= place.floor.y + place.floor.height;

      it('shows a zone that exists, with a thing for every game and no others', () => {
        expect(index).toBeGreaterThanOrEqual(0);
        expect(Object.keys(place.spots).sort()).toEqual(zone.activities.map((a) => a.id).sort());
      });

      it('has a way on exactly when there is a next zone', () => {
        expect(Boolean(place.wayOn)).toBe(index < zones.length - 1);
      });

      it('every thing is big enough for a small finger and on the screen with its light', () => {
        for (const { name, at } of hotspotsOf(place)) {
          const b = box(at);
          expect(Math.min(at.width, at.height), name).toBeGreaterThanOrEqual(place.minTouch ?? MIN_TOUCH_TARGET);
          expect(b.left + HALO_PAD, name).toBeGreaterThanOrEqual(0);
          expect(b.right - HALO_PAD, name).toBeLessThanOrEqual(GAME_WIDTH);
          expect(b.top, name).toBeGreaterThanOrEqual(0);
          expect(b.bottom, name).toBeLessThanOrEqual(GAME_HEIGHT);
        }
      });

      it('no two things share more than a sliver of the screen', () => {
        const all = hotspotsOf(place);
        for (let i = 0; i < all.length; i++) {
          for (let j = i + 1; j < all.length; j++) {
            const [a, b] = [all[i]!, all[j]!];
            const smaller = Math.min(a.at.width * a.at.height, b.at.width * b.at.height);
            expect(overlap(a.at, b.at) / smaller, `${a.name} and ${b.name}`).toBeLessThan(0.05);
          }
        }
      });

      it('the guide starts and stands on the floor, and the floor is on the screen', () => {
        expect(place.floor.x).toBeGreaterThanOrEqual(0);
        expect(place.floor.x + place.floor.width).toBeLessThanOrEqual(GAME_WIDTH);
        expect(place.floor.y + place.floor.height).toBeLessThanOrEqual(GAME_HEIGHT);
        expect(inFloor(place.start), 'start').toBe(true);
        for (const { name, at } of hotspotsOf(place)) expect(inFloor(at.standAt), name).toBe(true);
      });

      it('standing at a game, the guide does not cover the thing it came for', () => {
        const things = { ...place.spots, ...place.seats, ...place.props };
        for (const [id, at] of Object.entries(things)) {
          const top = at.standAt.y - GUIDE_HEIGHT * guideScaleAt(place, at.standAt.y);
          expect(top, id).toBeGreaterThanOrEqual(box(at).bottom);
        }
      });

      it('no star is pinned under the top bar, and no two stars touch', () => {
        const pins = Object.entries(place.spots).map(([id, at]) => ({ id, ...pinAt(at) }));
        for (const pin of pins) {
          for (const hud of HUD_BOXES) {
            const under = pin.x > hud.left && pin.x < hud.right && pin.y < hud.bottom;
            expect(under, pin.id).toBe(false);
          }
          expect(pin.y, pin.id).toBeGreaterThan(40);
        }
        for (let i = 0; i < pins.length; i++) {
          for (let j = i + 1; j < pins.length; j++) {
            expect(Math.hypot(pins[i]!.x - pins[j]!.x, pins[i]!.y - pins[j]!.y), `${pins[i]!.id} and ${pins[j]!.id}`).toBeGreaterThan(60);
          }
        }
      });

      it("each thing wears its game's picture sign, inside its box, clear of the top bar, the stars and the other things", () => {
        // A medallion place draws the sign as the medallion itself, filling the thing's box.
        if (place.medallions) return;
        const r = (SPOT_SIGN.size / 2) * PLAQUE.scale;
        const plaques = Object.entries(place.spots).map(([id, at]) => ({ id, at, ...plaqueAt(at) }));
        for (const p of plaques) {
          const b = box(p.at);
          // Its middle is on the thing, so tapping the picture opens the game.
          expect(p.x > b.left && p.x < b.right && p.y > b.top && p.y < b.bottom, p.id).toBe(true);
          expect(p.y - r, p.id).toBeGreaterThan(40);
          for (const hud of HUD_BOXES) expect(p.x + r > hud.left && p.x - r < hud.right && p.y - r < hud.bottom, p.id).toBe(false);
          for (const [id, at] of Object.entries(place.spots)) {
            const pin = pinAt(at);
            expect(Math.hypot(p.x - pin.x, p.y - pin.y), `${p.id} and the star of ${id}`).toBeGreaterThan(r + 24);
            if (id === p.id) continue;
            const o = box(at);
            expect(p.x + r > o.left && p.x - r < o.right && p.y + r > o.top && p.y - r < o.bottom, `${p.id} on ${id}`).toBe(false);
          }
        }
      });

      it('the critter peeks up clear of the things and of where the guide starts', () => {
        expect(place.critter.x).toBeGreaterThan(60);
        expect(place.critter.x).toBeLessThan(GAME_WIDTH - 60);
        expect(Math.abs(place.critter.x - place.start.x)).toBeGreaterThan(150);
        for (const { name, at } of hotspotsOf(place)) expect(place.critter.y - 60, name).toBeGreaterThan(box(at).bottom);
      });
    });
  }
});
