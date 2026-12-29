import Phaser from 'phaser';
import type { Hotspot, PaintedPlace, PlaceLayer } from '../../core/lantern/places';
import type { QualityTier } from '../../core/lantern/quality';
import { GAME_HEIGHT, GAME_WIDTH } from '../../core/layout';

/**
 * Drawing a layered painted place (PANT-2656): the Cloud Meadow sky
 * archipelago's cloud decks on Rich, its one flat picture on Lite. A file not
 * painted yet is drawn as a flat placeholder in the place's palette, so a
 * preview place (`?place=`) can be walked before its art lands.
 */

/** Cloud Meadow sub-palette (plan §2.2), back to front, for placeholders. */
const PLACEHOLDER = { sky: 0x9cc8ec, peach: 0xf9c9a8, lavender: 0xc9b8e8, cream: 0xfff4e2, shadow: 0xa9c9ee, timber: 0xc98e57 } as const;

export const MEDALLION_TEXTURE = 'lantern.place.sky-medallion';
export const MEDALLION_FILE = 'places/sky-medallion.webp';
/** A medallion's drawn size (design px); its tap box is the hotspot, at least the place's `minTouch`. */
export const MEDALLION_SIZE = 120;
export const TUFT_TEXTURE = 'lantern.place.cloud-meadow.tuft';
export const TUFT_FILE = 'places/cloud-meadow/tuft.webp';

/** The files a place needs on this tier. */
export function placeFiles(place: PaintedPlace, tier: QualityTier): { key: string; file: string }[] {
  const base = tier === 'rich' && place.layers ? place.layers.map((l) => ({ key: l.texture, file: l.file })) : [{ key: place.texture, file: place.file }];
  return [
    ...base,
    ...(place.wayOutside ? [{ key: place.wayOutside.texture, file: place.wayOutside.file }] : []),
    ...(place.medallions ? [{ key: MEDALLION_TEXTURE, file: MEDALLION_FILE }] : []),
    ...(place.tufts ? [{ key: TUFT_TEXTURE, file: TUFT_FILE }] : []),
  ];
}

function bandTop(layer: PlaceLayer): number {
  return layer.y ?? 0;
}

/** A flat stand-in for a layer: sky, far deck, islands under the things, walk deck, front puffs. */
function placeholderLayer(scene: Phaser.Scene, place: PaintedPlace, layer: PlaceLayer, index: number): string {
  const key = `${layer.texture}.placeholder`;
  if (scene.textures.exists(key)) return key;
  const top = bandTop(layer);
  const g = scene.make.graphics({}, false);
  if (index === 0) {
    // Sky to peach in flat bands: a gradient fill is WebGL-only (tests/unit/art.test.ts).
    const bands = 16;
    const from = Phaser.Display.Color.IntegerToColor(PLACEHOLDER.sky);
    const to = Phaser.Display.Color.IntegerToColor(PLACEHOLDER.peach);
    for (let i = 0; i < bands; i++) {
      const c = Phaser.Display.Color.Interpolate.ColorWithColor(from, to, bands - 1, i);
      g.fillStyle(Phaser.Display.Color.GetColor(c.r, c.g, c.b), 1);
      g.fillRect(0, Math.floor((GAME_HEIGHT * i) / bands), GAME_WIDTH, Math.ceil(GAME_HEIGHT / bands) + 1);
    }
  } else if (layer.depth > 0) {
    g.fillStyle(PLACEHOLDER.cream, 1);
    g.fillEllipse(90, GAME_HEIGHT - top, 300, 200);
    g.fillEllipse(GAME_WIDTH - 90, GAME_HEIGHT - top, 300, 200);
  } else if (layer.y === undefined) {
    // The mid deck: a cream island under each thing, its sky-blue shadow below it.
    const things: Hotspot[] = [place.wayBack, ...(place.wayOn ? [place.wayOn] : []), ...Object.values(place.spots)];
    for (const at of things) {
      g.fillStyle(PLACEHOLDER.shadow, 1);
      g.fillEllipse(at.x, at.y + at.height / 2 + 26, at.width + 70, 44);
      g.fillStyle(PLACEHOLDER.cream, 1);
      g.fillEllipse(at.x, at.y + at.height / 2 + 12, at.width + 60, 44);
    }
  } else {
    const deep = layer.drift !== undefined;
    g.fillStyle(deep ? PLACEHOLDER.lavender : PLACEHOLDER.cream, 1);
    g.fillRoundedRect(0, 0, GAME_WIDTH, GAME_HEIGHT - top, 60);
    if (!deep) {
      g.fillStyle(PLACEHOLDER.shadow, 1);
      g.fillRect(0, 0, GAME_WIDTH, 10);
    }
  }
  g.generateTexture(key, GAME_WIDTH, GAME_HEIGHT - top);
  g.destroy();
  return key;
}

