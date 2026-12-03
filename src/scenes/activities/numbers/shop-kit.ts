import Phaser from 'phaser';
import { line, lineGroup } from '../../../content';
import { coin, currencyWord, type Shape, type ShapeItem, type ShopBead, type ShopColor } from '../../../core/activities/numbers/shop';
import { Palette } from '../../../core/palette';
import { Tones } from '../../../core/sound';
import { Tex } from '../../textures';
import type { ActivityScene } from '../ActivityScene';
import { numberStyle } from '../common';
import { COLOR } from '../shapes';
import { drawDots, numberLine } from './kit';

/*
 * What the Shape Shop views share: shapes drawn in code (so a turned or
 * stretched shape is the same drawing), play coins in our own design, the
 * shape and sound beads, and the spoken shape and money words.
 */

const SHAPE_LINES = new Set(lineGroup('numbers.shape.'));
const MONEY_LINES = new Set(lineGroup('numbers.money.'));

function known(set: Set<string>, id: string): string {
  if (!set.has(id)) throw new Error(`Unknown line id "${id}" (add it to content/lines/numbers.json)`);
  return id;
}

/** "Circle." */
export const shapeLine = (s: Shape): string => known(SHAPE_LINES, `numbers.shape.${s}`);
/** "A circle is round all the way around." */
export const shapeHintLine = (s: Shape): string => known(SHAPE_LINES, `numbers.shape.hint.${s}`);
/** "Seven cents." The currency word comes from content/numbers/coins.json. */
export const priceLines = (n: number): string[] => [numberLine(n), known(MONEY_LINES, `numbers.money.${currencyWord(n)}`)];

/** Toys for sale (MA-17, MA-18), from pictures the app already has. */
export const SHOP_TOYS = [Tex.WordDrum, Tex.WordBus, Tex.WordDuck, Tex.WordHat, Tex.WordShip, Tex.WordVan, Tex.WordCake, Tex.WordBag] as const;

export const shopColor = (c: ShopColor): number => COLOR[c];

/** The outline of a shape, `size` across, centred on (0, 0), before any turn or stretch. */
export function shapePoints(shape: Shape, size: number): Phaser.Math.Vector2[] {
  const r = size / 2;
  const V = (x: number, y: number) => new Phaser.Math.Vector2(x, y);
  const round = (rx: number, ry: number, n = 40) => Array.from({ length: n }, (_, k) => V(Math.cos((k / n) * Math.PI * 2) * rx, Math.sin((k / n) * Math.PI * 2) * ry));
  switch (shape) {
    case 'circle':
      return round(r, r);
    case 'oval':
      return round(r, r * 0.64);
    case 'square':
      return [V(-r * 0.84, -r * 0.84), V(r * 0.84, -r * 0.84), V(r * 0.84, r * 0.84), V(-r * 0.84, r * 0.84)];
    case 'rectangle':
      return [V(-r, -r * 0.56), V(r, -r * 0.56), V(r, r * 0.56), V(-r, r * 0.56)];
    case 'triangle':
      return [V(0, -r), V(r * 0.95, r * 0.72), V(-r * 0.95, r * 0.72)];
    case 'diamond':
      return [V(0, -r), V(r * 0.68, 0), V(0, r), V(-r * 0.68, 0)];
    case 'star':
      return Array.from({ length: 10 }, (_, k) => {
        const a = -Math.PI / 2 + (k * Math.PI) / 5;
        const d = k % 2 === 0 ? r : r * 0.45;
        return V(Math.cos(a) * d, Math.sin(a) * d + r * 0.08);
      });
    case 'heart':
      // The classic heart curve, scaled to fit.
      return Array.from({ length: 48 }, (_, k) => {
        const t = (k / 48) * Math.PI * 2;
        const x = 16 * Math.sin(t) ** 3;
        const y = -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t));
        return V((x / 17) * r, (y / 17) * r + r * 0.1);
      });
  }
}

/** Draw a filled shape with the ink outline into `g` at (x, y). */
export function drawShape(g: Phaser.GameObjects.Graphics, shape: Shape, x: number, y: number, size: number, fill: number, line = 6): void {
  const pts = shapePoints(shape, size).map((p) => new Phaser.Math.Vector2(p.x + x, p.y + y));
  g.fillStyle(fill, 1).fillPoints(pts, true);
  g.lineStyle(line, Palette.ink, 1).strokePoints(pts, true, true);
}

/** A dashed hole in the shape of `shape` (a sorter hole, a bead gap). */
export function drawHole(g: Phaser.GameObjects.Graphics, shape: Shape, x: number, y: number, size: number, color: number = Palette.ink): void {
  const pts = shapePoints(shape, size).map((p) => new Phaser.Math.Vector2(p.x + x, p.y + y));
  g.fillStyle(Palette.ink, 0.18).fillPoints(pts, true);
  g.lineStyle(5, color, 0.8).strokePoints(pts, true, true);
}

