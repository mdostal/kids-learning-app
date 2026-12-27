import Phaser from 'phaser';
import { Palette } from '../../../core/palette';
import { XMAS_COLORS, type XmasColor } from '../../../core/activities/rules';
import { STICKER_BOX } from '../../../core/activities/maker/levels';
import type { StickerArt } from '../../../core/worlds';
import { STICKER_TEX } from '../../stickers';
import { artSize, Tex } from '../../textures';
import { COLOR, drawCandle, drawOrnament, KWANZAA_COLOR } from '../shapes';

/**
 * How each decorating piece looks (story K2). Fixed things come from docs/art;
 * small pieces in many colors are drawn with Graphics in palette colors and
 * the same ink outline, like the other activities (see shapes.ts).
 *
 * A piece is drawn centred on (0, 0) in a container, about `pieceBox(kind)`
 * pixels across at scale 1.
 */

const INK = Palette.ink;
const LINE = 4;

/** Texture pieces: the art file and the box it is fitted into. */
const TEXTURE_PIECES: Record<string, { tex: string; box: number }> = {
  'topper-star': { tex: Tex.Star, box: 76 },
  dreidel: { tex: Tex.Dreidel, box: 78 },
  gelt: { tex: Tex.Gelt, box: 56 },
  carrot: { tex: Tex.Carrot, box: 60 },
  mkeka: { tex: Tex.Mkeka, box: 230 },
  kinara: { tex: Tex.Kinara, box: 150 },
  mazao: { tex: Tex.Mazao, box: 110 },
  muhindi: { tex: Tex.Muhindi, box: 90 },
  kikombe: { tex: Tex.UnityCup, box: 80 },
  zawadi: { tex: Tex.Zawadi, box: 80 },
  // Build a house's garden (BD-06) and My room's bed and pets (BD-07).
  'garden-flower': { tex: Tex.Flower, box: 70 },
  'garden-bush': { tex: Tex.Bush, box: 110 },
  'garden-tree': { tex: Tex.Tree, box: 150 },
  fence: { tex: Tex.Fence, box: 150 },
  'room-bed': { tex: Tex.WordBed, box: 190 },
  'room-cat': { tex: Tex.WordCat, box: 80 },
  'room-dog': { tex: Tex.WordDog, box: 90 },
  // The seasonal tree's autumn acorn (BD-10).
  acorn: { tex: Tex.Acorn, box: 56 },
};

const DRAWN_BOX: Record<string, number> = {
  mishumaa: 110,
  'cloth-stripes': 120,
  'cloth-blocks': 120,
  icing: 90,
  'stick-arm': 90,
  scarf: 90,
  hat: 76,
  square: 110,
  triangle: 110,
  rectangle: 110,
  circle: 110,
  'window-square': 70,
  'window-round': 70,
  'house-door': 90,
  chimney: 80,
  'room-rug': 170,
  'room-lamp': 90,
  'room-shelf': 120,
  'room-plant': 80,
  'room-chair': 90,
  'room-ball': 50,
  'room-globe': 80,
  'room-starlamp': 90,
  'room-minisled': 110,
  'room-cocoa': 90,
  icicle: 60,
  blossom: 60,
  raindrop: 50,
  'leaf-red': 60,
  'leaf-orange': 60,
};

const isSticker = (kind: string): kind is `sticker-${StickerArt}` => kind.startsWith('sticker-') && kind.slice(8) in STICKER_TEX;
export const stickerKind = (art: StickerArt): string => `sticker-${art}`;

/** About how wide a piece is at scale 1 (for its touch area and the tray). */
export function pieceBox(kind: string): number {
  if (TEXTURE_PIECES[kind]) return TEXTURE_PIECES[kind].box;
  if (isSticker(kind)) return STICKER_BOX;
  return DRAWN_BOX[kind] ?? 64;
}

function fitImage(scene: Phaser.Scene, tex: string, box: number): Phaser.GameObjects.Image {
  const { width, height } = artSize(tex);
  return scene.add.image(0, 0, tex).setScale(box / Math.max(width, height));
}

