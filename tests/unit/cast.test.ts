import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANTERN_ASSETS } from '../../src/core/lantern/assets';
import {
  CAST,
  CORE_RESIDENTS,
  FIRST_FRIEND_ID,
  GUIDE_ID,
  SPECIES_CATALOG,
  castMembersBySpecies,
  findCastMember,
} from '../../src/core/lantern/cast';
import { plushSpecFor } from '../../src/core/lantern/plushSprites';
import { CAST_SKINS, DEFAULT_SKIN, roundCreature } from '../../src/lantern/rig';
import { Puppet } from '../../src/puppet/puppet';
import { parseRig } from '../../src/puppet/schema';

const ROOT = join(__dirname, '../../public/assets/lantern');
const rig = parseRig(roundCreature);
const assetMap = new Map(LANTERN_ASSETS.map((a) => [a.key, a.file]));

function pngSize(file: string): { w: number; h: number } {
  const b = readFileSync(join(ROOT, file));
  expect(b.toString('ascii', 12, 16), file).toBe('IHDR');
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

describe('W2 cast: first five residents and Nubbin redrawn as the first friend (PANT-2142)', () => {
  it('enumerates the five Family A core residents with distinct ids, main colors, and silhouettes', () => {
    expect(CORE_RESIDENTS).toHaveLength(5);
    expect(CORE_RESIDENTS.map((r) => r.id)).toEqual(['lantern', 'puff', 'sprout', 'plum', 'pip']);

    const ids = new Set(CORE_RESIDENTS.map((r) => r.id));
    const colors = new Set(CORE_RESIDENTS.map((r) => r.mainColor.toLowerCase()));
    const silhouettes = new Set(CORE_RESIDENTS.map((r) => r.silhouette));
    expect(ids.size).toBe(5);
    expect(colors.size).toBe(5);
    expect(silhouettes.size).toBe(5);

    for (const resident of CORE_RESIDENTS) {
      expect(resident.family).toBe('A');
      expect(resident.mainColor).toMatch(/^#[0-9A-Fa-f]{6}$/);
      expect(resident.silhouette.length).toBeGreaterThan(5);
      expect(CAST_SKINS).toContain(resident.id);
    }
  });

  it('defines Nubbin as the first friend, separate from the guide (lantern)', () => {
    expect(GUIDE_ID).toBe(DEFAULT_SKIN);
    expect(FIRST_FRIEND_ID).toBe('nubbin');
    expect(FIRST_FRIEND_ID).not.toBe(GUIDE_ID);

    const guide = findCastMember(GUIDE_ID);
    const nubbin = findCastMember(FIRST_FRIEND_ID);
    expect(guide?.role).toBe('guide');
    expect(nubbin?.role).toBe('friend');
    expect(nubbin?.isFirstFriend).toBe(true);
    expect(nubbin?.mainColor).not.toBe(guide?.mainColor);
    expect(nubbin?.silhouette).not.toBe(guide?.silhouette);
    expect(CAST_SKINS).toContain('nubbin');
  });

  it('uses a mix of bead-eye and large-eye creatures, and each skin binds matching eye textures', () => {
    const styles = new Set(CAST.map((m) => m.eyeStyle));
    expect(styles.has('bead')).toBe(true);
    expect(styles.has('large')).toBe(true);

    // All five large-eye states share one exact box size so blinking never shifts position.
    const largeSizes = ['open', 'half', 'closed', 'happy', 'wide'].map((s) => pngSize(assetMap.get(`face3d.eye_large_${s}`)!));
    for (const sz of largeSizes) expect(sz).toEqual(largeSizes[0]);

    for (const member of CAST) {
      const skin = roundCreature.skins[member.id] as Record<string, { texture: string } | null>;
      expect(skin, member.id).toBeDefined();
      const expectedPrefix = member.eyeStyle === 'large' ? 'face3d.eye_large_' : 'face3d.eye_';
      for (const state of ['open', 'half', 'closed', 'happy', 'wide']) {
        expect(skin[`eye.${state}`]?.texture, `${member.id}.eye.${state}`).toBe(`${expectedPrefix}${state}`);
      }
    }
  });

  it('every cast member has art on disk (cohesive plush atlas or legacy parts) and renders on the shared round-creature rig', () => {
    const requiredParts = ['body', 'head', 'earL', 'earR', 'armL', 'armR', 'legL', 'legR', 'tail'] as const;
    for (const member of CAST) {
      const plush = plushSpecFor(member.id);
      if (plush) {
        const file = assetMap.get(plush.key);
        expect(file, `missing plush atlas entry for ${plush.key}`).toBe(plush.file);
        expect(existsSync(join(ROOT, file!)), `missing plush WebP on disk: ${file}`).toBe(true);
      } else {
        for (const part of requiredParts) {
          const key = `${member.id}.${part}`;
          const file = assetMap.get(key);
          expect(file, `missing asset entry for ${key}`).toBeDefined();
          expect(existsSync(join(ROOT, file!)), `missing PNG on disk: ${file}`).toBe(true);
        }
      }

      const puppet = new Puppet(rig, member.id, { seed: 1 });
      puppet.setBase('walk', 0);
      puppet.update(0.16, { vx: 120, ax: 0, held: false });
      const drawList = puppet.draw();
      expect(drawList.length, `${member.id} draw list`).toBeGreaterThanOrEqual(requiredParts.length);
    }
  });

  it('gives every cast member a distinct personal name and a valid creature species across 9 species', () => {
    expect(CAST).toHaveLength(12);
    expect(Object.keys(SPECIES_CATALOG)).toHaveLength(9);

    const names = new Set(CAST.map((m) => m.name));
    expect(names.size).toBe(12);

    for (const member of CAST) {
      const spec = SPECIES_CATALOG[member.speciesId];
      expect(spec, `missing species ${member.speciesId}`).toBeDefined();
      expect(member.species).toBe(spec.singular);
      expect(member.speciesPlural).toBe(spec.plural);
      expect(member.speciesTagline).toBe(spec.tagline);
      expect(member.variantNote.length).toBeGreaterThan(10);
    }

    const lanternSprites = castMembersBySpecies('lantern_sprite').map((m) => m.id);
    expect(lanternSprites).toEqual(['lantern', 'wick', 'glim', 'pipkin']);

    const nubbin = findCastMember('nubbin');
    expect(nubbin?.speciesId).toBe('lop_bunny');
    expect(nubbin?.species).toBe('Lop-Eared Bunny');

    const groupCounts = CAST.reduce<Record<string, number>>((acc, m) => {
      acc[m.group] = (acc[m.group] ?? 0) + 1;
      return acc;
    }, {});
    expect(groupCounts).toEqual({
      lantern_sprites: 4,
      hollow_spirits: 4,
      meadow_woodland: 4,
    });
  });
});
