/**
 * Bakes the footprint textures once per game (PANT-2632, plan §3): a soft dimple with a lighter rim
 * for every surface and print shape, pointing along +x (the walking direction).
 */
import type Phaser from 'phaser';
import { PRINT_STYLE, PRINT_TEX, printTextureKey, type FootSurface, type PrintShape } from '../../core/lantern/footprints';
import { createCanvasTexture } from '../canvasTexture';

const SHAPES: readonly PrintShape[] = ['dimple', 'paw', 'boot'];

const rgba = (color: number, a: number): string => `rgba(${(color >> 16) & 255}, ${(color >> 8) & 255}, ${color & 255}, ${a})`;

function dimple(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, color: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, rgba(color, 1));
  g.addColorStop(0.62, rgba(color, 0.78));
  // The lighter rim of packed snow or sand round the hollow.
  g.addColorStop(0.86, 'rgba(255, 255, 255, 0.35)');
  g.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function ensureFootprintTextures(scene: Phaser.Scene): void {
  const { width: w, height: h } = PRINT_TEX;
  for (const surface of ['snow', 'sand'] as const satisfies readonly Exclude<FootSurface, 'none'>[]) {
    const { color } = PRINT_STYLE[surface];
    for (const shape of SHAPES) {
      const key = printTextureKey(surface, shape);
      if (scene.textures.exists(key)) continue;
      const tex = createCanvasTexture(scene, key, w, h);
      if (!tex) continue;
      const ctx = tex.getContext();
      if (shape === 'dimple') {
        dimple(ctx, w / 2, h / 2, w / 2 - 1, h / 2 - 1, color);
      } else if (shape === 'paw') {
        // A round pad with three toe beans ahead of it.
        dimple(ctx, w * 0.4, h / 2, h * 0.42, h * 0.4, color);
        for (const dy of [-0.3, 0, 0.3]) dimple(ctx, w * 0.78, h / 2 + dy * h, h * 0.17, h * 0.16, color);
      } else {
        // A round-toed felt boot: wide toe, narrower heel.
        dimple(ctx, w * 0.62, h / 2, w * 0.34, h / 2 - 1, color);
        dimple(ctx, w * 0.24, h / 2, w * 0.2, h * 0.36, color);
      }
      tex.refresh();
    }
  }
}
