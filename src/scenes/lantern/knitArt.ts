import { PaletteHex as palette } from '../../core/palette';
import type Phaser from 'phaser';
import { earSpan, isHat, isTrim, type Hat, type Knit, type Piece, type Trim, type Yarn } from '../../core/lantern/millinery';
import { createCanvasTexture } from '../canvasTexture';

type Pen = CanvasRenderingContext2D;
const { ink, guideShade: wool, berry, flameCore: butter, cream } = palette;
const colors = { red: berry, cream, blue: palette.blue, gold: butter };

// Stitched paper patterns. The same paths make the rack, goal cards and worn layers.
function cut(c: Pen, color: string, path: string | Path2D, width = 3) {
  const shape = typeof path === 'string' ? new Path2D(path) : path;
  c.fillStyle = color;
  c.fill(shape);
  c.strokeStyle = ink;
  c.lineWidth = width;
  c.stroke(shape);
}

function oval(c: Pen, color: string, x: number, y: number, rx: number, ry = rx) {
  const p = new Path2D();
  p.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  cut(c, color, p);
}

function seam(c: Pen, path: string, color = cream) {
  c.save();
  c.strokeStyle = color;
  c.lineWidth = 3;
  c.setLineDash([4, 6]);
  c.stroke(new Path2D(path));
  c.restore();
}

function trim(c: Pen, t: Trim) {
  switch (t) {
    case 'pompom':
      for (let i = 0; i < 8; i++) {
        c.rotate(Math.PI / 4);
        oval(c, cream, 0, -13, 10);
      }
      oval(c, butter, 0, 0, 13);
      break;
    case 'feather':
      cut(c, wool, 'M-14 22 Q-26 -14 19 -25 L15 -4 L7 -1 L14 1 Q10 16 -14 22Z');
      seam(c, 'M-14 21 L11 -14');
      break;
    case 'ribbon':
      cut(c, berry, 'M-11 -20 L10 -20 L22 23 L8 19 L-1 26 L-3 0 L-15 22 L-23 10Z');
      seam(c, 'M-6 -15 L-16 12 M3 -15 L11 17');
      break;
    case 'bow':
      cut(c, berry, 'M0 0 Q-31 -34 -25 2 Q-26 33 0 0 Q28 30 25 0 Q28 -33 0 0Z');
      oval(c, butter, 0, 0, 8);
      break;
    case 'badge':
      oval(c, cream, 0, 0, 23);
      cut(c, butter, 'M0 -17 L5 -6 L17 -5 L8 4 L11 15 L0 10 L-11 15 L-8 4 L-17 -5 L-5 -6Z', 2);
      break;
    case 'patch':
      cut(c, wool, 'M-20 -16 L17 -21 L21 16 L-16 21Z');
      seam(c, 'M-14 -11 L12 -15 L15 11 L-11 15Z');
  }
}

function hat(c: Pen, h: Hat, span: number) {
  switch (h) {
    case 'beanie':
      cut(c, wool, 'M-65 0 Q-64 -80 0 -78 Q64 -80 65 0Z');
      for (let i = -2; i <= 2; i++) seam(c, 'M0 -74 Q'+i*22+' -56 '+i*25+' -10');
      cut(c, berry, 'M-68 -19 Q0 -10 68 -19 L68 3 Q0 14 -68 3Z');
      break;
    case 'beret':
      oval(c, ink, 12, -56, 5, 11);
      cut(c, berry, 'M-57 2 C-129 -29 25 -83 69 -45 Q99 -22 51 2Z');
      cut(c, ink, 'M-57 -9 Q2 -1 54 -12 L51 2 Q0 11 -57 2Z');
      seam(c, 'M-64 -19 Q-38 -43 25 -48');
      break;
    case 'sunhat':
      cut(c, butter, 'M-58 -6 Q-54 -65 0 -64 Q54 -65 58 -6Z');
      cut(c, berry, 'M-57 -23 L57 -23 L58 -8 L-58 -8Z');
      oval(c, butter, 0, -4, 99, 15);
      seam(c, 'M-87 -2 Q0 14 87 -2', ink);
      break;
    case 'wizard':
      cut(c, palette.lilac, 'M-78 3 Q-41 -25 -15 -102 Q-7 -116 38 -91 L10 -87 Q31 -23 78 3 Q0 17 -78 3Z');
      seam(c, 'M-52 -10 Q0 0 52 -10');
      oval(c, butter, -9, -43, 10);
      oval(c, butter, 10, -26, 5);
      break;
    case 'bonnet':
      cut(c, berry, 'M-59 55 Q-103 -59 0 -62 Q103 -59 59 55 L52 36 Q73 -10 0 -13 Q-73 -10 -52 36Z');
      for (let i = -4; i <= 4; i++) oval(c, cream, i * 15, -20 + i*i*1.45, 10);
      seam(c, 'M-60 32 L-49 63 M60 32 L49 63', berry);
      break;
    case 'visor':
      cut(c, wool, 'M-67 -19 Q0 -8 67 -19 L66 1 L-66 1Z');
      cut(c, butter, 'M-65 -4 Q0 4 65 -4 Q118 16 20 14 Q-48 12 -65 -4Z');
      break;
    case 'earmuffs':
      for (const color of [ink, berry]) {
        c.strokeStyle = color;
        c.lineWidth = color === ink ? 18 : 11;
        c.stroke(new Path2D('M-'+span+' 46 C-'+span+' -50 '+span+' -50 '+span+' 46'));
      }
      for (const side of [-span, span]) {
        oval(c, cream, side, 47, 23, 29);
        oval(c, berry, side, 47, 15, 20);
      }
  }
}

