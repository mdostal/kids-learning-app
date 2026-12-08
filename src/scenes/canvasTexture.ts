import type Phaser from 'phaser';

const pow2 = (n: number): boolean => n > 0 && (n & (n - 1)) === 0;

/**
 * The canvas to paint for a picture of `width` x `height`. WebGL repeats a canvas texture whose
 * sides are both powers of two (Phaser picks REPEAT, not CLAMP_TO_EDGE, for those), so its
 * smoothing reaches round the edge: the bottom of a gradient bleeds into its top, a thin line
 * across the picture (founder playtest 2026-12-05, the tear under the top bar). An extra
 * column (two for a 1 px wide picture) makes the canvas not a power of two, so it is clamped;
 * the picture leaves it empty.
 */
export function clampSafeSize(width: number, height: number): { width: number; height: number } {
  if (!pow2(width) || !pow2(height)) return { width, height };
  let wide = width + 1;
  while (pow2(wide)) wide++;
  return { width: wide, height };
}

/**
 * A canvas texture for painting a picture in code: always use this, never
 * `scene.textures.createCanvas` (tests/unit/canvasTexture.test.ts). The picture is `width` x
 * `height` whatever canvas it is painted on (clampSafeSize), so paint and place it at that size.
 */
export function createCanvasTexture(scene: Phaser.Scene, key: string, width: number, height: number): Phaser.Textures.CanvasTexture | null {
  const size = clampSafeSize(width, height);
  const tex = scene.textures.createCanvas(key, size.width, size.height);
  if (tex && size.width !== width) tex.get().setSize(width, height);
  return tex;
}
