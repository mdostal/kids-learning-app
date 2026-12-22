import type Phaser from 'phaser';
import type { WordTiming } from '../../puppet/schema';
import { createCanvasTexture } from '../canvasTexture';

/** Rough word timings, so the mouth moves with a spoken line until recorded voice carries real ones. */
export function paceWords(text: string): WordTiming[] {
  let t = 0;
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      const len = 0.12 + 0.07 * w.replace(/[^a-z]/gi, '').length;
      const out = { w, t0: t, t1: t + len };
      t += len + 0.12;
      return out;
    });
}

/**
 * A line of warm light round a thing in a painting: it follows the thing's
 * box (rounded), just outside its edge, and its glow is gone `pad` away, so
 * the thing itself is not covered. The texture is the box plus `pad` on
 * every side. (Painted on a canvas with plain transparency: the same on every
 * renderer, and it keeps its pixels if the graphics context is lost.)
 */
export function haloTexture(scene: Phaser.Scene, width: number, height: number, pad: number): string {
  const w = Math.round(width + pad * 2);
  const h = Math.round(height + pad * 2);
  const key = `lantern.fx.halo-${w}x${h}`;
  if (scene.textures.exists(key)) return key;
  const tex = createCanvasTexture(scene, key, w, h)!;
  const ctx = tex.getContext();
  // A thin bright line just outside the box, with a soft warm glow spreading from it (the canvas's
  // own shadow blur): it reads as light on the wall, not as a frame.
  const out = pad * 0.22;
  const radius = Math.min(48, Math.min(width, height) / 2) + out;
  const [x0, y0, x1, y1] = [pad - out, pad - out, pad + width + out, pad + height + out];
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(255, 214, 110, 1)';
  for (const [line, blur, alpha] of [
    [7, pad * 0.75, 0.16],
    [6, pad * 0.55, 0.18],
    [4, pad * 0.35, 0.24],
    [2, pad * 0.18, 0.45],
  ] as const) {
    ctx.lineWidth = line;
    ctx.shadowBlur = blur;
    ctx.strokeStyle = `rgba(255, 244, 204, ${alpha})`;
    // A rounded box drawn by hand: older tablets have no roundRect.
    ctx.beginPath();
    ctx.moveTo(x0 + radius, y0);
    ctx.arcTo(x1, y0, x1, y1, radius);
    ctx.arcTo(x1, y1, x0, y1, radius);
    ctx.arcTo(x0, y1, x0, y0, radius);
    ctx.arcTo(x0, y0, x1, y0, radius);
    ctx.closePath();
    ctx.stroke();
  }
  tex.refresh();
  return key;
}
