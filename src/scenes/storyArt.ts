import { hasPaintedStoryPicture, storyPicture } from './lantern/storyPictures';
/**
 * Story prop and keepsake sticker art (PANT-2382), shared by the home map
 * (prop on the snow, carried in the guide's paw, and in the friend's picture
 * bubble) and the sticker book's "Stories" page.
 *
 * Uses Nubbin's painted crimson mitten (`outfit.winter.mitten-red`, the colour he
 * wears once it is back on) when loaded in the lantern look, with a warm palette
 * fallback so the sticker book and tests always have a clear picture.
 */

import Phaser from 'phaser';
import { keepsakeFrame, STORY_PROPS_KEY } from '../core/lantern/assets';
import { Palette } from '../core/palette';

const MITTEN_TEX = 'outfit.winter.mitten-red';

function drawMittenFallback(g: Phaser.GameObjects.Graphics, r: number): void {
  g.fillStyle(Palette.berry, 1).fillRoundedRect(-r * 0.55, -r * 0.72, r * 1.1, r * 1.25, r * 0.48);
  g.fillCircle(-r * 0.62, r * 0.02, r * 0.3);
  g.fillStyle(Palette.cream, 1).fillRoundedRect(-r * 0.62, r * 0.34, r * 1.24, r * 0.38, r * 0.16);
  g.lineStyle(Math.max(2, r * 0.08), Palette.ink, 1)
    .strokeRoundedRect(-r * 0.55, -r * 0.72, r * 1.1, r * 1.25, r * 0.48)
    .strokeRoundedRect(-r * 0.62, r * 0.34, r * 1.24, r * 0.38, r * 0.16);
}

/** One story prop picture, centred on (0, 0) and about `size` px at its longest. */
export function storyPropArt(scene: Phaser.Scene, propKey: string, size: number): Phaser.GameObjects.Image | Phaser.GameObjects.Graphics {
  if (!propKey.includes('mitten')) {
    // The painting first: some story keys (`bowl`, `button`) are also names of flat-look textures.
    if (hasPaintedStoryPicture(scene, propKey)) return storyPicture(scene, propKey, size);
    if (scene.textures.exists(propKey)) {
      const img = scene.add.image(0, 0, propKey);
      return img.setScale(Math.min(size / img.width, size / img.height));
    }
    return storyPicture(scene, propKey, size);
  }
  if (scene.textures.exists(MITTEN_TEX)) {
    const img = scene.add.image(0, 0, MITTEN_TEX);
    return img.setScale(Math.min(size / img.width, size / img.height));
  }
  const g = scene.add.graphics();
  drawMittenFallback(g, size / 2);
  return g;
}

/** A keepsake sticker picture (a pair of mittens for Story 1), centred on (0, 0) and about `size` px wide. */
export function storyKeepsakeArt(scene: Phaser.Scene, keepsakeKey: string, size: number): Phaser.GameObjects.Container {
  if (!keepsakeKey.includes('mitten')) {
    if (hasPaintedStoryPicture(scene, keepsakeKey)) return scene.add.container(0, 0, [storyPicture(scene, keepsakeKey, size)]);
    if (scene.textures.exists(keepsakeKey)) {
      const img = scene.add.image(0, 0, keepsakeKey);
      img.setScale(Math.min(size / img.width, size / img.height));
      return scene.add.container(0, 0, [img]);
    }
    return scene.add.container(0, 0, [storyPicture(scene, keepsakeKey, size)]);
  }
  const half = size * 0.56;
  const left = storyPropArt(scene, keepsakeKey, half);
  const right = storyPropArt(scene, keepsakeKey, half);
  left.setPosition(-size * 0.22, 0);
  right.setPosition(size * 0.22, 0);
  if (left instanceof Phaser.GameObjects.Image) left.setAngle(-12);
  if (right instanceof Phaser.GameObjects.Image) right.setFlipX(true).setAngle(12);
  return scene.add.container(0, 0, [left, right]);
}