function star(g: Phaser.GameObjects.Graphics, r: number, points: number, inner: number, fill: number): void {
  const pts: Phaser.Math.Vector2[] = [];
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const rr = i % 2 ? r * inner : r;
    pts.push(new Phaser.Math.Vector2(Math.cos(a) * rr, Math.sin(a) * rr));
  }
  g.fillStyle(fill, 1).fillPoints(pts, true);
  g.lineStyle(LINE, INK, 1).strokePoints(pts, true);
}

/** A six-pointed paper star of two triangles (a common Hanukkah decoration). */
function sixStar(g: Phaser.GameObjects.Graphics, r: number, fill: number): void {
  for (const flip of [1, -1]) {
    const pts = [0, 1, 2].map((i) => {
      const a = flip * (-Math.PI / 2) + (i * Math.PI * 2) / 3;
      return new Phaser.Math.Vector2(Math.cos(a) * r, Math.sin(a) * r);
    });
    g.fillStyle(fill, 1).fillPoints(pts, true);
    g.lineStyle(LINE, INK, 1).strokePoints(pts, true);
  }
}

function bulb(g: Phaser.GameObjects.Graphics, color: number): void {
  g.lineStyle(LINE, INK, 1);
  g.fillStyle(Palette.silver, 1).fillRect(-8, -26, 16, 12).strokeRect(-8, -26, 16, 12);
  g.fillStyle(color, 1).fillEllipse(0, 2, 30, 38).strokeEllipse(0, 2, 30, 38);
  g.fillStyle(Palette.white, 0.8).fillEllipse(-6, -4, 7, 11);
}

function gumdrop(g: Phaser.GameObjects.Graphics, color: number): void {
  g.lineStyle(LINE, INK, 1);
  g.fillStyle(color, 1);
  g.beginPath();
  g.arc(0, 10, 24, Math.PI, 0, false);
  g.closePath();
  g.fillPath().strokePath();
  g.fillStyle(Palette.white, 0.7).fillCircle(-8, -2, 4);
}

function cane(g: Phaser.GameObjects.Graphics): void {
  const path = (width: number, color: number) => {
    g.lineStyle(width, color, 1);
    g.beginPath();
    g.moveTo(8, 30);
    g.lineTo(8, -12);
    g.arc(-6, -12, 14, 0, Math.PI, true);
    g.strokePath();
  };
  path(16, INK);
  path(9, Palette.white);
  g.lineStyle(5, Palette.berry, 1);
  for (const y of [22, 8, -6]) g.lineBetween(3, y + 4, 13, y - 2);
}

function chain(g: Phaser.GameObjects.Graphics, color: number): void {
  g.lineStyle(LINE, INK, 1);
  for (const x of [-22, 0, 22]) {
    g.fillStyle(color, 1).fillEllipse(x, 0, 26, 36);
    g.strokeEllipse(x, 0, 26, 36);
    g.fillStyle(Palette.winterSky, 1).fillEllipse(x, 0, 10, 18);
    g.strokeEllipse(x, 0, 10, 18);
  }
}

function heart(g: Phaser.GameObjects.Graphics, color: number): void {
  g.lineStyle(LINE, INK, 1);
  g.fillStyle(color, 1);
  g.fillCircle(-10, -6, 13).fillCircle(10, -6, 13);
  g.fillTriangle(-22, 0, 22, 0, 0, 24);
  g.beginPath();
  g.arc(-10, -6, 13, Math.PI * 0.8, Math.PI * 1.95, false);
  g.arc(10, -6, 13, Math.PI * 1.05, Math.PI * 0.2, false);
  g.lineTo(0, 24);
  g.closePath();
  g.strokePath();
}

