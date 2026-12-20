import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CAST_SKINS, roundCreature } from '../../src/lantern/rig';
import { Progress } from '../../src/core/progress';
import {
  OUTFIT_LAYERS,
  OUTFITS,
  WINTER_MOUNTS,
  dressPuppet,
  layerMapsOntoBodyPlan,
  OWN_MITTENS,
  outfitFor,
  seasonalDefault,
  swapLayers,
  wornLabel,
} from '../../src/core/lantern/outfits';
import { Puppet } from '../../src/puppet/puppet';
import { parseRig } from '../../src/puppet/schema';

describe('outfit layers (PANT-2145)', () => {
  it('lists the winter set, and every layer maps onto the shared body plan', () => {
    expect(OUTFITS.map((o) => o.id)).toEqual(['winter']);
    expect(OUTFITS[0]!.layers).toEqual(['hat', 'scarf', 'mittens']);
    expect([...OUTFIT_LAYERS]).toEqual(['hat', 'scarf', 'mittens']);
    for (const layer of OUTFIT_LAYERS) expect(layerMapsOntoBodyPlan(layer), layer).toBe(true);
    const bones = new Set(roundCreature.bones.map((b) => b.id));
    const slots = new Set(roundCreature.slots.map((s) => s.id));
    for (const m of WINTER_MOUNTS) {
      expect(bones.has(m.bone), m.bone).toBe(true);
      expect(slots.has(m.slot), m.slot).toBe(true);
    }
  });

  it('every character gets every outfit, from the same pictures', () => {
    const files = WINTER_MOUNTS.map((m) => m.file);
    for (const skin of CAST_SKINS) {
      expect(outfitFor(skin).map((o) => o.id)).toEqual(['winter']);
    }
    expect(new Set(files).size).toBe(3);
  });

  it('puts crimson mittens on everyone like the plush models, and the teal pair on Luma only', () => {
    const all = { hat: true, scarf: true, mittens: true };
    const mittens = (skin: string) => {
      const puppet = new Puppet(parseRig(roundCreature), skin);
      dressPuppet(puppet, all);
      return [...new Set(puppet.draw().map((d) => d.texture).filter((t) => t.startsWith('outfit.winter.mitten')))];
    };
    expect(mittens('nubbin')).toEqual(['outfit.winter.mitten-red']);
    expect(mittens('wick')).toEqual(['outfit.winter.mitten-red']);
    expect(mittens('lantern')).toEqual(['outfit.winter.mitten']);
    expect(Object.keys(OWN_MITTENS)).toEqual(['lantern']);
    // Both pictures are painted files, loaded with the other lantern art.
    for (const f of ['outfits/winter/mitten.png', 'outfits/winter/mitten-red.png']) expect(existsSync(join('public/assets/lantern', f)), f).toBe(true);
  });

  it('swaps layers on a character and remembers the choice on the device', () => {
    const store = new Map<string, string>();
    const kv = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    const progress = new Progress(kv);
    expect(progress.outfitOf('lantern')).toEqual(seasonalDefault());
    const puppet = new Puppet(parseRig(roundCreature), 'lantern');
    dressPuppet(puppet, progress.outfitOf('lantern'));
    const textures = () => new Set(puppet.draw().map((d) => d.texture));
    // Before a child dresses it: the scarf only, as on the model sheet.
    expect(textures().has('outfit.winter.hat')).toBe(false);
    expect(textures().has('outfit.winter.scarf')).toBe(true);
    expect(textures().has('outfit.winter.mitten')).toBe(false);

    // The first tap in the Dress-up House puts everything on; the next takes the hat off.
    const all = swapLayers(progress.outfitOf('lantern'));
    expect(wornLabel(all)).toBe('hat,scarf,mittens');
    dressPuppet(puppet, all);
    expect(textures().has('outfit.winter.hat')).toBe(true);
    expect(textures().has('outfit.winter.mitten')).toBe(true);
    const next = swapLayers(all);
    expect(next.hat).toBe(false);
    progress.setOutfit('lantern', next);
    dressPuppet(puppet, progress.outfitOf('lantern'));
    expect(textures().has('outfit.winter.hat')).toBe(false);
    expect(wornLabel(next)).toBe('scarf,mittens');

    const again = new Progress(kv);
    expect(again.outfitOf('lantern').hat).toBe(false);
    expect(again.outfitOf('nubbin')).toEqual(seasonalDefault());
    again.setOutfit('not-a-skin', { hat: false, scarf: false, mittens: false });
    expect(again.outfitOf('nubbin')).toEqual(seasonalDefault());
    again.reset();
    expect(again.outfitOf('lantern')).toEqual(seasonalDefault());
  });

  it('never takes the knitted-on scarf off a plush model in the Dress-up cycle', () => {
    let worn = seasonalDefault();
    const seen = new Set<string>();
    for (let i = 0; i < 8; i++) {
      worn = swapLayers(worn, true);
      expect(worn.scarf).toBe(true);
      seen.add(wornLabel(worn));
    }
    expect([...seen].sort()).toEqual(['hat,scarf', 'hat,scarf,mittens', 'scarf', 'scarf,mittens']);
  });
});
