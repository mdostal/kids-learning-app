/**
 * How the coast's things move when they are tapped (ow-19, src/core/lantern/coastThings.ts): a cloth flaps on its line,
 * a spool stretches, the post box lifts its lid, the lighthouse's beam goes round. At rest the painting itself shows.
 * `still` (Calm, or the device asks for reduced motion): each answers without moving, or by no more than a stir.
 */
import Phaser from 'phaser';
import { HOME_MAP, toScreen, type Pt } from '../../core/lantern/homeMap';
import type { ThingPart } from '../../core/lantern/worldThings';
import { createCanvasTexture } from '../canvasTexture';
import type { ThingMoved } from './southThings';

/** A part cut out of the tiles on show: its texture, and how many of its px lie on one of the painting's. */
export interface Piece {
  key: string;
  px: number;
}

const S = HOME_MAP.scale;
/** Above whatever else is painted there, and the guide behind it. */
const OVER = 200;

/** Runs `step` from 0 to 1 over `ms`, then `end`. */
function run(scene: Phaser.Scene, ms: number, step: (t: number) => void, end: () => void): void {
  const way = { t: 0 };
  step(0);
  scene.tweens.add({ targets: way, t: 1, duration: ms, onUpdate: () => step(way.t), onComplete: end });
}

/**
 * Where the cord holds the cloth at `x`. An outline begins with the points along the cord, from left to right; beyond
 * them, over a side that hangs askew, the cord's line goes on.
 */
function cordAt(outline: readonly Pt[], x: number): number {
  const corner = outline.findIndex((p, i) => i > 0 && p.x <= outline[i - 1]!.x);
  const cord = outline.slice(0, corner);
  const past = cord.findIndex((p) => p.x >= x);
  const next = past < 0 ? cord.length - 1 : Math.max(1, past);
  const [a, b] = [cord[next - 1]!, cord[next]!];
  return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x);
}

/** How much longer a cloth gets at the height of a gust. */
const GUST = { rich: 0.2, still: 0.02 } as const;

/** The canvas a cloth is drawn on while it moves: as wide as its cut, and longer by a gust. One for each cut. */
function flapCanvas(scene: Phaser.Scene, piece: Piece, width: number, height: number): Phaser.Textures.CanvasTexture | null {
  const key = `${piece.key}.flap`;
  if (scene.textures.exists(key)) return scene.textures.get(key) as Phaser.Textures.CanvasTexture;
  return createCanvasTexture(scene, key, width, height);
}

/**
 * A gust goes through a cloth: it ripples down from the cord, each column a little after the one beside it, and hangs
 * still again. A column only ever gets longer than it is painted, so the painted cloth never shows beside it. The
 * columns are drawn on one canvas, not as pictures of their own: the camera sets each picture on a whole pixel, and
 * neighbours would part in steps.
 */
export function flapCloth(scene: Phaser.Scene, part: ThingPart, piece: Piece, still: boolean, moved: (most: ThingMoved) => void): void {
  const box = part.cut!;
  const { px } = piece;
  const left = box.x - box.width / 2;
  const top = box.y - box.height / 2;
  const [w, h] = [Math.ceil(box.width * px), Math.ceil(box.height * px)];
  const tex = flapCanvas(scene, piece, w, Math.ceil(h * (1 + 2 * GUST.rich)));
  if (!tex) return;
  const ctx = tex.getContext();
  const source = scene.textures.get(piece.key).getSourceImage() as HTMLCanvasElement;
  /** Where the cord holds each column, in px of the cut. */
  const cords = Array.from({ length: Math.ceil(w / px) }, (_, i) => (cordAt(part.outline!, left + i + 0.5) - top) * px);
  const most: ThingMoved = { angle: 0, lift: 0, lines: 0 };
  const gust = still ? GUST.still : GUST.rich;
  const draw = (t: number): void => {
    const force = Math.min(1, t * 8) * (1 - t);
    ctx.clearRect(0, 0, tex.width, tex.height);
    cords.forEach((cord, i) => {
      const longer = gust * force * (0.5 + 0.5 * Math.sin(t * 24 - i / 24));
      const x = i * px;
      const wide = Math.min(px, w - x);
      // Longer from the cord down: what is over the cord is empty.
      ctx.drawImage(source, x, 0, wide, h, x, -cord * longer, wide, h * (1 + longer));
      most.lift = Math.max(most.lift, (longer * (h - cord) * S) / px);
    });
    tex.refresh();
  };
  draw(0);
  const at = toScreen({ x: left, y: top });
  const cloth = scene.add
    .image(at.x, at.y, tex.key)
    .setOrigin(0, 0)
    .setScale(S / px)
    .setDepth(toScreen({ x: 0, y: top + box.height }).y + 1);
  run(scene, 1700, draw, () => {
    moved(most);
    cloth.destroy();
  });
}