/** Draw one piece into `g` (Graphics pieces only). Returns false for kinds drawn from art. */
function drawShape(g: Phaser.GameObjects.Graphics, kind: string): boolean {
  if (kind.startsWith('ornament-')) {
    const c = kind.slice(9) as XmasColor;
    if (!XMAS_COLORS.includes(c)) return false;
    drawOrnament(g, 0, 4, 24, COLOR[c]);
    return true;
  }
  switch (kind) {
    case 'topper-bow':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.berry, 1);
      g.fillTriangle(0, 0, -30, -16, -30, 16).strokeTriangle(0, 0, -30, -16, -30, 16);
      g.fillTriangle(0, 0, 30, -16, 30, 16).strokeTriangle(0, 0, 30, -16, 30, 16);
      g.fillCircle(0, 0, 9).strokeCircle(0, 0, 9);
      return true;
    case 'light':
      bulb(g, Palette.sun);
      return true;
    case 'light-blue':
      bulb(g, Palette.blue);
      return true;
    case 'candy-cane':
      cane(g);
      return true;
    case 'snowflake':
      g.lineStyle(9, INK, 1);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        g.lineBetween(-Math.cos(a) * 28, -Math.sin(a) * 28, Math.cos(a) * 28, Math.sin(a) * 28);
      }
      g.lineStyle(5, Palette.white, 1);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        g.lineBetween(-Math.cos(a) * 26, -Math.sin(a) * 26, Math.cos(a) * 26, Math.sin(a) * 26);
      }
      return true;
    case 'icing':
      g.lineStyle(14, INK, 1);
      g.beginPath();
      g.moveTo(-42, 0);
      for (let x = -42; x <= 42; x += 6) g.lineTo(x, Math.sin(x / 7) * 8);
      g.strokePath();
      g.lineStyle(8, Palette.white, 1);
      g.beginPath();
      g.moveTo(-42, 0);
      for (let x = -42; x <= 42; x += 6) g.lineTo(x, Math.sin(x / 7) * 8);
      g.strokePath();
      return true;
    case 'gumdrop-red':
      gumdrop(g, Palette.berry);
      return true;
    case 'gumdrop-green':
      gumdrop(g, Palette.leaf);
      return true;
    case 'gumdrop-yellow':
      gumdrop(g, Palette.sun);
      return true;
    case 'peppermint':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.white, 1).fillCircle(0, 0, 26);
      g.fillStyle(Palette.coral, 1);
      for (let i = 0; i < 6; i += 2) g.slice(0, 0, 26, (i * Math.PI) / 3, ((i + 1) * Math.PI) / 3).fillPath();
      g.strokeCircle(0, 0, 26);
      return true;
    case 'cookie-star':
      star(g, 30, 5, 0.5, Palette.wood);
      return true;
    case 'sweet-heart':
      heart(g, Palette.berry);
      return true;
    case 'chain-blue':
      chain(g, Palette.blue);
      return true;
    case 'chain-white':
      chain(g, Palette.white);
      return true;
    case 'star-blue':
      sixStar(g, 30, Palette.blue);
      return true;
    case 'star-white':
      sixStar(g, 30, Palette.white);
      return true;
    case 'mishumaa':
      // The seven candles: three red, one black in the middle, three green (docs/sources.md).
      [KWANZAA_COLOR.red, KWANZAA_COLOR.red, KWANZAA_COLOR.red, KWANZAA_COLOR.black, KWANZAA_COLOR.green, KWANZAA_COLOR.green, KWANZAA_COLOR.green].forEach((c, i) =>
        drawCandle(g, -48 + i * 16, 34, 12, 60, c),
      );
      return true;
    case 'cloth-stripes':
      g.lineStyle(LINE, INK, 1);
      [Palette.kwanzaaRed, Palette.candleBlack, Palette.kwanzaaGreen, Palette.sun].forEach((c, i) => g.fillStyle(c, 1).fillRect(-60, -30 + i * 15, 120, 15));
      g.strokeRect(-60, -30, 120, 60);
      return true;
    case 'cloth-blocks':
      g.lineStyle(LINE, INK, 1);
      for (let r = 0; r < 2; r++)
        for (let c = 0; c < 4; c++) g.fillStyle([Palette.kwanzaaGreen, Palette.sun, Palette.kwanzaaRed, Palette.candleBlack][(r + c) % 4], 1).fillRect(-60 + c * 30, -30 + r * 30, 30, 30);
      g.strokeRect(-60, -30, 120, 60);
      return true;
    case 'hat':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.ink, 1);
      g.fillRect(-22, -34, 44, 46);
      g.fillRoundedRect(-38, 8, 76, 12, 5);
      g.fillStyle(Palette.berry, 1).fillRect(-22, -2, 44, 9);
      return true;
    case 'scarf':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.coral, 1);
      g.fillRoundedRect(-44, -12, 88, 22, 10).strokeRoundedRect(-44, -12, 88, 22, 10);
      g.fillRect(14, 4, 20, 40).strokeRect(14, 4, 20, 40);
      g.fillStyle(Palette.sun, 1).fillRect(14, 30, 20, 7);
      return true;
    case 'pebble':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.ink, 1).fillEllipse(0, 0, 22, 18);
      g.fillStyle(Palette.white, 0.5).fillCircle(-4, -3, 3);
      return true;
    case 'button-red':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.berry, 1).fillCircle(0, 0, 14).strokeCircle(0, 0, 14);
      g.fillStyle(INK, 1).fillCircle(-4, -3, 2.5).fillCircle(4, -3, 2.5).fillCircle(-4, 4, 2.5).fillCircle(4, 4, 2.5);
      return true;
    case 'stick-arm':
      g.lineStyle(10, INK, 1).lineBetween(-40, 18, 40, -18).lineBetween(18, -8, 30, -30);
      g.lineStyle(5, Palette.woodDark, 1).lineBetween(-40, 18, 40, -18).lineBetween(18, -8, 30, -30);
      return true;
    case 'mitten':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.blue, 1);
      g.fillRoundedRect(-16, -22, 32, 44, 14).strokeRoundedRect(-16, -22, 32, 44, 14);
      g.fillEllipse(-20, -2, 14, 22).strokeEllipse(-20, -2, 14, 22);
      g.fillStyle(Palette.white, 1).fillRect(-16, 14, 32, 8);
      return true;
    case 'earmuffs':
      g.lineStyle(8, INK, 1);
      g.beginPath();
      g.arc(0, 8, 28, Math.PI, 0, false);
      g.strokePath();
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.berry, 1);
      g.fillCircle(-28, 10, 13).strokeCircle(-28, 10, 13);
      g.fillCircle(28, 10, 13).strokeCircle(28, 10, 13);
      return true;
    // Shapes for building the gingerbread house (BD-02 L2, L3).
    case 'square':
      g.lineStyle(LINE + 2, INK, 1).fillStyle(Palette.wood, 1).fillRect(-45, -45, 90, 90).strokeRect(-45, -45, 90, 90);
      return true;
    case 'triangle':
      g.lineStyle(LINE + 2, INK, 1).fillStyle(Palette.woodDark, 1).fillTriangle(0, -42, -52, 40, 52, 40).strokeTriangle(0, -42, -52, 40, 52, 40);
      return true;
    case 'rectangle':
      g.lineStyle(LINE + 2, INK, 1).fillStyle(Palette.berry, 1).fillRect(-28, -48, 56, 96).strokeRect(-28, -48, 56, 96);
      return true;
    case 'circle':
      g.lineStyle(LINE + 2, INK, 1).fillStyle(Palette.sun, 1).fillCircle(0, 0, 46).strokeCircle(0, 0, 46);
      return true;
    // Build a house's parts (BD-06).
    case 'window-square':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.portalLight, 1).fillRect(-30, -30, 60, 60).strokeRect(-30, -30, 60, 60);
      g.lineBetween(0, -30, 0, 30).lineBetween(-30, 0, 30, 0);
      return true;
    case 'window-round':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.sun, 1).fillCircle(0, 0, 30).strokeCircle(0, 0, 30);
      g.lineBetween(0, -30, 0, 30).lineBetween(-30, 0, 30, 0);
      return true;
    case 'house-door':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.woodDark, 1).fillRoundedRect(-28, -44, 56, 88, { tl: 26, tr: 26, bl: 0, br: 0 });
      g.strokeRoundedRect(-28, -44, 56, 88, { tl: 26, tr: 26, bl: 0, br: 0 });
      g.fillStyle(Palette.sun, 1).fillCircle(14, 6, 5).strokeCircle(14, 6, 5);
      return true;
    case 'chimney':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.berry, 1).fillRect(-20, -30, 40, 66).strokeRect(-20, -30, 40, 66);
      g.fillStyle(Palette.ink, 1).fillRect(-26, -38, 52, 12);
      g.fillStyle(Palette.cloud, 0.9).fillCircle(4, -54, 10).fillCircle(18, -66, 8);
      return true;
    // My room's furniture (BD-07).
    case 'room-rug':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.lilac, 1).fillEllipse(0, 0, 170, 60).strokeEllipse(0, 0, 170, 60);
      g.lineStyle(4, Palette.white, 1).strokeEllipse(0, 0, 120, 36);
      return true;
    case 'room-lamp':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.ink, 1).fillRect(-4, -14, 8, 50).fillRoundedRect(-22, 34, 44, 10, 4);
      g.fillStyle(Palette.flameCore, 1).fillTriangle(-30, -12, 30, -12, 0, -44);
      g.fillRect(-30, -24, 60, 14).strokeRect(-30, -24, 60, 14);
      return true;
    case 'room-shelf':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.wood, 1).fillRect(-58, 8, 116, 12).strokeRect(-58, 8, 116, 12);
      g.fillStyle(Palette.blue, 1).fillRect(-46, -26, 14, 34).strokeRect(-46, -26, 14, 34);
      g.fillStyle(Palette.berry, 1).fillRect(-30, -20, 14, 28).strokeRect(-30, -20, 14, 28);
      g.fillStyle(Palette.sun, 1).fillCircle(24, -6, 14).strokeCircle(24, -6, 14);
      return true;
    case 'room-plant':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.leaf, 1);
      g.fillEllipse(-12, -14, 22, 40).strokeEllipse(-12, -14, 22, 40);
      g.fillEllipse(12, -14, 22, 40).strokeEllipse(12, -14, 22, 40);
      g.fillStyle(Palette.coral, 1).fillRect(-20, 6, 40, 32).strokeRect(-20, 6, 40, 32);
      return true;
    case 'room-chair':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.blue, 1);
      g.fillRoundedRect(-30, -40, 60, 44, 10).strokeRoundedRect(-30, -40, 60, 44, 10);
      g.fillRoundedRect(-36, 2, 72, 18, 6).strokeRoundedRect(-36, 2, 72, 18, 6);
      g.fillStyle(Palette.woodDark, 1).fillRect(-30, 20, 8, 22).fillRect(22, 20, 8, 22);
      return true;
    case 'room-ball':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.berry, 1).fillCircle(0, 0, 22).strokeCircle(0, 0, 22);
      g.fillStyle(Palette.white, 1).fillRect(-22, -4, 44, 8);
      g.strokeCircle(0, 0, 22);
      return true;
    // Cozy Shop decor (PANT-2640).
    case 'room-globe':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.woodDark, 1).fillRoundedRect(-30, 18, 60, 18, 6).strokeRoundedRect(-30, 18, 60, 18, 6);
      g.fillStyle(Palette.portalLight, 0.9).fillCircle(0, -8, 30).strokeCircle(0, -8, 30);
      g.fillStyle(Palette.white, 1).fillCircle(-12, -14, 4).fillCircle(8, -24, 3).fillCircle(12, -2, 4).fillEllipse(0, 14, 44, 10);
      return true;
    case 'room-starlamp':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.ink, 1).fillRect(-4, 0, 8, 36).fillRoundedRect(-22, 34, 44, 10, 4);
      drawStar(g, 0, -16, 26, Palette.sun);
      return true;
    case 'room-minisled':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.berry, 1).fillRoundedRect(-44, -18, 88, 22, 8).strokeRoundedRect(-44, -18, 88, 22, 8);
      g.lineStyle(6, Palette.woodDark, 1).lineBetween(-46, 18, 40, 18).lineBetween(-30, 4, -30, 18).lineBetween(26, 4, 26, 18);
      g.beginPath();
      g.arc(42, 8, 10, -Math.PI / 2, Math.PI / 2, false);
      g.strokePath();
      return true;
    case 'room-cocoa':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.wood, 1).fillEllipse(0, 26, 84, 18).strokeEllipse(0, 26, 84, 18);
      for (const x of [-22, 20]) {
        g.fillStyle(Palette.white, 1).fillRoundedRect(x - 14, -8, 28, 32, 6).strokeRoundedRect(x - 14, -8, 28, 32, 6);
        g.fillStyle(Palette.woodDark, 1).fillEllipse(x, -6, 22, 6);
      }
      g.lineStyle(3, Palette.cloud, 0.9).lineBetween(-22, -16, -18, -30).lineBetween(20, -16, 24, -30);
      return true;
    // The seasonal tree's pieces (BD-10).
    case 'icicle':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.snowShade, 1).fillTriangle(-16, -26, 16, -26, 0, 30).strokeTriangle(-16, -26, 16, -26, 0, 30);
      g.fillStyle(Palette.white, 1).fillTriangle(-8, -22, 0, -22, -2, 6);
      return true;
    case 'blossom':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.cheek, 1);
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * Math.PI * 2) / 5;
        g.fillCircle(Math.cos(a) * 14, Math.sin(a) * 14, 11).strokeCircle(Math.cos(a) * 14, Math.sin(a) * 14, 11);
      }
      g.fillStyle(Palette.sun, 1).fillCircle(0, 0, 8).strokeCircle(0, 0, 8);
      return true;
    case 'raindrop':
      g.lineStyle(LINE, INK, 1).fillStyle(Palette.blue, 1);
      g.fillCircle(0, 8, 16).fillTriangle(-15, 3, 15, 3, 0, -24);
      g.beginPath();
      g.moveTo(0, -24);
      g.lineTo(15, 3);
      g.arc(0, 8, 16, -0.32, Math.PI + 0.32, false);
      g.closePath();
      g.strokePath();
      g.fillStyle(Palette.white, 0.7).fillCircle(-5, 6, 4);
      return true;
    case 'leaf-red':
    case 'leaf-orange':
      g.lineStyle(LINE, INK, 1).fillStyle(kind === 'leaf-red' ? Palette.kwanzaaRed : Palette.flame, 1);
      g.fillEllipse(0, 0, 34, 52).strokeEllipse(0, 0, 34, 52);
      g.lineBetween(0, -22, 0, 34);
      g.lineBetween(0, -4, -10, -12).lineBetween(0, 8, 10, 0);
      return true;
  }
  return false;
}

