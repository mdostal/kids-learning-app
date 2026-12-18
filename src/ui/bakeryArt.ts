import { freshCake, type Cake, type Icing, type Item } from '../core/lantern/bakery';

type Pen = CanvasRenderingContext2D;
const cocoa = '#592e39';
const cream = '#fff2cf';
const jam = '#e44863';
const honey = '#ffc158';
const mint = '#5ccabb';
const tint = { rose: '#ff50bf', lime: '#b0fa46', sky: '#38ebff' };
const marks = { star: '★', heart: '♥', circle: '●', rose: '♥', lime: '★', sky: '◆' };

function path(p: Pen, d: string, color: string, width = 3) {
  const shape = new Path2D(d);
  p.fillStyle = color;
  p.fill(shape);
  p.lineJoin = p.lineCap = 'round';
  p.strokeStyle = cocoa;
  p.lineWidth = width;
  p.stroke(shape);
}

function mark(p: Pen, text: string, x: number, y: number, size: number) {
  p.fillStyle = cocoa;
  p.font = 'bold ' + size + 'px sans-serif';
  p.textAlign = 'center';
  p.textBaseline = 'middle';
  p.fillText(text, x, y);
}

function swirl(p: Pen, color: Icing) {
  path(p, 'M-20 0Q-28 -11 -15 -14Q-19 -21 -6 -22Q0 -23 -2 -33Q14 -29 13 -18Q24 -16 19 -9Q27 -6 20 0Z', tint[color]);
  path(p, 'M-15 -14Q-3 -10 13 -18M-7 -6Q7 -4 19 -9', 'transparent', 2);
  mark(p, marks[color], 0, -13, 12);
}

/** Same 100-unit picture for the recipe, counter and village sign. */
export function pastry(p: Pen, cake: Cake) {
  p.save();
  p.translate(50, 93);
  const scale = 82 / (52 + (cake.layers - 1) * 22 + (cake.left ? 27 : 0) + (cake.extras.length ? 15 : 0));
  p.scale(Math.min(1, scale), Math.min(1, scale));
  path(p, 'M-48 -4H48L40 4H-40Z', mint);
  if (cake.base === 'gingerbread') {
    path(p, 'M-37 -29C-37 6 37 6 37 -29S-37 -64 -37 -29Z', '#bc6533');
    path(p, 'M-13 -23Q0 -8 13 -23', 'transparent');
    mark(p, '•  •', 0, -35, 23);
  } else {
    path(p, 'M-36 -34H36L29 -4H-29Z', jam);
    mark(p, marks[cake.wrapper], 0, -18, 24);
  }
  for (let i = 1; i < cake.layers; i++) {
    path(p, 'M-35 -55H35V-34H-35Z', honey);
    path(p, 'M-35 -45H35', cream);
    p.translate(0, -22);
  }
  if (cake.base !== 'gingerbread') {
    path(p, 'M-35 -30C-53 -32 -43 -52 -25 -51Q0 -70 25 -51C43 -52 53 -32 35 -30Z', cake.base === 'muffin' ? honey : cream);
    if (cake.base === 'muffin') mark(p, '• • •', 0, -43, 19);
  }
  p.translate(0, -49);
  for (const side of ['left', 'right'] as const) {
    const color = cake[side];
    if (!color) continue;
    p.save();
    p.scale(side === 'left' ? 1 : -1, 1);
    p.translate(-21, 0);
    swirl(p, color);
    p.restore();
  }
  if (cake.extras.includes('sprinkles')) sprinkles(p);
  if (cake.extras.includes('eyes')) mark(p, '◉ ◉', 0, 9, 21);
  p.translate(0, cake.left ? -29 : -5);
  if (cake.extras.includes('berry')) berry(p);
  if (cake.extras.includes('crown')) mark(p, '♛', 13, -7, 27);
  p.restore();
}