function yarn(c: Pen, y: Yarn, x: number, top: number, w: number, h: number) {
  c.fillStyle = colors[y];
  c.fillRect(x, top, w, h);
  c.save();
  c.translate(x + w/2, top + h/2);
  c.scale(h/20, h/20);
  const mark = y === 'red' ? 'M0 -6 L6 0 L0 6 L-6 0Z' : y === 'cream' ? 'M-7 -2 H7 V2 H-7Z'
    : y === 'blue' ? 'M0 -6 L7 5 H-7Z' : 'M-2 -7 H2 V-2 H7 V2 H2 V7 H-2 V2 H-7 V-2 H-2Z';
  cut(c, y === 'cream' || y === 'gold' ? ink : cream, mark, 1);
  c.restore();
}

function scarf(c: Pen, rows: Yarn[]) {
  c.save();
  c.translate(-22, 0);
  c.rotate(0.1);
  cut(c, ink, 'M-21 0 H21 V64 H-21Z');
  for (let i = 0; i < 6; i++) yarn(c, rows[i % rows.length], -20, i * 10 + 3, 40, 10);
  c.restore();
  const collar = new Path2D('M-65 -20 Q0 -10 65 -20 Q78 0 65 18 Q0 30 -65 18 Q-78 0 -65 -20Z');
  cut(c, wool, collar, 5);
  c.clip(collar);
  for (let i = 0; i < 6; i++) yarn(c, rows[i % rows.length], -72 + i*24, -20, 24, 44);
  seam(c, 'M-69 12 Q0 22 69 12', ink);
}

function paint(scene: Phaser.Scene, key: string, draw: (c: Pen) => void) {
  const tex = scene.textures.exists(key) ? scene.textures.get(key) as Phaser.Textures.CanvasTexture : createCanvasTexture(scene, key, 480, 480);
  if (!tex) return;
  const c = tex.getContext();
  c.clearRect(0, 0, 480, 480);
  c.save();
  c.scale(2, 2);
  c.translate(120, 150);
  c.lineCap = c.lineJoin = 'round';
  draw(c);
  c.restore();
  tex.refresh();
}

export function patternIcon(scene: Phaser.Scene, piece: Piece, span: number): string {
  const key = 'pattern.' + piece + (piece === 'earmuffs' ? span : '');
  if (!scene.textures.exists(key)) paint(scene, key, c => {
    c.translate(0, -30);
    if (isHat(piece)) {
      c.translate(0, piece === 'earmuffs' ? -22 : piece === 'bonnet' ? 0 : piece === 'wizard' ? 48 : 27);
      hat(c, piece, span);
    } else if (isTrim(piece)) {
      c.scale(3, 3);
      trim(c, piece);
    } else yarn(c, piece, -76, -76, 152, 152);
  });
  return key;
}

// Repaint two fixed textures per walker, never cache the combinatorial space of outfits.
export function knitLayers(scene: Phaser.Scene, skin: string, k: Knit) {
  const top = 'knit.hat.' + skin;
  const neck = 'knit.scarf.' + skin;
  if (k.hat) paint(scene, top, c => {
    hat(c, k.hat!, earSpan(skin));
    k.trims.forEach((t, i) => {
      c.save();
      const column = [0, -1, 1][i % 3];
      const x = column * 45;
      const y = -23 - Math.floor(i / 3) * 38;
      // A short loop of yarn joins the upper row even on an open visor or ear band.
      if (i >= 3 || k.hat === 'earmuffs') {
        c.strokeStyle = ink;
        c.lineWidth = 6;
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(x, i >= 3 ? -23 : -9);
        c.stroke();
      }
      c.translate(x, y);
      c.scale(0.87, 0.87);
      trim(c, t);
      c.restore();
    });
  });
  if (k.stripes.length) paint(scene, neck, c => scarf(c, k.stripes));
  return { top, neck };
}
