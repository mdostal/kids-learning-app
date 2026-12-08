import type Phaser from 'phaser';
import { Palette } from '../../core/palette';
import type { Crayon } from '../../core/activities/coloring';
import type { BowColor } from '../../core/activities/presents';
import type { XmasColor } from '../../core/activities/rules';
import { BOUNCE, mix, RIM, SHADE, sphereBands } from '../../core/sphere';

/**
 * Pieces whose color changes during play (ornaments, presents, crayons) are
 * drawn with Phaser Graphics in palette colors (ornaments shaded round, the rest
 * with the same ink outline as the docs/art SVGs), instead of tinting an image: tint only works in WebGL, so it
 * would look wrong on the Canvas fallback. Fixed art still comes from docs/art.
 */

/** Spoken color names to palette colors. */
export const COLOR: Record<XmasColor | BowColor | Crayon, number> = {
  red: Palette.berry,
  blue: Palette.blue,
  yellow: Palette.sun,
  purple: Palette.lilac,
  orange: Palette.coral,
  green: Palette.leaf,
  brown: Palette.wood,
  white: Palette.white,
  black: Palette.candleBlack,
  gold: Palette.sunDark,
};

const INK = Palette.ink;
/** Shadow and highlight of a brushed-gold ornament cap. */
const GOLD_DARK = Palette.goldDark;
const GOLD_LIGHT = Palette.flameCore;

/**
 * A round glass ornament centred on (x, y), painted as a lit sphere in the Lantern look:
 * no outline, warm light from the upper left, a cool bounce from the snow underneath,
 * a thin golden rim on the far edge, a bright glint, and a brushed-gold cap and loop.
 */
export function drawOrnament(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number): void {
  // Cap: a little brushed-gold cylinder, shaded from its lit left side, and the wire loop.
  const capW = r * 0.62;
  const capH = r * 0.42;
  const capX = x - capW / 2;
  const capY = y - r * 1.18;
  g.lineStyle(Math.max(1.5, r * 0.07), GOLD_DARK, 1);
  g.beginPath();
  g.arc(x, capY - r * 0.08, r * 0.16, Math.PI * 0.9, Math.PI * 2.1);
  g.strokePath();
  g.fillStyle(GOLD_DARK, 1).fillRoundedRect(capX, capY, capW, capH, r * 0.1);
  g.fillStyle(Palette.sun, 1).fillRoundedRect(capX, capY, capW * 0.68, capH, r * 0.1);
  g.fillStyle(GOLD_LIGHT, 0.95).fillRect(capX + capW * 0.16, capY + capH * 0.12, capW * 0.14, capH * 0.76);
  g.fillStyle(mix(color, SHADE, 0.5), 0.6).fillEllipse(x, capY + capH, capW * 0.9, capH * 0.35);
  // Ball: discs from shadow to light toward the key light.
  for (const band of sphereBands(color)) g.fillStyle(band.color, 1).fillCircle(x + band.dx * r, y + band.dy * r, band.r * r);
  g.fillStyle(BOUNCE, 0.2).fillEllipse(x + r * 0.08, y + r * 0.62, r * 1.1, r * 0.42);
  g.lineStyle(Math.max(1.5, r * 0.08), RIM, 0.6);
  g.beginPath();
  g.arc(x, y, r * 0.93, -Math.PI * 0.05, Math.PI * 0.55);
  g.strokePath();
  g.fillStyle(Palette.white, 0.3).fillCircle(x - r * 0.4, y - r * 0.42, r * 0.3);
  g.fillStyle(Palette.white, 0.95).fillEllipse(x - r * 0.42, y - r * 0.46, r * 0.26, r * 0.18);
}

/** A wrapped present: (x, y) is the centre of the box; the bow sits on top. */
export function drawPresent(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number, paper: number, bow: number): void {
  const line = Math.max(4, Math.round(w / 24));
  const left = x - w / 2;
  const top = y - h / 2;
  const ribbon = w * 0.18;
  g.lineStyle(line, INK, 1);
  // Bow loops.
  g.fillStyle(bow, 1);
  g.fillEllipse(x - w * 0.17, top - h * 0.09, w * 0.32, h * 0.24);
  g.strokeEllipse(x - w * 0.17, top - h * 0.09, w * 0.32, h * 0.24);
  g.fillEllipse(x + w * 0.17, top - h * 0.09, w * 0.32, h * 0.24);
  g.strokeEllipse(x + w * 0.17, top - h * 0.09, w * 0.32, h * 0.24);
  // Box and ribbon.
  g.fillStyle(paper, 1).fillRoundedRect(left, top, w, h, w * 0.1);
  g.strokeRoundedRect(left, top, w, h, w * 0.1);
  g.fillStyle(bow, 1).fillRect(x - ribbon / 2, top, ribbon, h);
  g.strokeRect(x - ribbon / 2, top, ribbon, h);
  g.fillCircle(x, top, w * 0.09);
  g.strokeCircle(x, top, w * 0.09);
  g.fillStyle(Palette.white, 0.9).fillCircle(left + w * 0.14, top + h * 0.2, w * 0.04);
}

