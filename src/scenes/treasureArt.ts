/**
 * The picture of a world treasure (W12, PANT-1781): a coin, a ring or a star.
 * Coins and stars reuse the art the game already has; the ring is drawn in code
 * from the palette, like the other pieces that change in play. Shared by the home
 * map (where they lie on the ground) and the sticker book's Treasures page.
 */

import Phaser from 'phaser';
import { Palette } from '../core/palette';
import type { TreasureKind } from '../core/lantern/worldTreasures';
import { Tex } from './textures';

/** A gold band with a little berry gem, drawn about (0, 0) at radius `r`. */
export function drawRing(g: Phaser.GameObjects.Graphics, r: number): void {
  g.lineStyle(r * 0.4, Palette.gold, 1).strokeCircle(0, 0, r * 0.58);
  g.fillStyle(Palette.berry, 1).fillCircle(0, -r * 0.62, r * 0.26);
  g.lineStyle(Math.max(2, r * 0.07), Palette.ink, 1).strokeCircle(0, -r * 0.62, r * 0.26);
}

/** One treasure's picture, centred on (0, 0) and about `size` px at its longest. */
export function treasureArt(scene: Phaser.Scene, kind: TreasureKind, size: number): Phaser.GameObjects.Image | Phaser.GameObjects.Graphics {
  if (kind === 'ring') {
    const g = scene.add.graphics();
    drawRing(g, size / 2);
    return g;
  }
  const img = scene.add.image(0, 0, kind === 'coin' ? Tex.Gelt : Tex.Star);
  return img.setScale(Math.min(size / img.width, size / img.height));
}
