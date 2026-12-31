import type Phaser from 'phaser';
import { patternStamp } from '../../core/lantern/loom';
import { fabricKey, mountsOf, dressPuppet, wornTextures, type WornLayers } from '../../core/lantern/outfits';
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

// Repaint one canvas per skin, even across profile switches and long play sessions.
const painted = new WeakMap<Phaser.Textures.CanvasTexture, string>();
function printHat(scene: Phaser.Scene, skin: string, recipe: string) {
  const base = mountsOf('hat')[0].texture;
  if (!scene.textures.exists(base)) return;
  const key = fabricKey(skin);
  const src = scene.textures.get(base).getSourceImage() as HTMLImageElement;
  const { width, height } = src;
  const tex = scene.textures.exists(key) ? scene.textures.get(key) as Phaser.Textures.CanvasTexture
    : createCanvasTexture(scene, key, width, height);
  if (!tex || painted.get(tex) === recipe) return;
  const ctx = tex.getContext();
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, width, height);
  const stamp = patternStamp(recipe);
  recolorWool(img.data, '0x000000', i => stamp(i % width / width, Math.floor(i / width) / height));
  ctx.putImageData(img, 0, 0);
  tex.refresh();
  painted.set(tex, recipe);
}

/** Dress a puppet, its bought wool colours included. */
export function dressWorn(scene: Phaser.Scene, puppet: Puppet, worn: WornLayers): void {
  const shown = wornOn(puppet.skin, worn);
  paintWool(scene, shown);
  if (shown.hat && shown.fabric) printHat(scene, puppet.skin, shown.fabric);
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