/** A fat crayon pointing up, (x, y) its centre. */
export function drawCrayon(g: Phaser.GameObjects.Graphics, x: number, y: number, color: number): void {
  const w = 56;
  const h = 92;
  const top = y - h / 2;
  g.lineStyle(5, INK, 1);
  g.fillStyle(color, 1);
  g.fillTriangle(x - w / 2 + 6, top + 30, x + w / 2 - 6, top + 30, x, top);
  g.strokeTriangle(x - w / 2 + 6, top + 30, x + w / 2 - 6, top + 30, x, top);
  g.fillRoundedRect(x - w / 2, top + 26, w, h - 26, 10);
  g.strokeRoundedRect(x - w / 2, top + 26, w, h - 26, 10);
  g.lineStyle(4, INK, 0.5).lineBetween(x - w / 2 + 6, top + 50, x + w / 2 - 6, top + 50);
}

/** The Kwanzaa colors (candles, beads): red, black and green. */
export const KWANZAA_COLOR: Record<'red' | 'black' | 'green', number> = {
  red: Palette.kwanzaaRed,
  black: Palette.candleBlack,
  green: Palette.kwanzaaGreen,
};

/** A candle standing on (x, bottom): w wide, h tall. */
export function drawCandle(g: Phaser.GameObjects.Graphics, x: number, bottom: number, w: number, h: number, color: number): void {
  g.lineStyle(6, INK, 1);
  g.fillStyle(color, 1).fillRoundedRect(x - w / 2, bottom - h, w, h, 8);
  g.strokeRoundedRect(x - w / 2, bottom - h, w, h, 8);
  g.lineStyle(4, INK, 1).lineBetween(x, bottom - h, x, bottom - h - 12);
}

/** A candle flame whose bottom tip sits at (x, y). */
export function drawFlame(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number): void {
  const pts = [
    [0, -2.1],
    [0.55, -1.2],
    [0.75, -0.5],
    [0.5, -0.05],
    [0, 0.1],
    [-0.5, -0.05],
    [-0.75, -0.5],
    [-0.55, -1.2],
  ].map(([dx, dy]) => ({ x: x + dx * size, y: y + dy * size }));
  g.lineStyle(4, INK, 1);
  g.fillStyle(Palette.sun, 1).fillPoints(pts, true).strokePoints(pts, true);
  g.fillStyle(Palette.coral, 1).fillEllipse(x, y - size * 0.45, size * 0.5, size * 0.7);
}

/**
 * A bead centred on (x, y), r its size. Each Kwanzaa color has its own shape
 * (red round, black square, green triangle) so patterns don't depend on
 * telling colors apart.
 */
export function drawBead(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, bead: 'red' | 'black' | 'green'): void {
  g.lineStyle(Math.max(4, Math.round(r / 7)), INK, 1);
  g.fillStyle(KWANZAA_COLOR[bead], 1);
  if (bead === 'red') {
    g.fillCircle(x, y, r).strokeCircle(x, y, r);
  } else if (bead === 'black') {
    g.fillRoundedRect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7, r * 0.25);
    g.strokeRoundedRect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7, r * 0.25);
  } else {
    g.fillTriangle(x, y - r, x + r, y + r * 0.8, x - r, y + r * 0.8);
    g.strokeTriangle(x, y - r, x + r, y + r * 0.8, x - r, y + r * 0.8);
  }
  g.fillStyle(Palette.white, 0.85).fillCircle(x - r * 0.3, y - r * 0.25, r * 0.14);
}

/** A round orange fruit with a leaf, centred on (x, y). */
export function drawFruit(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number): void {
  g.lineStyle(5, INK, 1);
  g.fillStyle(Palette.leaf, 1).fillEllipse(x + r * 0.45, y - r * 1.02, r * 0.9, r * 0.45);
  g.strokeEllipse(x + r * 0.45, y - r * 1.02, r * 0.9, r * 0.45);
  g.fillStyle(Palette.coral, 1).fillCircle(x, y, r);
  g.strokeCircle(x, y, r);
  g.fillStyle(Palette.white, 0.9).fillCircle(x - r * 0.38, y - r * 0.38, r * 0.18);
}

/** The mkeka: a straw mat with red, black and green stripes along both ends. */
export function drawMat(g: Phaser.GameObjects.Graphics, x: number, y: number, w: number, h: number): void {
  g.lineStyle(6, INK, 1);
  g.fillStyle(Palette.earth, 1).fillRoundedRect(x, y, w, h, 24);
  g.strokeRoundedRect(x, y, w, h, 24);
  const band = 14;
  for (const top of [y + 16, y + h - 16 - band * 3])
    ['red', 'black', 'green'].forEach((c, i) => g.fillStyle(KWANZAA_COLOR[c as 'red'], 1).fillRect(x + 20, top + i * band, w - 40, band));
  g.lineStyle(3, Palette.earthDark, 1);
  for (let ly = y + 80; ly < y + h - 70; ly += 34) g.lineBetween(x + 24, ly, x + w - 24, ly);
}
