import Phaser from 'phaser';
import { Palette } from '../../../core/palette';
import type { Tone } from '../../../core/sound';
import { soundShape } from '../../../core/tune';

/** A speaker with two sound waves: "tap to hear it". Centred on (x, y), about `size` wide. */
export function drawSpeaker(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number): void {
  const u = size / 8;
  g.fillStyle(Palette.ink, 1);
  g.fillRect(x - 4 * u, y - 1.5 * u, 2 * u, 3 * u);
  g.fillTriangle(x - 2 * u, y - 1.5 * u, x + 0.5 * u, y - 3.5 * u, x + 0.5 * u, y + 3.5 * u);
  g.fillTriangle(x - 2 * u, y - 1.5 * u, x - 2 * u, y + 1.5 * u, x + 0.5 * u, y + 3.5 * u);
  g.lineStyle(Math.max(3, u * 0.7), Palette.ink, 1);
  for (const r of [2, 3.5]) {
    g.beginPath();
    g.arc(x + 0.5 * u, y, r * u, -Math.PI / 4, Math.PI / 4);
    g.strokePath();
  }
}

/**
 * The picture caption of a sound, for children who cannot read the word yet:
 * a line that rises and falls with the pitch, broken where the sound rests.
 * Fits in a w x h box whose left middle is (x, y).
 */
export function drawSoundShape(g: Phaser.GameObjects.Graphics, tones: readonly Tone[], x: number, y: number, w: number, h: number): void {
  g.lineStyle(10, Palette.ink, 1);
  for (const seg of soundShape(tones)) {
    const x0 = x + seg.start * w;
    const x1 = x + seg.end * w;
    const y0 = y + h / 2 - seg.from * h;
    const y1 = y + h / 2 - seg.to * h;
    g.lineBetween(x0, y0, x1, y1);
    g.fillStyle(Palette.ink, 1).fillCircle(x0, y0, 5).fillCircle(x1, y1, 5);
  }
}
