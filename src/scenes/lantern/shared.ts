import type Phaser from 'phaser';
import type { WordTiming } from '../../puppet/schema';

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
 * A soft band of pale light round a thing in a painting: it follows the
 * thing's box (rounded), brightest just outside the edge and gone `pad` away,
 * so the thing itself is not covered. The texture is the box plus `pad` on
 * every side. (Painted on a canvas with plain transparency: the same on every
 * renderer, and it keeps its pixels if the graphics context is lost.)
 */
export function haloTexture(scene: Phaser.Scene, width: number, height: number, pad: number): string {
  const w = Math.round(width + pad * 2);
  const h = Math.round(height + pad * 2);
  const key = `lantern.fx.halo-${w}x${h}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  // The band's middle line sits a little outside the box; wide strokes under narrow ones feather it both ways.
  const out = pad * 0.3;
  const reach = pad - out;
  const radius = Math.min(48, Math.min(width, height) / 2) + out;
  const [x0, y0, x1, y1] = [pad - out, pad - out, pad + width + out, pad + height + out];
  ctx.strokeStyle = 'rgba(255, 244, 204, 0.16)';
  ctx.lineJoin = 'round';
  for (const part of [1, 0.78, 0.56, 0.36, 0.18]) {
    ctx.lineWidth = 2 * reach * part;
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
