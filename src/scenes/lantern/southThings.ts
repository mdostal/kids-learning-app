/**
 * The school bell rings and the pond's ducks bob (ow-04). At rest the painting itself shows; while one of them
 * moves, a patch of the painting without it is laid over the map and the thing, cut out, moves on top
 * (pictures and places: tools/lantern/south/build.py, src/core/lantern/southThings.json).
 */
import Phaser from 'phaser';
import { SOUTH_THINGS_KEY } from '../../core/lantern/assets';
import { HOME_MAP, toScreen, type Pt } from '../../core/lantern/homeMap';
import SOUTH from '../../core/lantern/southThings.json' with { type: 'json' };
import type { ThingPart } from '../../core/lantern/worldThings';

type Frame = keyof typeof SOUTH.frames;
/** Screen px for each px of the sheet. */
const SCALE = HOME_MAP.scale / SOUTH.pxPerPainting;

/** One picture of the sheet, standing where it is painted; null while the sheet is not there. */
function piece(scene: Phaser.Scene, frame: Frame, depth: number): Phaser.GameObjects.Image | null {
  if (!scene.textures.exists(SOUTH_THINGS_KEY)) return null;
  const f = SOUTH.frames[frame];
  const tex = scene.textures.get(SOUTH_THINGS_KEY);
  if (!tex.has(frame)) tex.add(frame, 0, f.x, f.y, f.width, f.height);
  const at = toScreen(f.at);
  return scene.add.image(at.x, at.y, SOUTH_THINGS_KEY, frame).setScale(SCALE).setDepth(depth);
}

/** A line that spreads out from a point and is gone: the bell's sound, a ripple on the water. */
function spread(scene: Phaser.Scene, at: Pt, from: Pt, to: Pt, look: { color: number; depth: number; delay: number; ms: number }): void {
  const line = scene.add.ellipse(at.x, at.y, from.x, from.y).setStrokeStyle(3, look.color, 0.8).setDepth(look.depth).setAlpha(0);
  scene.tweens.chain({
    targets: line,
    tweens: [
      { alpha: 1, duration: 60, delay: look.delay },
      { scaleX: to.x / from.x, scaleY: to.y / from.y, alpha: 0, duration: look.ms, ease: 'Sine.easeOut' },
    ],
    onComplete: () => line.destroy(),
  });
}

/** The furthest a thing got from where it rests while it answered a tap, as it was drawn, and the lines that spread from it (or the puffs it let go). */
export interface ThingMoved {
  angle: number;
  lift: number;
  lines: number;
}

/** Notes the furthest `thing` gets, each frame it moves. */
export function measure(thing: Phaser.GameObjects.Image, lines: number): { most: ThingMoved; note: () => void } {
  const rest = thing.y;
  const most: ThingMoved = { angle: 0, lift: 0, lines };
  const note = (): void => {
    most.angle = Math.max(most.angle, Math.abs(thing.angle));
    most.lift = Math.max(most.lift, Math.abs(thing.y - rest));
  };
  return { most, note };
}

/**
 * The bell swings from its beam, slower each time, behind the post and under the roof it is painted behind.
 * `still` (Calm, or the device asks for reduced motion): it only stirs, and no rings spread. `moved` hears how far it went.
 */
export function ringBell(scene: Phaser.Scene, still: boolean, moved?: (most: ThingMoved) => void): void {
  const at = toScreen(SOUTH.frames.bell.at);
  const bare = piece(scene, 'bell-bare', at.y + 1);
  const bell = piece(scene, 'bell', at.y + 1.1);
  const front = piece(scene, 'bell-front', at.y + 1.2);
  if (!bell) return;
  // It turns about its top, where it hangs.
  bell.setOrigin(0.5, 0).setY(at.y - bell.displayHeight / 2);
  const a = still ? 3 : 11;
  const rings = still ? [] : [150, 700];
  const { most, note } = measure(bell, rings.length);
  scene.tweens.chain({
    targets: bell,
    tweens: [a, -a * 0.85, a * 0.6, -a * 0.4, a * 0.2, 0].map((angle, i) => ({ angle, duration: i === 0 ? 200 : 340, ease: 'Sine.easeInOut', onUpdate: note })),
    onComplete: () => {
      moved?.(most);
      for (const p of [bare, bell, front]) p?.destroy();
    },
  });
  const size = bell.displayWidth;
  for (const delay of rings) spread(scene, at, { x: size, y: size }, { x: size * 2.4, y: size * 2.4 }, { color: 0xffe9a8, depth: at.y + 1.3, delay, ms: 700 });
}

/** The duck hops up on the water, dips its beak and settles, with ripples round it. `still`: a small bob, no tilt, one ripple. */
export function bobDuck(scene: Phaser.Scene, part: ThingPart, still: boolean, moved?: (most: ThingMoved) => void): void {
  const id = part.id as 'duck-brown' | 'duck-big' | 'duckling';
  const at = toScreen(SOUTH.frames[id].at);
  const bare = piece(scene, `${id}-bare`, at.y + 1);
  const duck = piece(scene, id, at.y + 1.2);
  if (!duck) return;
  const { y } = duck;
  const up = still ? 3 : 13;
  const tilt = still ? 0 : 9;
  const ripples = still ? [200] : [200, 520];
  const { most, note } = measure(duck, ripples.length);
  scene.tweens.chain({
    targets: duck,
    tweens: [
      { y: y - up, angle: -tilt, duration: 170, ease: 'Sine.easeOut' },
      { y: y + up * 0.35, angle: tilt, duration: 220, ease: 'Sine.easeInOut' },
      { y: y - up * 0.3, angle: -tilt * 0.5, duration: 220, ease: 'Sine.easeInOut' },
      { y: y + up * 0.12, angle: tilt * 0.25, duration: 200, ease: 'Sine.easeInOut' },
      { y, angle: 0, duration: 200, ease: 'Sine.easeInOut' },
    ].map((step) => ({ ...step, onUpdate: note })),
    onComplete: () => {
      moved?.(most);
      bare?.destroy();
      duck.destroy();
    },
  });
  const w = duck.displayWidth;
  const water = { x: at.x, y: at.y + duck.displayHeight * 0.32 };
  for (const delay of ripples) spread(scene, water, { x: w * 0.8, y: w * 0.26 }, { x: w * 1.6, y: w * 0.52 }, { color: 0xd9f0ee, depth: at.y + 1.1, delay, ms: 650 });
}
