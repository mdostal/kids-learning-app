import type Phaser from 'phaser';
import type { Flake, Piece, Placement } from '../../core/activities/calm/globe';
import { createCanvasTexture } from '../canvasTexture';

type Brush = CanvasRenderingContext2D;
export type Art = { puff: CanvasImageSource; star: CanvasImageSource };
export function artwork(scene: Phaser.Scene): Art {
  const image = (key: string) => scene.textures.get(key).getSourceImage() as CanvasImageSource;
  return { puff: image('lantern.plush.puff.winter'), star: image('lantern.story.star') };
}

function shape(c: Brush, path: string, color: string): void {
  const outline = new Path2D(path);
  c.fillStyle = color;
  c.fill(outline);
  c.strokeStyle = '#294759';
  c.lineWidth = 3;
  c.lineJoin = 'round';
  c.stroke(outline);
}

function oval(c: Brush, x: number, y: number, w: number, h: number, color: string): void {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, 2 * Math.PI);
  c.fillStyle = color;
  c.fill();
}

const layers = ['pebbles', 'soil', 'moss'];
function ground(c: Brush, piece: string): void {
  if (piece === 'pebbles') {
    for (let i = 0; i < 8; i++) {
      oval(c, i * 13 + 4, 48 + (i % 2) * 7, 10, 9, '#394e69');
      oval(c, i * 13 + 4, 46 + (i % 2) * 7, 8, 6, i % 2 ? '#b3cbda' : '#8894ac');
    }
  } else if (piece === 'soil') {
    shape(c, 'M0 60V45 Q20 35 50 43 T100 41V60Z', '#98553d');
    for (let i = 0; i < 9; i++) oval(c, 6 + 11 * i, 49 + (i % 2) * 5, 2, 2, '#ffd79c');
  } else {
    shape(c, 'M0 60V44 Q10 26 23 42 Q32 30 45 42 Q60 20 72 40 Q95 27 100 44V60Z', '#80ba4c');
    for (let i = 0; i < 5; i++) oval(c, 12 + 18 * i, 46, 5, 3, '#deef8e');
  }
}

/** Flat picture symbols. The two plush sprites come from the installed Lantern atlas. */
export function icon(c: Brush, piece: Piece, art: Art): void {
  switch (piece) {
    case 'star':
      c.drawImage(art.star, 0, 0, 100, 100);
      break;
    case 'puff':
      c.drawImage(art.puff, 0, 0, 256, 320, 10, 0, 80, 100);
      break;
    case 'pine':
      shape(c, 'M42 95V64H58V95Z', '#a76241');
      shape(c, 'M50 4L78 42H68L89 66H77L97 85H3L23 66H11L32 42H22Z', '#158677');
      shape(c, 'M50 4L78 42L54 33L44 41L22 42Z', '#fff');
      break;
    case 'mushroom':
      shape(c, 'M39 45Q39 70 30 88Q49 100 70 88Q61 70 61 45Z', '#ffe4ab');
      shape(c, 'M5 56C6 -8 94 -8 95 56Q50 68 5 56Z', '#de5261');
      for (const [x, y] of [
        [26, 43],
        [46, 24],
        [70, 41],
      ])
        oval(c, x, y, 8, 8, '#fff6d6');
      break;
    case 'shell':
      shape(c, 'M40 87L5 41Q0 20 22 25Q32 5 50 17Q68 5 78 25Q100 20 95 41L60 87Z', '#ffad86');
      shape(c, 'M49 80L22 25L47 69L50 17L53 69L78 25L51 80Z', '#fff3d5');
      break;
    case 'cactus':
      shape(
        c,
        'M39 94V67Q9 67 9 42V32A9 9 0 0 1 27 32V44Q27 50 39 50V20A12 12 0 0 1 63 20V61Q75 61 75 50V43A8 8 0 0 1 91 43V50Q91 78 63 78V94Z',
        '#48ad79',
      );
      for (let i = 0; i < 5; i++) oval(c, 48 + (i % 2) * 7, 25 + i * 14, 2, 4, '#fff9aa');
      break;
    case 'flower':
      shape(c, 'M48 95V56H53V76Q70 60 85 67Q77 87 53 86V95Z', '#3c9d67');
      for (let i = 0; i < 6; i++)
        oval(c, 50 + 23 * Math.cos((i * Math.PI) / 3), 40 + 23 * Math.sin((i * Math.PI) / 3), 15, 15, '#e45782');
      oval(c, 50, 40, 16, 16, '#ffe98e');
      break;
    default:
      ground(c, piece);
  }
}

