import { describe, expect, it } from 'vitest';
import { isWool, recolorWool, woolKey } from '../../src/core/lantern/wool';
import { dressPuppet, swapLayers, WINTER_WORN, wornTextures } from '../../src/core/lantern/outfits';
import type { Puppet } from '../../src/puppet/puppet';

describe('Cozy Shop wool colours (PANT-2640)', () => {
  it('names a coloured copy after its picture and colour', () => {
    expect(woolKey('outfit.winter.scarf', '0xE85D5D')).toBe('outfit.winter.scarf.e85d5d');
  });

  it('repaints the teal wool only, keeping cream, outlines and see-through pixels', () => {
    const px = new Uint8ClampedArray([
      60, 160, 150, 255, // teal wool
      250, 240, 220, 255, // cream pom-pom
      30, 30, 40, 255, // dark knit line
      60, 160, 150, 0, // see-through
    ]);
    expect(isWool(60, 160, 150)).toBe(true);
    expect(isWool(250, 240, 220)).toBe(false);
    recolorWool(px, '0xe85d5d');
    expect(px[0]! > px[1]! && px[0]! > px[2]!).toBe(true);
    expect([...px.slice(4)]).toEqual([250, 240, 220, 255, 30, 30, 40, 255, 60, 160, 150, 0]);
  });

  it('a worn colour picks its copy once painted, and a dress-up tap keeps it', () => {
    const worn = { ...WINTER_WORN, hat: true, color: { scarf: '0xe85d5d' } };
    expect(wornTextures(worn)).toEqual([{ base: 'outfit.winter.scarf', key: 'outfit.winter.scarf.e85d5d', color: '0xe85d5d' }]);
    const covers: Record<string, string | undefined> = {};
    const puppet = { setCover: (slot: string, a: { texture: string } | null) => (covers[slot] = a?.texture) } as unknown as Puppet;
    dressPuppet(puppet, worn);
    expect(covers.scarf).toBe('outfit.winter.scarf');
    dressPuppet(puppet, worn, () => true);
    expect(covers.scarf).toBe('outfit.winter.scarf.e85d5d');
    expect(covers.hat).toBe('outfit.winter.hat');
    expect(swapLayers(worn).color).toEqual({ scarf: '0xe85d5d' });
  });
});
