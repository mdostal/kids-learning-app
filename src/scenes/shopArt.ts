import Phaser from 'phaser';
import type { ShopItem } from '../core/economy/catalog';
import { Palette } from '../core/palette';
import { makePiece, pieceBox } from './activities/maker/pieces';
import { woolTexture } from './lantern/wool';
import { Tex } from './textures';

/**
 * Cozy Shop card pictures (PANT-2640). No new art: scarves and hats are the
 * winter pictures knitted in the item's colour (src/scenes/lantern/wool.ts),
 * room decor is the My room piece itself, and the rest are existing pictures
 * or small drawings in palette colours.
 */

const WOOL_BASE: Partial<Record<ShopItem['slot'], string>> = { hat: 'outfit.winter.hat', scarf: 'outfit.winter.scarf' };

function fit(scene: Phaser.Scene, key: string, box: number): Phaser.GameObjects.Image {
  const img = scene.add.image(0, 0, key);
  return img.setScale(box / Math.max(img.width, img.height));
}

function hexColor(item: ShopItem, fallback: number): number {
  return item.color ? parseInt(item.color.slice(2), 16) : fallback;
}

/** A bow: two loops and two tails round a knot. */
function drawBow(g: Phaser.GameObjects.Graphics, s: number, fills: number[]): void {
  const fill = (i: number) => fills[i % fills.length]!;
  g.lineStyle(3 * s, Palette.ink, 1);
  g.fillStyle(fill(0), 1).fillTriangle(0, 0, -44 * s, -26 * s, -44 * s, 26 * s).strokeTriangle(0, 0, -44 * s, -26 * s, -44 * s, 26 * s);
  g.fillStyle(fill(1), 1).fillTriangle(0, 0, 44 * s, -26 * s, 44 * s, 26 * s).strokeTriangle(0, 0, 44 * s, -26 * s, 44 * s, 26 * s);
  g.fillStyle(fill(2), 1).fillTriangle(-4 * s, 6 * s, -24 * s, 46 * s, -10 * s, 46 * s);
  g.fillStyle(fill(3), 1).fillTriangle(4 * s, 6 * s, 24 * s, 46 * s, 10 * s, 46 * s);
  g.fillStyle(fill(4), 1).fillCircle(0, 0, 11 * s).strokeCircle(0, 0, 11 * s);
}

/** A cocoa mug, with the topping on top. */
function drawMug(g: Phaser.GameObjects.Graphics, s: number, topping: string): void {
  g.lineStyle(4 * s, Palette.ink, 1);
  g.strokeCircle(38 * s, 6 * s, 14 * s);
  g.fillStyle(Palette.coral, 1).fillRoundedRect(-36 * s, -22 * s, 72 * s, 66 * s, 12 * s).strokeRoundedRect(-36 * s, -22 * s, 72 * s, 66 * s, 12 * s);
  g.fillStyle(Palette.woodDark, 1).fillEllipse(0, -22 * s, 66 * s, 14 * s);
  if (topping === 'topping-marshmallows') {
    g.fillStyle(Palette.white, 1);
    for (const [x, y] of [[-18, -30], [0, -34], [18, -30], [-8, -42], [10, -44]] as const) g.fillRoundedRect((x - 8) * s, (y - 7) * s, 16 * s, 14 * s, 4 * s).strokeRoundedRect((x - 8) * s, (y - 7) * s, 16 * s, 14 * s, 4 * s);
  } else if (topping === 'topping-cream') {
    g.fillStyle(Palette.white, 1);
    for (const [x, y, r] of [[-16, -30, 14], [16, -30, 14], [0, -38, 16], [0, -54, 10]] as const) g.fillCircle(x * s, y * s, r * s);
  } else {
    g.fillStyle(Palette.cream, 1).fillEllipse(0, -28 * s, 62 * s, 18 * s);
    const bits = [Palette.berry, Palette.sun, Palette.sky, Palette.grass, Palette.lilac];
    bits.forEach((c, i) => g.fillStyle(c, 1).fillRect((-24 + i * 11) * s, (-32 + (i % 2) * 6) * s, 7 * s, 3 * s));
  }
}

/** A round cookie with chocolate chips. */
function drawCookie(g: Phaser.GameObjects.Graphics, s: number): void {
  g.lineStyle(4 * s, Palette.ink, 1);
  g.fillStyle(Palette.latke, 1).fillCircle(0, 0, 44 * s).strokeCircle(0, 0, 44 * s);
  g.fillStyle(Palette.woodDark, 1);
  for (const [x, y] of [[-18, -14], [12, -22], [20, 10], [-10, 18], [0, 0]] as const) g.fillCircle(x * s, y * s, 6 * s);
}