/** 500 square logical pixels, also used for the miniature on the village map. */
export function draw(c: Brush, art: Art, items: Placement[], habitat: string, snow: Flake[] = []): void {
  c.clearRect(0, 0, 500, 500);
  const sky = c.createLinearGradient(0, 10, 0, 420);
  sky.addColorStop(0, habitat === 'desert' ? '#ed9762' : '#4179a5');
  sky.addColorStop(1, '#d2fff3');
  c.save();
  c.beginPath();
  c.arc(250, 233, 220, 0, 2 * Math.PI);
  c.fillStyle = sky;
  c.fill();
  c.clip();
  oval(c, 330, 112, 37, 37, '#fff2be');
  for (const [x, y] of [
    [126, 162],
    [350, 200],
  ]) {
    oval(c, x, y, 75, 17, '#ffffff88');
    oval(c, x, y - 12, 36, 29, '#ffffff88');
  }
  if (habitat === 'forest') shape(c, 'M0 350L174 120L254 228L330 156L500 350Z', '#fff');
  if (habitat === 'shore') shape(c, 'M0 290Q60 254 120 290T240 290T360 290T480 290V470H0Z', '#36a7bc');
  oval(c, 250, 440, 285, habitat === 'meadow' ? 47 : 117, habitat === 'forest' ? '#fff' : '#ffda90');
  let top = 408;
  for (const layer of layers) {
    if (!items.some((i) => i.piece === layer)) continue;
    c.save();
    c.translate(20, top - 83);
    c.scale(4.6, 1.5);
    ground(c, layer);
    c.restore();
    top -= 30;
  }
  for (const { piece, x, y } of items) {
    if (layers.includes(piece)) continue;
    const size = piece === 'mushroom' ? 186 : piece === 'star' ? 84 : 130;
    const cy = piece === 'star' ? 135 + y * 60 : Math.min(top, 345) - size / 2 + 12 + y * 45;
    c.save();
    c.translate(250 + x * 112 - size / 2, cy - size / 2);
    c.scale(size / 100, size / 100);
    icon(c, piece, art);
    c.restore();
  }
  snow.forEach((f, i) => oval(c, 250 + 220 * f.x, 233 + 220 * f.y, 2 + (i % 4), 2 + (i % 4), i % 3 ? '#fff' : '#fff19a'));
  c.restore();
  c.lineCap = 'round';
  for (const [radius, start, end, width, color] of [
    [221, 0, 6.29, 9, '#f5ffff'],
    [199, 3.65, 4.28, 15, '#ffffffa8'],
    [199, 0.1, 0.5, 8, '#ffffffaa'],
  ] as const) {
    c.beginPath();
    c.arc(250, 233, radius, start, end);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.stroke();
  }
  shape(c, 'M114 416Q250 391 386 416L418 466Q250 506 82 466Z', '#9a5140');
  shape(c, 'M106 428Q250 405 394 428L402 442Q250 424 98 442Z', '#ffcb76');
  oval(c, 250, 451, 22, 22, '#ffc665');
  oval(c, 250, 451, 14, 14, '#317975');
}

export function miniature(scene: Phaser.Scene, key: string, items: Placement[], x: number, y: number) {
  const tex = scene.textures.exists(key)
    ? (scene.textures.get(key) as Phaser.Textures.CanvasTexture)
    : createCanvasTexture(scene, key, 500, 500)!;
  draw(tex.context, artwork(scene), items, 'meadow');
  tex.refresh();
  return scene.add.image(x, y, key).setDisplaySize(150, 150);
}