/**
 * An errand's keepsake sticker (PANT-2651: the firefly lantern), centred on (0, 0) and about
 * `size` px tall: its painting when loaded (its own file, or its frame of the story props), else a
 * little lit lantern drawn in code.
 */
export function errandKeepsakeArt(scene: Phaser.Scene, keepsakeKey: string, size: number): Phaser.GameObjects.Image | Phaser.GameObjects.Graphics {
  if (scene.textures.exists(keepsakeKey)) {
    const img = scene.add.image(0, 0, keepsakeKey);
    return img.setScale(Math.min(size / img.width, size / img.height));
  }
  const frame = keepsakeFrame(keepsakeKey);
  if (frame !== undefined && scene.textures.exists(STORY_PROPS_KEY)) return scene.add.image(0, 0, STORY_PROPS_KEY, frame).setDisplaySize(size, size);
  const r = size / 2;
  const g = scene.add.graphics();
  if (keepsakeKey === 'lantern.sticker.tea-set') {
    // PANT-2652: a little teapot on a checked blanket.
    g.fillStyle(0xd9534f, 1).fillRoundedRect(-r * 0.9, r * 0.45, r * 1.8, r * 0.4, r * 0.1);
    g.fillStyle(0xfff6d8, 1).fillRect(-r * 0.6, r * 0.45, r * 0.3, r * 0.4).fillRect(0, r * 0.45, r * 0.3, r * 0.4);
    g.fillStyle(0x8fc1e3, 1).fillEllipse(0, r * 0.05, r * 1.1, r * 0.85).fillRoundedRect(-r * 0.2, -r * 0.5, r * 0.4, r * 0.2, r * 0.08);
    g.lineStyle(Math.max(2, r * 0.08), Palette.ink, 1).strokeEllipse(0, r * 0.05, r * 1.1, r * 0.85).strokeCircle(r * 0.62, 0, r * 0.18);
    g.lineBetween(-r * 0.55, -r * 0.05, -r * 0.85, -r * 0.3);
    return g;
  }
  if (keepsakeKey === 'lantern.sticker.lantern-post') {
    // PANT-2652: a lit lantern on a wooden post.
    g.fillStyle(0xffe9a8, 0.35).fillCircle(0, -r * 0.45, r * 0.55);
    g.fillStyle(0x6b4a2b, 1).fillRect(-r * 0.1, -r * 0.4, r * 0.2, r * 1.3).fillRect(-r * 0.4, -r * 0.82, r * 0.8, r * 0.12);
    g.fillStyle(0xffd36b, 1).fillRoundedRect(-r * 0.24, -r * 0.7, r * 0.48, r * 0.5, r * 0.1);
    g.lineStyle(Math.max(2, r * 0.07), Palette.ink, 1).strokeRoundedRect(-r * 0.24, -r * 0.7, r * 0.48, r * 0.5, r * 0.1);
    return g;
  }
  g.fillStyle(0xffe9a8, 0.35).fillCircle(0, r * 0.12, r * 0.9);
  g.lineStyle(Math.max(2, r * 0.08), Palette.ink, 1).strokeCircle(0, -r * 0.78, r * 0.16);
  g.fillStyle(0x6b4a2b, 1).fillRoundedRect(-r * 0.42, -r * 0.62, r * 0.84, r * 0.2, r * 0.08).fillRoundedRect(-r * 0.46, r * 0.62, r * 0.92, r * 0.2, r * 0.08);
  g.fillStyle(0xffd36b, 1).fillRoundedRect(-r * 0.36, -r * 0.44, r * 0.72, r * 1.08, r * 0.18);
  g.fillStyle(0xfff6d8, 1).fillCircle(0, r * 0.1, r * 0.18);
  g.lineStyle(Math.max(2, r * 0.07), Palette.ink, 1).strokeRoundedRect(-r * 0.36, -r * 0.44, r * 0.72, r * 1.08, r * 0.18);
  return g;
}
