import type Phaser from 'phaser';
import { PaletteHex } from '../core/palette';
import { SPOT_SIGN, type StickerArt } from '../core/worlds';
import { STICKER_TEX } from './stickers';
import { createCanvasTexture } from './canvasTexture';
import { Tex } from './textures';

/*
 * The round picture sign a game starts from, and the pale star pinned to it
 * until the game is won. Drawn the same wherever a game stands: on a world's
 * flat screen (WorldScene) and on the lantern home map (games played in place).
 */

const EMPTY_STAR = 'star-empty';

/**
 * A round picture sign for a game: its picture from the list of games
 * (gameArt; the same art as the sticker it gives), so a child can tell the
 * games apart before tapping (founder playtest: a row of the same star says
 * nothing about what each one is). Drawn once per art.
 */
export function signTexture(scene: Phaser.Scene, art: StickerArt): string {
  const key = `sign-${art}`;
  if (scene.textures.exists(key)) return key;
  const { size, r } = SPOT_SIGN;
  const mid = size / 2;
  // A canvas texture, not a render target: it keeps its pixels if the tablet's graphics context is lost and restored.
  const tex = createCanvasTexture(scene, key, size, size + 8)!;
  const ctx = tex.getContext();
  const circle = (cy: number) => {
    ctx.beginPath();
    ctx.arc(mid, cy, r, 0, Math.PI * 2);
  };
  ctx.fillStyle = 'rgba(43, 58, 85, 0.16)';
  circle(mid + 6);
  ctx.fill();
  ctx.fillStyle = PaletteHex.white;
  circle(mid);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = PaletteHex.ink;
  ctx.stroke();
  const frame = scene.textures.getFrame(STICKER_TEX[art]);
  const k = Math.min(SPOT_SIGN.art / frame.cutWidth, SPOT_SIGN.art / frame.cutHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(frame.source.image as CanvasImageSource, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight, mid - (frame.cutWidth * k) / 2, mid - (frame.cutHeight * k) / 2, frame.cutWidth * k, frame.cutHeight * k);
  tex.refresh();
  return key;
}

/** The star a game has yet to give: the star's shape, washed pale. Solid, so it reads on any background. */
export function emptyStar(scene: Phaser.Scene): string {
  if (scene.textures.exists(EMPTY_STAR)) return EMPTY_STAR;
  const star = scene.textures.getFrame(Tex.Star);
  const tex = createCanvasTexture(scene, EMPTY_STAR, star.cutWidth, star.cutHeight)!;
  const ctx = tex.getContext();
  ctx.drawImage(star.source.image as CanvasImageSource, star.cutX, star.cutY, star.cutWidth, star.cutHeight, 0, 0, star.cutWidth, star.cutHeight);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.fillRect(0, 0, star.cutWidth, star.cutHeight);
  tex.refresh();
  return EMPTY_STAR;
}
