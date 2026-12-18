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
    const imported = [...src.matchAll(/from '\.\.\/\.\.\/docs\/art\/([a-z-]+\.svg)\?(?:url|raw)'/g)].map((m) => m[1]).sort();
    expect(imported).toEqual([...svgs].sort());
    // A picture inlined into the script (?raw, inlineSvg) goes through btoa, which takes plain ASCII only.
    const inlined = [...src.matchAll(/from '\.\.\/\.\.\/docs\/art\/([a-z-]+\.svg)\?raw'/g)].map((m) => m[1]);
    expect(inlined.length).toBeGreaterThan(0);
    for (const f of inlined) expect(readFileSync(`${ART_DIR}/${f}`, 'utf8'), `${f} is not plain ASCII`).not.toMatch(/[^\t\n\r\x20-\x7e]/);
    expect(src).not.toMatch(/generateTexture|fillCircle/); // no second, code-drawn look
  });

  it('no picture is recolored with a tint: the Canvas renderer skips tints, so two choices would look the same', () => {
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(50);
    for (const f of files) expect(readFileSync(`src/${f}`, 'utf8'), `src/${f} tints a picture`).not.toMatch(/\.setTint(Fill)?\(|\.tint\s*=[^=]|\btint\s*:/);
  });

  it('nothing is drawn with a feature only one renderer has: the everyday tests run on Canvas and the tablets on WebGL', () => {
    // Blend modes, effects, custom pipelines, shaders, meshes, lights, bitmap masks, gradient fills,
    // nine-slice pictures and four-corner alpha draw on WebGL only (or differently on Canvas), so the
    // fast test run would pass on something a child never sees, or the other way round. A geometry
    // mask and a dynamic texture work the same on both and are fine.
    const oneRendererOnly = [
      /\.setBlendMode\(/,
      /\bblendMode\s*[:=][^=]/,
      /\.(pre|post)FX\b/,
      /\.set(Post)?Pipeline\(/,
      /BitmapMask/,
      /\.(add|make)\.(shader|mesh|plane|rope|pointlight|nineslice)\(/,
      /Light2D/,
      /\.lights\.(enable|addLight|addPointLight|setAmbientColor)\(/,
      /GradientStyle\(/,
      /\.setAlpha\([^()]*,/,
      /\balpha(Top|Bottom)(Left|Right)\b/,
    ];
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(50);
    const found: string[] = [];
    for (const f of files) {
      readFileSync(`src/${f}`, 'utf8')
        .split('\n')
        .forEach((text, n) => {
          const code = text.replace(/\/\/.*$/, '').replace(/^\s*\*.*$/, ''); // a comment may name one
          if (oneRendererOnly.some((re) => re.test(code))) found.push(`src/${f}:${n + 1}: ${text.trim()}`);
        });
    }
    expect(found).toEqual([]);
  });

  it('every browser test goes through the shared test, which checks the renderer and the GPU on each one', () => {
    const specs = readdirSync('tests/e2e').filter((f) => f.endsWith('.spec.ts'));
    expect(specs.length).toBeGreaterThan(10);
    for (const f of specs) {
      const src = readFileSync(`tests/e2e/${f}`, 'utf8');
      expect(src, `tests/e2e/${f} must import test from ./test`).toMatch(/import \{[^}]*\btest\b[^}]*\} from '\.\/test';/);
      expect(src, `tests/e2e/${f} takes test straight from Playwright`).not.toMatch(/import \{[^}]*\btest\b[^}]*\} from '@playwright\/test';/);
    }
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