/**
 * Draw a layered place's layers, back to front. Only layers with no hotspots
 * on them move (drift wraps sideways, sway rocks gently), and nothing moves in
 * calm mode or when `moving` is false (Lite).
 */
export function drawLayers(scene: Phaser.Scene, place: PaintedPlace, opts: { moving: boolean; front: boolean }): void {
  (place.layers ?? []).forEach((layer, i) => {
    if (layer.depth > 0 && !opts.front) return;
    const painted = scene.textures.exists(layer.texture);
    const key = painted ? layer.texture : placeholderLayer(scene, place, layer, i);
    const top = bandTop(layer);
    const src = scene.textures.get(key).getSourceImage();
    const scale = GAME_WIDTH / src.width;
    const height = src.height * scale;
    if (layer.drift && opts.moving) {
      const band = scene.add.tileSprite(0, top, GAME_WIDTH, height, key).setOrigin(0).setTileScale(scale).setDepth(layer.depth);
      scene.tweens.add({ targets: band, tilePositionX: src.width, duration: (GAME_WIDTH / layer.drift) * 1000, repeat: -1 });
      if (layer.alpha !== undefined) band.setAlpha(layer.alpha);
      return;
    }
    const img = scene.add.image(0, top, key).setOrigin(0).setDisplaySize(GAME_WIDTH, height).setDepth(layer.depth);
    if (layer.alpha !== undefined) img.setAlpha(layer.alpha);
    if (layer.sway && opts.moving) scene.tweens.add({ targets: img, x: { from: -layer.sway, to: layer.sway }, duration: 4200, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  });
}

/** The felt medallion disc (cream, stitched peach rim); a stand-in until `sky-medallion.webp` is painted. */
export function medallionTexture(scene: Phaser.Scene): string {
  if (scene.textures.exists(MEDALLION_TEXTURE)) return MEDALLION_TEXTURE;
  const key = `${MEDALLION_TEXTURE}.placeholder`;
  if (scene.textures.exists(key)) return key;
  const r = MEDALLION_SIZE / 2;
  const g = scene.make.graphics({}, false);
  g.fillStyle(PLACEHOLDER.peach, 1).fillCircle(r, r, r);
  g.fillStyle(PLACEHOLDER.cream, 1).fillCircle(r, r, r - 8);
  g.lineStyle(2, PLACEHOLDER.timber, 0.6).strokeCircle(r, r, r - 4);
  g.generateTexture(key, MEDALLION_SIZE, MEDALLION_SIZE);
  g.destroy();
  return key;
}

/** One bounce pad; a stand-in until `tuft.webp` is painted. */
export function tuftTexture(scene: Phaser.Scene): string {
  if (scene.textures.exists(TUFT_TEXTURE)) return TUFT_TEXTURE;
  const key = `${TUFT_TEXTURE}.placeholder`;
  if (scene.textures.exists(key)) return key;
  const g = scene.make.graphics({}, false);
  g.fillStyle(PLACEHOLDER.shadow, 1).fillEllipse(90, 66, 176, 52);
  g.fillStyle(PLACEHOLDER.cream, 1).fillEllipse(90, 50, 172, 80);
  g.generateTexture(key, 180, 100);
  g.destroy();
  return key;
}
