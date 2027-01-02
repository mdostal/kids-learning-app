import { describe, expect, it } from 'vitest';
import {
  FOOTPRINT_TIERS,
  GROUND_SQUASH,
  MAX_PRINT_RATE,
  placePrint,
  printShapeFor,
  printTextureKey,
  SPECIES_PRINT,
  surfaceAt,
} from '../../src/core/lantern/footprints';
import { TRAIL_NODES } from '../../src/core/lantern/homeMap';
import { PLUSH_SKINS } from '../../src/core/lantern/plushSprites';
import { stepPxFor, WALK_SPEED } from '../../src/core/lantern/stride';
import { ICE_POND } from '../../src/core/lantern/worldThings';

describe('living footprints (PANT-2632 plan §3)', () => {
  it('sizes each pool so no print is reused while it is still visible', () => {
    // The fastest two walkers on the map (hero + buddy) at the §2 cadence.
    const fastest = Math.max(...PLUSH_SKINS.map((s) => WALK_SPEED / stepPxFor(s.walkRate)));
    expect(MAX_PRINT_RATE).toBeCloseTo(2 * fastest, 6);
    for (const tier of Object.values(FOOTPRINT_TIERS)) {
      const reuseAfterMs = (tier.pool / MAX_PRINT_RATE) * 1000;
      expect(reuseAfterMs).toBeGreaterThanOrEqual(tier.fadeMs.snow);
      expect(reuseAfterMs).toBeGreaterThanOrEqual(tier.fadeMs.sand);
    }
    expect(FOOTPRINT_TIERS.rich.pool).toBe(56);
    expect(FOOTPRINT_TIERS.lite.pool).toBe(24);
  });

  it('prints in snow on the village trails and in sand on Shell Shore', () => {
    for (const node of ['plaza', 'sledHill', 'woods', 'writing', 'shore'] as const) expect(surfaceAt(TRAIL_NODES[node])).toBe('snow');
    // The coast too (ow-18): the crossing's ends, the sandbar, the huts, the oasis and the south bank.
    for (const node of ['coast', 'sands', 'coastRock', 'sandbar', 'huts', 'hutsEnd', 'oasis', 'breadOvens', 'southBank', 'starfishSand'] as const) expect(surfaceAt(TRAIL_NODES[node])).toBe('sand');
  });

  it('leaves no print on meadow, farm, cobble yards or the ice pond', () => {
    for (const node of ['meadowPath', 'farm', 'house', 'numbers', 'maker'] as const) expect(surfaceAt(TRAIL_NODES[node])).toBe('none');
    expect(surfaceAt({ x: ICE_POND.area.x, y: ICE_POND.area.y })).toBe('none');
    expect(surfaceAt({ x: 3710, y: 1255 }), 'a stepping stone').toBe('none');
  });

  it('ships the shared dimple by default, with a per-species mapping ready for every skin', () => {
    for (const spec of PLUSH_SKINS) {
      expect(printShapeFor(spec.skin, null)).toBe('dimple');
      expect(SPECIES_PRINT[spec.skin]).toBeDefined();
    }
    expect(printTextureKey('snow', 'dimple')).toBe('fx.print.snow.dimple');
  });

  it('turns prints along the walk, offsets the feet sideways and flattens them onto the ground', () => {
    const right = placePrint(100, 200, 1, 1, 0, 1);
    expect(right.rotation).toBeCloseTo(0, 6);
    expect(right.x).toBeCloseTo(100, 6);
    expect(right.y).toBeCloseTo(203 + 7 * GROUND_SQUASH, 6);
    expect(right.scaleY).toBeCloseTo(GROUND_SQUASH, 6);
    const left = placePrint(100, 200, -1, 1, 0, 1);
    expect(left.y).toBeLessThan(right.y);

    const north = placePrint(100, 200, 1, 0, -1, 0.63);
    expect(north.rotation).toBeCloseTo(-Math.PI / 2, 6);
    expect(north.x).toBeCloseTo(100 + 7 * 0.63, 6);
    expect(north.scaleX).toBeCloseTo(0.63 * GROUND_SQUASH, 6);
    expect(north.scaleY).toBeCloseTo(0.63, 6);
  });
});
