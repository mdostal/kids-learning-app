import type { Shoe } from '../core/cobbler';

const outlines = {
  rain: 'M22 17H97L91 91Q95 113 142 116Q174 118 171 151H21Z',
  snow: 'M19 39H103L105 96Q112 104 143 105Q177 109 172 151H16Z',
  cowboy: 'M19 13Q57 51 99 13L93 97Q111 131 179 117Q167 151 106 151H21Z',
  sneaker: 'M15 88Q51 112 76 77L125 111Q173 114 174 151H15Z',
  slipper: 'M14 110Q66 143 109 107Q166 86 176 151H28Q10 140 14 110Z',
  sandal: 'M15 136V88H31V126H91L82 97Q97 89 111 97L130 129H171V151H15Z',
};
const colors = { sun: '#f5ac29', wave: '#46bcd7', berry: '#e85880', leaf: '#6bc49a' };
const motifs = {
  sun: 'M0 -13L13 0L0 13L-13 0Z',
  wave: 'M-15 -5Q-7 -15 0 -5T15 -5V5Q7 15 0 5T-15 5Z',
  berry: 'M0 13C-34 -9 -9 -19 0 -8C10 -19 33 -9 0 13Z',
  leaf: 'M-11 11Q-15 -14 13 -12Q15 14 -11 11Z',
};
type Brush = CanvasRenderingContext2D;

/** A flat paper-cut silhouette in a 190 square. The same drawing goes on the house shelf. */
export function shoeArt(c: Brush, shoe: Shoe, left = false): void {
  c.save();
  if (left) { c.translate(190, 0); c.scale(-1, 1); }
  c.lineJoin = c.lineCap = 'round';
  const ink = '#412e46';
  const cream = '#fff4da';
  function draw(path: string, fill: string, stroke = ink, width = 4) {
    const shape = new Path2D(path);
    c.fillStyle = fill;
    c.fill(shape);
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke(shape);
  }
  const { shape, trim, dye, sole } = shoe;
  const tall = ['snow', 'rain', 'cowboy'].includes(shape);
  draw(outlines[shape], colors[dye]);
  c.save();
  c.clip(new Path2D(outlines[shape]));
  for (let x = 4; x < 192; x += 29) {
    for (let y = 31; y < 150; y += 27) {
      c.save();
      c.translate(x, y + (x % 2) * 10);
      c.scale(.67, .67);
      draw(motifs[dye], '#ffffff65', 'transparent');
      c.restore();
    }
  }
  c.restore();
  if (shape === 'rain') draw('M17 12H102V29H17Z', cream);
  if (shape === 'cowboy') draw('M27 38Q59 99 92 38Q60 73 27 38Z', cream);
  if (shape === 'sneaker') draw('M129 146Q131 112 153 119Q174 124 174 149Z', cream);
  if (shape === 'slipper') draw('M115 108Q82 84 94 119L115 108Q142 124 134 93Z', '#ff90af');
  if (shape === 'snow' || trim === 'cuff') {
    c.save();
    c.translate(0, tall ? 0 : 73);
    draw('M16 53Q-2 40 13 24Q9 4 33 13Q49 0 66 12Q89 2 96 18Q124 14 111 42Q102 62 83 51Q63 63 49 52Q30 65 16 53Z', cream);
    c.restore();
  }
  draw('M12 146H178Q180 163 166 164H17Z', sole === 'soft' ? cream : '#60445d');
  for (let x = 24; x < 171; x += 23) {
    c.save();
    c.translate(x, 157);
    if (sole === 'grip') draw('M-8 0H7V16H-8Z', '#60445d');
    if (sole === 'groove') draw('M-8 -4L0 4L8 -4', 'transparent', cream);
    if (sole === 'soft') draw('M-9 0Q0 14 9 0', cream, '#b97659');
    c.restore();
  }
  if (trim === 'buckle') {
    draw('M19 102H106V122H19Z', ink);
    draw('M53 94H91V129H53Z', '#ffd657');
    draw('M63 104H81V118H63Z', ink);
  }
  if (trim === 'laces') {
    ['#ef517a', '#ffd73c', '#74eda5', '#62baff'].forEach((color, i) => {
      const d = 'M' + (44+i*8) + ' ' + (93+i*12) + 'l44 -9';
      draw(d, 'transparent', ink, 12);
      draw(d, 'transparent', color, 7);
    });
  }
  if (trim === 'sparkle') {
    for (const [x, y, size] of [[59, 110, 1], [129, 123, .65], [138, 53, .88], [165, 77, .4]]) {
      c.save();
      c.translate(x, y);
      c.scale(size, size);
      draw('M0 -27L7 -7L24 0L7 7L0 27L-7 7L-24 0L-7 -7Z', '#fff599');
      c.restore();
    }
  }
  c.restore();
}
