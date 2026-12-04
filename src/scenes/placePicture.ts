import Phaser from 'phaser';
import { Palette } from '../core/palette';
import type { PlaceDef } from '../core/places';
import { numberStyle } from './activities/common';
import { STICKER_TEX } from './stickers';

/**
 * A place's own picture on a white disc of radius `inner`: a sticker of the
 * place, or one big numeral. Drawn the same on the picture map and on the
 * place's door at home, so a child learns one symbol per place. Returns what
 * it added (the disc, then the picture), for the caller to name or put at a depth.
 */
export function addPlacePicture(scene: Phaser.Scene, place: PlaceDef, at: { x: number; y: number }, inner: number): [Phaser.GameObjects.Arc, Phaser.GameObjects.Image | Phaser.GameObjects.Text] {
  const disc = scene.add.circle(at.x, at.y, inner, Palette.white);
  // The biggest square that stays on the disc whatever the art's shape.
  const fit = inner * Math.SQRT2;
  if ('numeral' in place.picture) {
    const text = scene.add.text(at.x, at.y, place.picture.numeral, numberStyle(Math.round(fit * 1.05))).setOrigin(0.5);
    if (text.width > fit) text.setScale(fit / text.width);
    return [disc, text];
  }
  const img = scene.add.image(at.x, at.y, STICKER_TEX[place.picture.art]);
  img.setScale(Math.min(fit / img.width, fit / img.height));
  return [disc, img];
}