function berry(p: Pen) {
  path(p, 'M0 4C-30 -18 30 -18 0 4Z', jam, 2);
  path(p, 'M-6 -15L0 -12L6 -15L0 -8Z', mint, 2);
}
function sprinkles(p: Pen) {
  for (let i = 0; i < 12; i++) {
    p.fillStyle = [jam, mint, honey][i % 3];
    p.fillRect(-36 + i * 6, (i * 13 % 19) - 8, 4, 8);
  }
}

export function icon(item: Item | 'bowl' | 'book' | 'palette' | 'home' | 'help', scoops = 0) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 300;
  const p = canvas.getContext('2d')!;
  p.scale(3, 3);
  switch (item) {
    case 'muffin': case 'cupcake': case 'gingerbread': pastry(p, freshCake(item)); break;
    case 'rose': case 'lime': case 'sky': p.translate(50, 81); p.scale(1.8, 1.8); swirl(p, item); break;
    case 'scoop':
      path(p, 'M10 49H62L88 24L94 33L62 62Q36 95 10 49Z', mint);
      path(p, 'M10 49Q36 12 62 49Z', cream); break;
    case 'egg': path(p, 'M50 12C25 12 0 86 50 86S75 12 50 12Z', '#ffd99f'); break;
    case 'whisk':
      path(p, 'M56 45L80 11L90 21L61 51Z', jam);
      path(p, 'M57 42C0 38 2 98 36 85Q62 77 61 48M57 42Q-10 104 61 48', 'transparent'); break;
    case 'roller': case 'spatula':
      p.translate(50, 50); p.rotate(-.75);
      path(p, 'M-46 -6H46V6H-46Z', honey);
      path(p, item === 'roller' ? 'M-29 -18H29V18H-29Z' : 'M-46 -20H-6L5 0L-6 20H-46Z', item === 'roller' ? '#dc8a50' : mint); break;
    case 'bowl':
      path(p, 'M7 42H93Q76 114 20 68Z', mint);
      if (scoops) path(p, 'M8 42Q48 8 92 42Z', cream);
      if (scoops >= 4) mark(p, scoops === 4 ? '◉' : '◎', 50, 34, 25);
      mark(p, '• '.repeat(Math.min(3, scoops)).trim(), 50, 57, 22); break;
    case 'half': case 'whole':
      path(p, 'M50 12A38 38 0 1 1 49.9 12Z', cream);
      path(p, 'M50 12A38 38 0 0 1 50 88Z', jam);
      if (item === 'whole') path(p, 'M50 88A38 38 0 0 1 50 12Z', jam);
      break;
    case 'star': case 'heart': case 'circle':
      path(p, 'M6 22H94L83 81H17Z', jam); mark(p, marks[item], 50, 51, 46); break;
    case 'layer': pastry(p, { ...freshCake(), layers: 3 }); mark(p, '+', 83, 20, 36); break;
    case 'berry': p.translate(50, 71); p.scale(3.5, 3.5); berry(p); break;
    case 'sprinkles': p.translate(50, 45); p.scale(1, 2); sprinkles(p); break;
    case 'book': path(p, 'M8 20Q28 12 50 25Q72 12 92 20V79Q72 71 50 84Q28 71 8 79ZM50 25V83', honey); mark(p, '★', 29, 48, 25); break;
    case 'palette': path(p, 'M60 83C-10 106 -7 4 55 11Q95 15 91 49Q51 47 60 83Z', mint); mark(p, '● ◆', 48, 35, 21); mark(p, '♥', 32, 59, 21); break;
    case 'home': path(p, 'M8 48L50 10L92 48H82V87H58V60H42V87H18V48Z', jam); break;
    case 'serve': path(p, 'M8 65H92L82 76H18ZM15 60Q50 -5 85 60Z', mint); mark(p, '♥', 50, 24, 24); break;
    case 'crown': case 'eyes': case 'help': mark(p, { crown: '♛', eyes: '◉◉', help: '?' }[item], 50, 52, item === 'eyes' ? 38 : 70); break;
  }
  return canvas;
}