/** A spool stretches up from its foot and settles as its note plays. Tapped again on the way, it starts again. */
export function stretchSpool(scene: Phaser.Scene, name: string, part: ThingPart, piece: Piece, still: boolean, moved: (most: ThingMoved) => void): void {
  const box = part.cut!;
  const foot = toScreen({ x: box.x, y: box.y + box.height / 2 });
  const rest = S / piece.px;
  const id = `coast-${name}`;
  const before = scene.children.getByName(id);
  if (before) {
    scene.tweens.killTweensOf(before);
    before.destroy();
  }
  const spool = scene.add.image(foot.x, foot.y, piece.key).setOrigin(0.5, 1).setScale(rest).setDepth(foot.y + 1).setName(id);
  const up = still ? 0.015 : 0.11;
  const most: ThingMoved = { angle: 0, lift: 0, lines: 0 };
  const onUpdate = (): void => {
    most.lift = Math.max(most.lift, (spool.scaleY / rest - 1) * box.height * S);
  };
  // Never smaller than it is painted: the painted one is under it.
  scene.tweens.chain({
    targets: spool,
    tweens: [
      { scaleY: rest * (1 + up), scaleX: rest * (1 + up * 0.15), duration: 110, ease: 'Sine.easeOut', onUpdate },
      { scaleY: rest * (1 + up * 0.1), scaleX: rest * (1 + up * 0.5), duration: 120, ease: 'Sine.easeInOut', onUpdate },
      { scaleY: rest * (1 + up * 0.4), scaleX: rest, duration: 110, ease: 'Sine.easeInOut', onUpdate },
      { scaleY: rest, scaleX: rest, duration: 130, ease: 'Sine.easeInOut', onUpdate },
    ],
    onComplete: () => {
      moved(most);
      spool.destroy();
    },
  });
}

/** How far the lid of the post box comes up (painting px) and tips over (degrees). */
const LID = { up: 13, tip: -8 } as const;

/**
 * The lid of the post box stands up behind its opening, a little crab looks out with its eyes on stalks and blinks,
 * and the lid shuts. `still`: the lid is open and the crab is there, and then they are not; nothing travels.
 */
export function openPostBox(scene: Phaser.Scene, part: ThingPart, piece: Piece, still: boolean, moved: (most: ThingMoved) => void): void {
  const box = part.cut!;
  const at = toScreen(box);
  const depth = at.y + OVER;
  const w = (box.width - 4) * S;
  const h = (box.height - 4) * S;
  const inside = scene.add.graphics({ x: at.x, y: at.y }).setDepth(depth);
  inside.fillStyle(0x8f2420, 1).fillEllipse(0, 0, w, h).fillStyle(0x2c100f, 1).fillEllipse(0, h * 0.04, w * 0.86, h * 0.78);
  const crab = scene.add.graphics({ x: at.x }).setDepth(depth + 0.1);
  const eye = w * 0.115;
  /** The bottom of the dark inside, over which the crab's back shows. */
  const floor = at.y + h * 0.4;
  const look = (shut: boolean, out: number): void => {
    crab.clear();
    const back = h * 0.66 * out;
    const low = floor - crab.y;
    crab.fillStyle(0xf0894f, 1).fillEllipse(0, low - back / 2, w * 0.58, back);
    if (out > 0.9) crab.lineStyle(eye * 0.35, 0x7a2f1c, 1).beginPath().arc(0, low - back * 0.48, w * 0.09, Math.PI * 0.15, Math.PI * 0.85).strokePath();
    for (const dx of [-w * 0.17, w * 0.17]) {
      crab.lineStyle(eye * 0.7, 0xe2763c, 1).lineBetween(dx * 0.8, Math.max(0, low - back * 0.6), dx, 0);
      crab.fillStyle(0xf0894f, 1).fillCircle(dx, 0, eye * 1.25);
      if (shut) continue;
      crab.fillStyle(0xfbfdfe, 1).fillCircle(dx, 0, eye);
      crab.fillStyle(0x23232a, 1).fillCircle(dx + eye * 0.25, eye * 0.1, eye * 0.55);
      crab.fillStyle(0xffffff, 1).fillCircle(dx + eye * 0.05, -eye * 0.15, eye * 0.2);
    }
  };
  const lid = scene.add.image(at.x, at.y, piece.key).setScale(S / piece.px).setDepth(depth - 0.1);
  const most: ThingMoved = { angle: 0, lift: 0, lines: 0 };
  run(
    scene,
    2200,
    (t) => {
      const open = Phaser.Math.Easing.Sine.InOut(Phaser.Math.Clamp(Math.min(t * 8, (1 - t) * 8), 0, 1));
      const out = Phaser.Math.Easing.Sine.InOut(Phaser.Math.Clamp(Math.min((t - 0.12) * 7, (0.9 - t) * 7), 0, 1));
      const shut = t > 0.5 && t < 0.56;
      const lift = still ? 1 : open;
      lid.setPosition(at.x + LID.up * 0.1 * S * lift, at.y - LID.up * S * lift).setAngle(LID.tip * lift);
      crab.setY(at.y + h * 0.1 - (still ? 1 : out) * h * 0.5).setAlpha(still ? open : Math.min(1, out * 3));
      look(shut, still ? 1 : out);
      if (still) for (const o of [lid, inside]) o.setAlpha(open);
      else {
        // The opening grows from its front edge as the lid stands up.
        inside.setScale(1, open).setY(at.y + (h / 2) * (1 - open));
        most.lift = Math.max(most.lift, LID.up * S * lift);
        most.angle = Math.max(most.angle, Math.abs(LID.tip * lift));
      }
    },
    () => {
      moved(most);
      for (const o of [inside, crab, lid]) o.destroy();
    },
  );
}

