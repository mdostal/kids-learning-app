/**
 * A saved greeting card (WR-20) drawn to a PNG for the grown-up page, which
 * prints it or saves it as an image. Only a grown-up gets here (the parent
 * area is behind the gate); the child's screens have no print or save-out.
 *
 * Everything happens on the device: the card is drawn from the saved strokes
 * and stickers onto a canvas, and the image is a data URL. Nothing is sent.
 */

import type { CardFront } from '../core/activities/writing/words';
import { PaletteHex } from '../core/palette';
import type { SavedPicture } from '../core/pictures';
import { artSize, artUrl } from '../scenes/textures';
import { CARD_BORDER, CARD_H, CARD_STICKER_SIZE, cardIconSpot, FRONT_LOOK } from '../scenes/activities/writing/cardLook';

/** The saved pictures that are greeting cards. */
export const CARD_ACTIVITY = 'writing/greeting-card';
export const isCard = (p: SavedPicture): boolean => p.activity === CARD_ACTIVITY;

/** White space around the card in the image. */
const MARGIN = 30;

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`could not load ${url}`));
    img.src = url;
  });
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Draw a texture centred at (x, y), fitted inside w by h. */
async function drawArt(ctx: CanvasRenderingContext2D, key: string, x: number, y: number, w: number, h: number): Promise<void> {
  const size = artSize(key);
  const k = Math.min(w / size.width, h / size.height);
  const img = await loadImage(artUrl(key));
  ctx.drawImage(img, x - (size.width * k) / 2, y - (size.height * k) / 2, size.width * k, size.height * k);
}

/** The card as a PNG data URL, the same as the card the child made. */
export async function cardImage(p: SavedPicture): Promise<string> {
  const front = (String(p.scene.front) in FRONT_LOOK ? p.scene.front : 'winter') as CardFront;
  const w = Number(p.scene.width) || 900;
  const h = Number(p.scene.height) || CARD_H;
  const canvas = document.createElement('canvas');
  canvas.width = w + MARGIN * 2;
  canvas.height = h + MARGIN * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas on this device');
  ctx.fillStyle = PaletteHex.white;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // Card space: the origin at the card's centre.
  ctx.translate(canvas.width / 2, canvas.height / 2);
  roundRect(ctx, -w / 2, -h / 2, w, h, 30);
  ctx.fillStyle = PaletteHex[FRONT_LOOK[front].color];
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = PaletteHex.ink;
  ctx.stroke();
  roundRect(ctx, -w / 2 + CARD_BORDER, -h / 2 + CARD_BORDER, w - CARD_BORDER * 2, h - CARD_BORDER * 2, 18);
  ctx.fillStyle = PaletteHex.white;
  ctx.fill();
  if (typeof p.scene.icon === 'string') {
    const spot = cardIconSpot(w);
    await drawArt(ctx, p.scene.icon, spot.x, spot.y, 110, 100);
  }
  // The child's own writing.
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const m of p.paint?.marks ?? []) {
    if (m.kind !== 'stroke' || m.points.length < 4) continue;
    ctx.strokeStyle = m.color;
    ctx.lineWidth = m.widths[0] ?? 16;
    ctx.beginPath();
    ctx.moveTo(m.points[0], m.points[1]);
    for (let i = 2; i + 1 < m.points.length; i += 2) ctx.lineTo(m.points[i], m.points[i + 1]);
    ctx.stroke();
  }
  for (const piece of p.pieces) await drawArt(ctx, piece.kind, piece.x, piece.y, CARD_STICKER_SIZE * piece.scale, CARD_STICKER_SIZE * piece.scale);
  return canvas.toDataURL('image/png');
}