/** A plain five-point star, filled and outlined. */
function drawStar(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, fill: number): void {
  const pts: Phaser.Types.Math.Vector2Like[] = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const d = i % 2 ? r * 0.45 : r;
    pts.push({ x: x + Math.cos(a) * d, y: y + Math.sin(a) * d });
  }
  g.fillStyle(fill, 1).fillPoints(pts, true).strokePoints(pts, true);
}

/** A new container showing the piece, centred on (x, y). */
export function makePiece(scene: Phaser.Scene, kind: string, x = 0, y = 0): Phaser.GameObjects.Container {
  const c = scene.add.container(x, y);
  const tex = TEXTURE_PIECES[kind];
  if (tex) c.add(fitImage(scene, tex.tex, tex.box));
  else if (isSticker(kind)) c.add(fitImage(scene, STICKER_TEX[kind.slice(8) as StickerArt], STICKER_BOX));
  else {
    const g = scene.add.graphics();
    if (!drawShape(g, kind)) {
      // Nothing of a piece that could not be made stays in the scene.
      g.destroy();
      c.destroy();
      throw new Error(`No drawing for piece "${kind}"`);
    }
    c.add(g);
  }
  const box = Math.max(64, pieceBox(kind));
  c.setSize(box, box);
  return c;
}

/**
 * Whether this build has a drawing for a piece kind (`makePiece` throws for one it has not). A
 * picture she saved can hold a kind a later build no longer has: a sticker or a shape renamed or
 * removed since she made it.
 */
export function knownPiece(scene: Phaser.Scene, kind: string): boolean {
  if (TEXTURE_PIECES[kind] || isSticker(kind)) return true;
  const g = scene.make.graphics({}, false);
  const known = drawShape(g, kind);
  g.destroy();
  return known;
}