const BEAM_KEY = 'lantern.fx.beam';
/** The beam's length over the ground to the side (painting px); towards us it is half as long, as the ground is. */
const BEAM = { long: 620, wide: 210 } as const;

/** A cone of light, bright at the lamp (its left end) and gone at the far one. */
function beamTexture(scene: Phaser.Scene): string | null {
  if (scene.textures.exists(BEAM_KEY)) return BEAM_KEY;
  const [w, h] = [256, 96];
  const tex = createCanvasTexture(scene, BEAM_KEY, w, h);
  if (!tex) return null;
  const ctx = tex.getContext();
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const half = 7 + ((h / 2 - 8) * x) / w;
      const across = Math.abs(y + 0.5 - h / 2) / half;
      const light = across >= 1 ? 0 : (1 - across ** 3) * (1 - x / w) ** 0.8;
      img.data.set([255, 250, 206, Math.round(255 * light)], (y * w + x) * 4);
    }
  }
  ctx.putImageData(img, 0, 0);
  tex.refresh();
  return BEAM_KEY;
}

/**
 * The lamp lights up and its beam goes once over the water and the sand, from the right round the front to the left. The
 * light comes up once and goes down once, slowly: it never flashes. `still`: the lamp lights up, and no beam moves.
 */
export function sweepBeam(scene: Phaser.Scene, part: ThingPart, glowKey: string, still: boolean, moved: (most: ThingMoved) => void): void {
  const at = toScreen(part.at);
  const depth = at.y + OVER;
  const size = part.r * S;
  const glow = scene.add.image(at.x, at.y, glowKey).setDisplaySize(size * 7, size * 7).setDepth(depth + 0.1).setAlpha(0);
  const key = still ? null : beamTexture(scene);
  const beam = key ? scene.add.image(at.x, at.y, key).setOrigin(0, 0.5).setDepth(depth).setAlpha(0) : null;
  const most: ThingMoved = { angle: 0, lift: 0, lines: beam ? 2 : 1 };
  run(
    scene,
    2600,
    (t) => {
      const light = Phaser.Math.Easing.Sine.InOut(Phaser.Math.Clamp(Math.min(t * 5, (1 - t) * 4), 0, 1));
      glow.setAlpha(light * 0.95);
      if (!beam) return;
      const turn = Math.PI * Phaser.Math.Easing.Sine.InOut(t);
      const way = { x: Math.cos(turn), y: 0.5 * Math.sin(turn) };
      const long = Math.hypot(way.x, way.y);
      beam.setRotation(Math.atan2(way.y, way.x)).setDisplaySize(BEAM.long * S * long, BEAM.wide * S * (1.5 - long * 0.5)).setAlpha(light * 0.9);
      most.angle = Math.max(most.angle, Phaser.Math.RadToDeg(turn));
    },
    () => {
      moved(most);
      glow.destroy();
      beam?.destroy();
    },
  );
}
