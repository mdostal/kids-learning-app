import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ACTIVITY_KINDS, signLook, WORLDS, zonesOf } from '../../src/core/worlds';
import { GAME_KINDS, GAME_LIST, gameCard, gameFamily, gameKind, gamePicture, KIND_FAMILIES } from '../../src/core/gameList';
import { PaletteHex } from '../../src/core/palette';
import { KIND_ICON_TEX, STICKER_TEX } from '../../src/scenes/stickers';

// Playtest Epic 2, check C7 (PANT-2042): every game is of one kind, every kind
// has its own icon family, and every sign wears its own kind's family.

const src = (path: string) => readFileSync(path, 'utf8');

const spots = WORLDS.flatMap((w) => zonesOf(w).flatMap((z) => z.activities.filter((a) => a.kind).map((spot) => ({ world: w.id, spot, kind: spot.kind! }))));

describe('game kinds and icon families (C7)', () => {
  it('every game has a kind, and every kind has a game', () => {
    for (const kind of ACTIVITY_KINDS) expect(GAME_KINDS, kind).toContain(gameKind(kind));
    const used = new Set(ACTIVITY_KINDS.map(gameKind));
    for (const k of GAME_KINDS) expect(used.has(k), `kind "${k}" has no game`).toBe(true);
  });

  it('every kind has an icon family: a label, its own emblem art and a palette ring', () => {
    expect(Object.keys(KIND_FAMILIES).sort()).toEqual([...GAME_KINDS].sort());
    for (const k of GAME_KINDS) {
      const f = KIND_FAMILIES[k];
      expect(f.kind).toBe(k);
      expect(f.label, k).toMatch(/^[A-Z][a-z]+$/);
      expect(f.icon).toBe(`kind-${k}`);
      expect(KIND_ICON_TEX[f.icon], f.icon).toBeTruthy();
      expect(existsSync(`docs/art/${f.icon}.svg`), f.icon).toBe(true);
      expect(PaletteHex[f.ring], f.ring).toBeDefined();
    }
  });

  it('no two different kinds share an icon, a ring colour or a label', () => {
    const families = GAME_KINDS.map((k) => KIND_FAMILIES[k]);
    for (const field of ['icon', 'ring', 'label'] as const) {
      const seen = families.map((f) => f[field]);
      expect(new Set(seen).size, field).toBe(seen.length);
    }
    const textures = Object.values(KIND_ICON_TEX);
    expect(new Set(textures).size).toBe(textures.length);
    // An emblem is only ever a kind's badge, never a game's own picture.
    for (const t of textures) expect(Object.values(STICKER_TEX), t).not.toContain(t);
  });

  it('no two different kinds share a game picture, so look-alike signs are the same kind of game', () => {
    const kindOf = new Map<string, string>();
    for (const kind of ACTIVITY_KINDS) {
      const g = GAME_LIST[kind];
      for (const picture of [g.picture, ...Object.values(g.pictureIn ?? {})] as string[]) {
        const other = kindOf.get(picture);
        expect(other === undefined || other === g.kind, `"${picture}" is shown by a ${other} game and by ${kind} (${g.kind})`).toBe(true);
        kindOf.set(picture, g.kind);
      }
    }
  });

  it("every sign uses its own game's picture and its kind's family", () => {
    expect(spots.length).toBeGreaterThan(0);
    for (const { world, spot, kind } of spots) {
      const look = signLook(world, spot);
      expect(look.picture, `${world}/${spot.id}`).toBe(gamePicture(kind, world));
      expect(look.family, `${world}/${spot.id}`).toBe(gameFamily(kind));
      expect(look.family!.kind, `${world}/${spot.id}`).toBe(GAME_LIST[kind].kind);
    }
    for (const kind of ACTIVITY_KINDS) expect(gameCard(kind).family).toBe(gameFamily(kind));
  });

  it('every place that shows a game draws it with its kind badge', () => {
    const world = src('src/scenes/WorldScene.ts');
    // Signs only come from signLook, and the ask card wears the badge.
    expect(world).toMatch(/signTexture\(this, signLook\(/);
    expect(world).not.toMatch(/signTexture\(this, (?!signLook\()/);
    expect(world).toMatch(/badge: badgeTexture\(this, gameFamily\(kind\)/);
    // The Lantern home map shows a painted medallion for each game, with the kind's badge drawn on it.
    const home = src('src/scenes/lantern/HomeScene.ts');
    expect(home).toMatch(/gameSignKey\(spot\.id\)/);
    expect(home).toMatch(/badgeTexture\(this, gameFamily\(spot\.kind!\), \d+\)/);
    expect(home).toMatch(/badge: badgeTexture\(this, gameFamily\(kind\)/);
    expect(src('src/scenes/activities/ActivityScene.ts')).toMatch(/badgeTexture\(this, family/);
    const sign = src('src/scenes/spotSign.ts');
    expect(sign).toMatch(/drawBadge\(/);
    expect(sign).toMatch(/KIND_ICON_TEX\[family\.icon\]/);
  });
});
