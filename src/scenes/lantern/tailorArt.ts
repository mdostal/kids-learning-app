import type Phaser from 'phaser';
import type { Pattern } from '../../core/lantern/tailor';
import { createCanvasTexture } from '../canvasTexture';
import type { PuppetView } from '../../puppet/phaser/PuppetView';

type Brush = CanvasRenderingContext2D;
export const swatches = { velvet: '#b4ceff', fleece: '#99dab0', felt: '#f5b4ce' };

function oval(c: Brush, x: number, y: number, w: number, h: number, fill: string) {
  c.beginPath();
  c.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

export function token(c: Brush, wood: Pattern['heart']) {
  const heart = new Path2D('M0 14 Q-22 -1 -13 -10 Q-7 -16 0 -8 Q7 -16 13 -10 Q22 -1 0 14Z');
  c.fillStyle = wood === 'oak' ? '#edaa56' : '#c56643';
  c.strokeStyle = '#743926';
  c.lineWidth = 2;
  c.fill(heart);
  c.stroke(heart);
  c.save();
  c.clip(heart);
  c.strokeStyle = '#75341755';
  c.lineWidth = 1;
  for (let y = -8; y <= 12; y += 4) {
    c.beginPath();
    c.moveTo(-16, y);
    c.quadraticCurveTo(0, y - 6, 16, y);
    c.stroke();
  }
  c.restore();
  oval(c, 0, 1, 2, 2, '#743926');
}

// Use Sprout's front cell only. Puff supplies the ears and the rear pose's pompom.
export function paintFriend(scene: Phaser.Scene, c: Brush, p: Pattern, sewn: boolean) {
  const sheet = (name: string) => scene.textures.get('lantern.plush.' + name).getSourceImage() as CanvasImageSource;
  const base = sheet('sprout');
  c.clearRect(0, 0, 256, 320);
  c.save();
  c.translate(128, 308);
  if (p.body === 'round') c.scale(1.17, 0.91);
  c.translate(-128, -308);
  // A pompom behind the right paw.
  c.save();
  c.beginPath();
  c.arc(196, 245, 21, 0, 2 * Math.PI);
  c.clip();
  c.drawImage(sheet('puff'), 319, 541, 44, 44, 174, 223, 44, 44);
  c.restore();
  for (const side of [1,-1]) {
    c.save();
    if (side < 0) { c.translate(256, 0); c.scale(-1, 1); }
    if (p.ears === 'bear') {
      c.beginPath();
      c.arc(78, 82, 29, 0, 2 * Math.PI);
      c.clip();
      c.drawImage(sheet('puff'), 47, 57, 56, 60, 47, 49, 62, 66);
    }
    else if (p.ears === 'leaf') c.drawImage(base, 57, 39, 54, 55, 57, 39, 54, 55);
    else {
      c.beginPath();
      if (p.ears === 'bunny') c.ellipse(87, 52, 20, 49, -0.2, 0, 2 * Math.PI);
      else { c.moveTo(53, 31); c.lineTo(60, 113); c.lineTo(118, 78); c.closePath(); }
      c.clip();
      c.drawImage(base, 99, 80, 59, 29, 50, 0, 70, 114);
      oval(c, 83, 64, 9, 28, '#fff1cb');
    }
    c.restore();
  }
  c.save();
  c.clip(new Path2D('M0 116 H66 Q88 69 128 69 Q168 69 190 116 H256 V320 H0Z'));
  c.drawImage(base, 0, 0, 256, 320, 0, 0, 256, 320);
  c.restore();
  c.restore();
  // Preserve the fabric shading, dark eyes and cream yarn while changing dyed fibres.
  const pixels = c.getImageData(0, 0, 256, 320);
  const rgb = swatches[p.fur].slice(1).match(/../g)!.map(v => parseInt(v, 16));
  const d = pixels.data;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i+3] || Math.max(d[i+1], d[i+2]) < d[i] + 9) continue;
    const light = (d[i+1] + d[i+2]) / 400;
    for (let j = 0; j < 3; j++) d[i+j] = rgb[j] * light;
  }
  c.putImageData(pixels, 0, 0);
  c.save();
  c.translate(128, 308);
  if (p.body === 'round') c.scale(1.17, 0.91);
  c.translate(-128, -308);
  c.textAlign = 'center';
  c.font = 'bold 19px sans-serif';
  c.fillStyle = '#a34056';
  for (const x of [85,171]) c.fillText({ cross: '×', flower: '✿', dash: '≋' }[p.cheeks], x, 144);
  oval(c, 128, 231, 38, 35, '#ffeacc');
  c.strokeStyle = '#a25e4a';
  c.lineWidth = 2;
  c.setLineDash([4,3]);
  if (sewn) c.stroke();
  c.setLineDash([]);
  if (p.belly === 'stripes') {
    c.fillStyle = '#45848c';
    for (const y of [220,233,246]) c.fillRect(104, y, 48, 6);
  } else if (p.belly === 'button') {
    oval(c, 128, 236, 18, 18, '#407384');
    for (const x of [122,134]) for (const y of [230,242]) oval(c, x, y, 3, 3, 'white');
  } else {
    for (const x of [108,128,148]) for (const y of [226,244]) oval(c, x, y, 6, 6, '#a45152');
  }
  c.translate(128, 199);
  token(c, p.heart);
  c.restore();
}

export function fitPattern(view: PuppetView, p: Pattern) {
  const scene = view.scene;
  const key = 'tailored-' + scene.scene.key;
  const texture = createCanvasTexture(scene, key, 256, 320);
  if (!texture) return;
  paintFriend(scene, texture.context, p, true);
  texture.refresh();
  view.useTailoredCoat(key);
  view.once('destroy', () => scene.textures.remove(key));
}
