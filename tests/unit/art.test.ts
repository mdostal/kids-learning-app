import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hexToInt, Palette, PaletteHex } from '../../src/core/palette';
import { HUB, WORLDS } from '../../src/core/worlds';

const ART_DIR = 'docs/art';
const svgs = readdirSync(ART_DIR).filter((f) => f.endsWith('.svg'));

describe('the one default look (docs/art)', () => {
  it('palette colors are valid and converted for Phaser', () => {
    expect(Object.keys(Palette).length).toBeGreaterThan(10);
    expect(Palette.sky).toBe(0xbfe8ff);
    expect(() => hexToInt('red')).toThrow();
  });

  it('every SVG uses only palette colors', () => {
    const allowed = new Set(Object.values(PaletteHex).map((h) => h.toLowerCase()));
    for (const f of svgs) {
      const colors = readFileSync(`${ART_DIR}/${f}`, 'utf8').match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
      for (const c of colors) expect(allowed.has(c.toLowerCase()), `${f} uses ${c}, which is not in palette.json`).toBe(true);
    }
  });

  it('the app loads every SVG in docs/art, and nothing from anywhere else', () => {
    const src = readFileSync('src/scenes/textures.ts', 'utf8');
    const imported = [...src.matchAll(/from '\.\.\/\.\.\/docs\/art\/([a-z-]+\.svg)\?url'/g)].map((m) => m[1]).sort();
    expect(imported).toEqual([...svgs].sort());
    expect(src).not.toMatch(/generateTexture|fillCircle/); // no second, code-drawn look
  });

  it('no picture is recolored with a tint: the Canvas renderer skips tints, so two choices would look the same', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(50);
    for (const f of files) expect(readFileSync(`src/${f}`, 'utf8'), `src/${f} tints a picture`).not.toMatch(/\.setTint(Fill)?\(|\.tint\s*=[^=]|\btint\s*:/);
  });

  it('nothing is drawn with a feature only one renderer has: the everyday tests run on Canvas and the tablets on WebGL', () => {
    // Blend modes, effects, custom pipelines, shaders, meshes, lights and bitmap masks draw on WebGL only
    // (or differently on Canvas), so the fast test run would pass on something a child never sees, or the
    // other way round. A geometry mask and a dynamic texture work the same on both and are fine.
    const oneRendererOnly = /\.setBlendMode\(|\bblendMode\s*[:=][^=]|\.(pre|post)FX\b|\.set(Post)?Pipeline\(|BitmapMask|\.add\.(shader|mesh|plane|rope|pointlight)\(|Light2D|\.lights\./;
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(50);
    for (const f of files) expect(readFileSync(`src/${f}`, 'utf8'), `src/${f} uses a feature only one renderer draws`).not.toMatch(oneRendererOnly);
  });

  it('there is one guide and no character picker at first launch', () => {
    const guides = svgs.filter((f) => f.startsWith('guide'));
    expect(guides.sort()).toEqual(['guide-talk.svg', 'guide.svg']);
  });

  it('hub and worlds take their colors from the palette', () => {
    const palette = new Set(Object.values(Palette));
    for (const place of [HUB, ...WORLDS]) {
      expect(palette.has(place.sky)).toBe(true);
      expect(palette.has(place.ground)).toBe(true);
    }
    for (const w of WORLDS) expect(palette.has(w.door)).toBe(true);
  });

  it('the style guide documents the look', () => {
    const readme = readFileSync(`${ART_DIR}/README.md`, 'utf8');
    expect(readme).toMatch(/Nubbin/);
    for (const f of svgs) expect(readme, `docs/art/README.md should mention ${f}`).toContain(f);
  });
});
