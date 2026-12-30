import type Phaser from 'phaser';
import { ARCH_FRAME, type ArchBox } from '../../core/lantern/places';
import { createCanvasTexture } from '../canvasTexture';

/** The opening in the frame, in parts of its width and height (printed by tools/lantern/south/ways_out.py). */
const IN_FRAME = { left: 0.151, right: 0.868, top: 0.135, spring: 0.466 } as const;
/** How high the round top of a painted opening is, in parts of its width. */
const ROUND = 0.62;
/** Pixels for each design px, as the room paintings have. */
const K = 2;

/**
 * The picture that stands in a way out (ow-06): the piece of a room, cut to the round shape of the opening, with a
 * little shade at its edge so it lies behind the wall. `framed` puts the small wooden arch round it. Returns the
 * texture's key, which holds the picture's own, and whether the picture is `shown`. When it did not load the small
 * arch stands there all the same, dark inside; a painted opening stays as it is painted (null).
 */
export function archTexture(scene: Phaser.Scene, at: ArchBox & { texture: string; of?: string; cell?: readonly number[] }): { key: string; shown: boolean } | null {
  const { textures } = scene;
  const shown = textures.exists(at.texture);
  if (!shown && !at.framed) return null;
  const frame = at.framed && textures.exists(ARCH_FRAME.texture);
  // Named by what is in it, so an arch drawn without its picture is drawn again once the picture is there.
  const key = `${at.texture}${at.of ? `.${at.of}` : ''}.${Math.round(at.width)}x${Math.round(at.height)}${at.framed ? '.framed' : ''}${at.framed && !frame ? '.plain' : ''}${shown ? '' : '.empty'}`;
  if (textures.exists(key)) return { key, shown };
  const w = Math.round(at.width * K);
  const h = Math.round(at.height * K);
  const tex = createCanvasTexture(scene, key, w, h);
  if (!tex) return null;
  const c = tex.getContext();
  const left = at.framed ? w * IN_FRAME.left : 0;
  const right = at.framed ? w * IN_FRAME.right : w;
  const top = at.framed ? h * IN_FRAME.top : 0;
  const spring = at.framed ? h * IN_FRAME.spring : w * ROUND;
  const wide = right - left;
  const high = h - top;
  c.save();
  c.beginPath();
  c.moveTo(left, h);
  c.lineTo(left, spring);
  c.ellipse(left + wide / 2, spring, wide / 2, spring - top, 0, Math.PI, 2 * Math.PI);
  c.lineTo(right, h);
  c.closePath();
  c.clip();
  if (shown) {
    // Fill the opening and keep the picture's middle, where the room's thing is.
    const src = textures.get(at.texture).getSourceImage() as HTMLImageElement;
    const [x, y, sw, sh] = at.cell ?? [0, 0, src.width, src.height];
    const s = Math.max(wide / sw, high / sh);
    c.drawImage(src, x, y, sw, sh, left + (wide - sw * s) / 2, top + (high - sh * s) / 2, sw * s, sh * s);
  } else {
    c.fillStyle = '#4a2c1a';
    c.fillRect(left, top, wide, high);
  }
  c.strokeStyle = 'rgba(36, 16, 6, 0.13)';
  for (const width of [6, 12, 20, 30]) {
    c.lineWidth = width;
    c.stroke();
  }
  c.restore();
  if (frame) c.drawImage(textures.get(ARCH_FRAME.texture).getSourceImage() as HTMLImageElement, 0, 0, w, h);
  else if (at.framed) {
    // The frame did not load: a plain wooden one.
    c.strokeStyle = '#8a5a33';
    c.lineWidth = left;
    c.beginPath();
    c.moveTo(left / 2, h);
    c.lineTo(left / 2, spring);
    c.ellipse(w / 2, spring, w / 2 - left / 2, spring - left / 2, 0, Math.PI, 2 * Math.PI);
    c.lineTo(w - left / 2, h);
    c.stroke();
  }
  tex.refresh();
  return { key, shown };
}
