import type Phaser from 'phaser';
import type { KindFamily } from '../core/gameList';
import { PaletteHex } from '../core/palette';
import { SPOT_SIGN, type SignLook } from '../core/worlds';
import { KIND_ICON_TEX, STICKER_TEX } from './stickers';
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
 * nothing about what each one is), and its game kind's badge, so games of one
 * kind look alike (playtest Epic 2, C7). Drawn once per picture and kind.
 */
export function signTexture(scene: Phaser.Scene, look: SignLook): string {
  const art = look.picture;
  const key = look.family ? `sign-${art}-${look.family.kind}` : `sign-${art}`;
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
  if (look.family) drawBadge(scene, ctx, look.family, mid + SPOT_SIGN.badge.dx, mid + SPOT_SIGN.badge.dy, SPOT_SIGN.badge.r);
  tex.refresh();
  return key;
}

/** A game kind's badge on its own (the name plate wears it by the game's picture), `r` its radius. */
export function badgeTexture(scene: Phaser.Scene, family: KindFamily, r: number): string {
  const key = `badge-${family.kind}-${r}`;
  if (scene.textures.exists(key)) return key;
  const tex = createCanvasTexture(scene, key, 2 * r + 4, 2 * r + 4)!;
  drawBadge(scene, tex.getContext(), family, r + 2, r + 2, r);
  tex.refresh();
  return key;
}

/** The badge: a white disc in the kind's ring color with the kind's emblem on it. */
function drawBadge(scene: Phaser.Scene, ctx: CanvasRenderingContext2D, family: KindFamily, cx: number, cy: number, r: number): void {
  const ring = Math.max(3, Math.round(r / 5));
  ctx.beginPath();
  ctx.arc(cx, cy, r - ring / 2, 0, Math.PI * 2);
  ctx.fillStyle = PaletteHex.white;
  ctx.fill();
  ctx.lineWidth = ring;
  ctx.strokeStyle = PaletteHex[family.ring];
  ctx.stroke();
  const icon = scene.textures.getFrame(KIND_ICON_TEX[family.icon]);
  const size = 1.3 * (r - ring);
  const k = Math.min(size / icon.cutWidth, size / icon.cutHeight);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(icon.source.image as CanvasImageSource, icon.cutX, icon.cutY, icon.cutWidth, icon.cutHeight, cx - (icon.cutWidth * k) / 2, cy - (icon.cutHeight * k) / 2, icon.cutWidth * k, icon.cutHeight * k);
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
