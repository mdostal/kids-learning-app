import type Phaser from 'phaser';
import { dressPuppet, wornTextures, type WornLayers } from '../../core/lantern/outfits';
import { recolorWool } from '../../core/lantern/wool';
import type { Puppet } from '../../puppet/puppet';
import { createCanvasTexture } from '../canvasTexture';

/** Paint the Cozy Shop colour copies the worn layers need (once per colour), from the loaded winter pictures. */
export function paintWool(scene: Phaser.Scene, worn: WornLayers): void {
  for (const t of wornTextures(worn)) {
    if (scene.textures.exists(t.key) || !scene.textures.exists(t.base)) continue;
    const src = scene.textures.get(t.base).getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    const tex = createCanvasTexture(scene, t.key, src.width, src.height);
    if (!tex) continue;
    const ctx = tex.getContext();
    ctx.drawImage(src, 0, 0);
    const img = ctx.getImageData(0, 0, src.width, src.height);
    recolorWool(img.data, t.color);
    ctx.putImageData(img, 0, 0);
    tex.refresh();
  }
}

/** Dress a puppet, its bought wool colours included. */
export function dressWorn(scene: Phaser.Scene, puppet: Puppet, worn: WornLayers): void {
  paintWool(scene, worn);
  dressPuppet(puppet, worn, (key) => scene.textures.exists(key));
}
