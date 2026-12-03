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
 * A soft ring of warm light, the size of a thing in a painting plus `pad` on
 * every side: clear in the middle so the thing itself is not covered, brightest
 * just outside it, gone at the rim. (Painted on a canvas: plain transparency,
 * the same on every renderer, and it keeps its pixels if the graphics context is lost.)
 */
export function haloTexture(scene: Phaser.Scene, width: number, height: number, pad: number): string {
  const w = Math.round(width + pad * 2);
  const h = Math.round(height + pad * 2);
  const key = `lantern.fx.halo-${w}x${h}`;
  if (scene.textures.exists(key)) return key;
  const tex = scene.textures.createCanvas(key, w, h)!;
  const ctx = tex.getContext();
  // A round gradient, squashed to the box.
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(w / 2, h / 2);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  const inner = Math.min(width / w, height / h);
  grad.addColorStop(0, 'rgba(255, 224, 138, 0.05)');
  grad.addColorStop(Math.max(0.2, inner - 0.28), 'rgba(255, 224, 138, 0.1)');
  grad.addColorStop(Math.min(0.9, inner + 0.02), 'rgba(255, 224, 138, 0.7)');
  grad.addColorStop(1, 'rgba(255, 224, 138, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
  tex.refresh();
  return key;
}
