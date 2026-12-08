import { readFileSync, readdirSync } from 'node:fs';
import type Phaser from 'phaser';
import { describe, expect, it } from 'vitest';
import { clampSafeSize, createCanvasTexture } from '../../src/scenes/canvasTexture';

// PANT-2034 (playtest C1): WebGL repeats a power-of-two canvas, so its smoothing wraps round the
// edge and a gradient's bottom shows as a line across its top. Every code-painted canvas is
// clamp-safe (src/scenes/canvasTexture.ts).
const pow2 = (n: number) => n > 0 && (n & (n - 1)) === 0;

describe('canvas textures painted in code', () => {
  it('a power-of-two picture is painted on a canvas that is not, and the rest keep their size', () => {
    for (const [w, h] of [
      [1, 1],
      [4, 64],
      [128, 128],
      [256, 32],
    ]) {
      const size = clampSafeSize(w, h);
      expect(pow2(size.width) && pow2(size.height), `${w}x${h}`).toBe(false);
      expect(size.width).toBeGreaterThanOrEqual(w);
      expect(size.height).toBeGreaterThanOrEqual(h);
    }
    for (const [w, h] of [
      [132, 140],
      [128, 130],
      [100, 64],
    ])
      expect(clampSafeSize(w, h)).toEqual({ width: w, height: h });
  });

  it('the picture keeps the size asked for when its canvas is wider', () => {
    const made: { key: string; w: number; h: number; frame?: [number, number] }[] = [];
    const scene = {
      textures: {
        createCanvas: (key: string, w: number, h: number) => {
          const rec: (typeof made)[number] = { key, w, h };
          made.push(rec);
          return { get: () => ({ setSize: (fw: number, fh: number) => (rec.frame = [fw, fh]) }) };
        },
      },
    } as unknown as Phaser.Scene;
    expect(createCanvasTexture(scene, 'glow', 128, 128)).not.toBeNull();
    expect(createCanvasTexture(scene, 'sign', 132, 140)).not.toBeNull();
    expect(made).toEqual([
      { key: 'glow', w: 129, h: 128, frame: [128, 128] },
      { key: 'sign', w: 132, h: 140 },
    ]);
  });

  it('nothing calls scene.textures.createCanvas itself: every canvas goes through createCanvasTexture', () => {
    // A raw call could be power of two by chance (a halo or a star whose size happens to be 64x64),
    // so the rule is no raw call at all, not only none with power-of-two sizes written out.
    const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts') && f !== 'scenes/canvasTexture.ts');
    expect(files.length).toBeGreaterThan(50);
    for (const f of files) expect(readFileSync(`src/${f}`, 'utf8'), `src/${f} makes a canvas texture without createCanvasTexture`).not.toMatch(/textures\s*\.\s*createCanvas\s*\(/);
  });
});
