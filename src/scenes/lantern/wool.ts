import type Phaser from 'phaser';
import { dressPuppet, wornTextures, type WornLayers } from '../../core/lantern/outfits';
import { wornOn } from '../../core/lantern/plushSprites';
import { recolorWool, woolKey } from '../../core/lantern/wool';
import type { Puppet } from '../../puppet/puppet';
import { knitLayers } from './knitArt';
import { createCanvasTexture } from '../canvasTexture';

/** The texture key of `base` knitted in `color`, painted from the loaded picture on first use (`base` when it is not loaded). */
export function woolTexture(scene: Phaser.Scene, base: string, color: string): string {
  const key = woolKey(base, color);
  if (scene.textures.exists(key)) return key;
  if (!scene.textures.exists(base)) return base;
  const src = scene.textures.get(base).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
  const tex = createCanvasTexture(scene, key, src.width, src.height);
  if (!tex) return base;
  const ctx = tex.getContext();
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, src.width, src.height);
  recolorWool(img.data, color);
  ctx.putImageData(img, 0, 0);
  tex.refresh();
  return key;
}

/** Paint the Cozy Shop colour copies the worn layers need (once per colour), from the loaded winter pictures. */
export function paintWool(scene: Phaser.Scene, worn: WornLayers): void {
  for (const t of wornTextures(worn)) woolTexture(scene, t.base, t.color);
}

/** Dress a puppet, its bought wool colours included (no mittens on a plush that has no mitten art: wornOn). */
export function dressWorn(scene: Phaser.Scene, puppet: Puppet, worn: WornLayers): void {
  const shown = wornOn(puppet.skin, worn);
  paintWool(scene, shown);
  dressPuppet(puppet, shown, (key) => scene.textures.exists(key));
  const k = shown.knit;
  if (!k) return;
  const { top, neck } = knitLayers(scene, puppet.skin, k);
  for (const slot of ['hat', 'scarf']) {
    const base = puppet.coverOf(slot);
    const texture = slot === 'hat' ? top : neck;
    if (base && (slot === 'hat' ? k.hat : k.stripes.length) && scene.textures.exists(texture)) {
      puppet.setCover(slot, { ...base, texture, ox: 0.5, oy: 150 / 240 });
    }
  }
}