/** Three wood blocks and a little mallet. */
function drawWoodBlocks(g: Phaser.GameObjects.Graphics, s: number): void {
  g.lineStyle(4 * s, Palette.ink, 1);
  for (const [x, w] of [[-34, 28], [0, 28], [34, 28]] as const) {
    g.fillStyle(x === 0 ? Palette.earth : Palette.wood, 1).fillRoundedRect((x - w / 2) * s, -6 * s, w * s, 40 * s, 6 * s).strokeRoundedRect((x - w / 2) * s, -6 * s, w * s, 40 * s, 6 * s);
  }
  g.lineStyle(6 * s, Palette.woodDark, 1).lineBetween(-6 * s, -44 * s, 26 * s, -16 * s);
  g.fillStyle(Palette.berry, 1).fillCircle(-10 * s, -48 * s, 10 * s);
}

/** A drawn hat or scarf, used only if the winter pictures are not loaded. */
function drawWool(g: Phaser.GameObjects.Graphics, s: number, hat: boolean, color: number): void {
  g.lineStyle(4 * s, Palette.ink, 1).fillStyle(color, 1);
  if (hat) {
    g.fillEllipse(0, 6 * s, 84 * s, 70 * s).strokeEllipse(0, 6 * s, 84 * s, 70 * s);
    g.fillStyle(Palette.cream, 1).fillRoundedRect(-46 * s, 16 * s, 92 * s, 22 * s, 8 * s).strokeRoundedRect(-46 * s, 16 * s, 92 * s, 22 * s, 8 * s);
    g.fillCircle(0, -32 * s, 14 * s).strokeCircle(0, -32 * s, 14 * s);
  } else {
    g.fillRoundedRect(-48 * s, -24 * s, 96 * s, 26 * s, 12 * s).strokeRoundedRect(-48 * s, -24 * s, 96 * s, 26 * s, 12 * s);
    g.fillRoundedRect(14 * s, -4 * s, 24 * s, 54 * s, 8 * s).strokeRoundedRect(14 * s, -4 * s, 24 * s, 54 * s, 8 * s);
  }
}

/** A container showing `item`, fitting a `box`-pixel square, centred on (x, y). */
export function shopPicture(scene: Phaser.Scene, item: ShopItem, x: number, y: number, box: number): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const s = box / 112;
  const base = WOOL_BASE[item.slot];
  if (base && item.color && scene.textures.exists(base)) {
    c.add(fit(scene, woolTexture(scene, base, item.color), box));
    return c;
  }
  if (item.slot === 'decor' && item.room) {
    const piece = makePiece(scene, item.room);
    c.add(piece.setScale(Math.min(1.4, box / Math.max(64, pieceBox(item.room)))));
    return c;
  }
  if (item.id === 'treat-carrot') return c.add(fit(scene, Tex.Carrot, box));
  if (item.id === 'chime-bells') return c.add(fit(scene, Tex.ShopBell, box));
  const g = scene.add.graphics();
  if (base) drawWool(g, s, item.slot === 'hat', hexColor(item, Palette.guide));
  else if (item.slot === 'ribbon') drawBow(g, s, item.color ? [hexColor(item, Palette.berry)] : [Palette.berry, Palette.sun, Palette.grass, Palette.sky, Palette.lilac]);
  else if (item.slot === 'topping') drawMug(g, s, item.id);
  else if (item.slot === 'treat') drawCookie(g, s);
  else drawWoodBlocks(g, s);
  return c.add(g);
}

/** A heart or star price icon `size` px wide: filled (the picture), or a hollow outline still to earn. */
export function priceIcon(scene: Phaser.Scene, pay: 'hearts' | 'stars', filled: boolean, x: number, y: number, size: number): Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Transform {
  if (filled) return fit(scene, pay === 'hearts' ? Tex.Heart : Tex.Star, size).setPosition(x, y);
  const g = scene.add.graphics({ x, y }).lineStyle(3, pay === 'hearts' ? Palette.berry : Palette.goldDark, 1);
  const r = size / 2;
  const pts: Phaser.Math.Vector2[] = [];
  if (pay === 'hearts') {
    // The classic heart curve, scaled to the icon.
    for (let i = 0; i < 40; i++) {
      const t = (i / 40) * Math.PI * 2;
      pts.push(new Phaser.Math.Vector2((16 * Math.sin(t) ** 3 * r) / 17, (-(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)) * r) / 17));
    }
  } else {
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const d = i % 2 ? r * 0.45 : r;
      pts.push(new Phaser.Math.Vector2(Math.cos(a) * d, Math.sin(a) * d));
    }
  }
  return g.strokePoints(pts, true, true);
}