/** A shape item as a container at (x, y), `base` across at full size: sized, turned and stretched the way the rules made it. */
export function shapeItem(s: ActivityScene, it: ShapeItem, x: number, y: number, base: number): Phaser.GameObjects.Container {
  const size = base * it.size;
  const g = s.add.graphics();
  drawShape(g, it.shape, 0, 0, size, shopColor(it.color));
  // A little shine, so the blocks look like toys and not flat stickers.
  g.fillStyle(Palette.white, 0.7).fillCircle(-size * 0.16, -size * 0.14, Math.max(4, size * 0.06));
  g.setScale(it.stretch, 1);
  return s.add.container(x, y, [g]).setAngle(it.turn);
}

/** A play coin in our own design: a rim, the value as a big numeral and, up to 10, as dots. */
export function drawCoin(s: ActivityScene, value: number, x: number, y: number): Phaser.GameObjects.Container {
  const c = coin(value);
  const r = c.size / 2;
  const g = s.add.graphics();
  const fill = Palette[c.color as keyof typeof Palette];
  g.fillStyle(fill, 1).fillCircle(0, 0, r);
  g.lineStyle(5, Palette.ink, 1).strokeCircle(0, 0, r);
  g.lineStyle(3, Palette.ink, 0.5).strokeCircle(0, 0, r - 9);
  const parts: Phaser.GameObjects.GameObject[] = [g];
  if (value <= 10) {
    parts.push(s.add.text(0, -r * 0.2, String(value), numberStyle(Math.round(r * 0.8))).setOrigin(0.5));
    const dots = s.add.graphics();
    drawDots(dots, value, 0, r * 0.45, value > 5 ? 4 : 5, Palette.ink);
    parts.push(dots);
  } else {
    parts.push(s.add.text(0, 0, String(value), numberStyle(Math.round(r * 0.9))).setOrigin(0.5));
  }
  return s.add.container(x, y, parts).setName(`coin-${value}`);
}

const BEAD_LOOK: Record<string, { shape: Shape; color: ShopColor }> = {
  'red-circle': { shape: 'circle', color: 'red' },
  'blue-square': { shape: 'square', color: 'blue' },
  'yellow-triangle': { shape: 'triangle', color: 'yellow' },
  'green-star': { shape: 'star', color: 'green' },
};

/** A pattern bead: a colored shape, or for sound patterns a hand (clap) or a foot (stomp). */
export function drawBead(g: Phaser.GameObjects.Graphics, bead: ShopBead, x: number, y: number, size: number): void {
  const look = BEAD_LOOK[bead];
  if (look) {
    drawShape(g, look.shape, x, y, size, shopColor(look.color));
    return;
  }
  const r = size / 2;
  g.fillStyle(bead === 'clap' ? Palette.sun : Palette.earth, 1).fillCircle(x, y, r);
  g.lineStyle(5, Palette.ink, 1).strokeCircle(x, y, r);
  g.fillStyle(Palette.cream, 1).lineStyle(4, Palette.ink, 1);
  if (bead === 'clap') {
    // Two open hands meeting.
    for (const side of [-1, 1]) {
      g.fillEllipse(x + side * r * 0.24, y + r * 0.08, r * 0.5, r * 0.9);
      g.strokeEllipse(x + side * r * 0.24, y + r * 0.08, r * 0.5, r * 0.9);
    }
    g.lineStyle(4, Palette.ink, 1);
    for (const side of [-1, 1]) g.lineBetween(x + side * r * 0.62, y - r * 0.5, x + side * r * 0.8, y - r * 0.68);
  } else {
    // A footprint: a sole and four toes.
    g.fillEllipse(x, y + r * 0.18, r * 0.62, r * 0.95);
    g.strokeEllipse(x, y + r * 0.18, r * 0.62, r * 0.95);
    for (let k = 0; k < 4; k++) {
      const tx = x - r * 0.3 + k * r * 0.2;
      g.fillCircle(tx, y - r * 0.5 + Math.abs(k - 1.2) * 4, r * 0.1);
      g.strokeCircle(tx, y - r * 0.5 + Math.abs(k - 1.2) * 4, r * 0.1);
    }
  }
}

export const isSoundBead = (b: ShopBead): boolean => b === 'clap' || b === 'stomp';

/** Play a sound bead's sound (a high clap or a low stomp). */
export function playBead(s: ActivityScene, b: ShopBead): void {
  if (b === 'clap') s.svc.sound.play(Tones.clap);
  else if (b === 'stomp') s.svc.sound.play(Tones.stomp);
}

/** Spoken name of a sound bead. */
export const beadLine = (b: 'clap' | 'stomp'): string => (b === 'clap' ? line('cove.patterns.clap') : line('cove.patterns.stomp'));
