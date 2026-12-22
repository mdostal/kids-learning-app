import type Phaser from 'phaser';
import { SLED_KEY } from '../../core/lantern/assets';
import { railTopY, SLED_ART, SLED_CONTACT_Y } from '../../core/lantern/sledRig';
import { createCanvasTexture } from '../canvasTexture';

/**
 * The painted sled as it is drawn (founder 12-21: the sled cut from the map was "a placeholder" that
 * "looks like trash over the others"): one clean picture, public/assets/lantern/props/sled.webp, for
 * the sled on Sled Hill and the cocoa delivery's tow sled.
 *
 * Three layers, bottom to top, all the picture's size with its centre in the middle so they turn
 * and size as one:
 * - the shadow: a soft cool shade on the snow under the sled's footprint;
 * - the body: the whole sled, under the riders;
 * - the near rail: only the sled's own near side (the near slat's edge, the side board, the near legs
 *   and runner), cut from the same picture along the rail line, over the riders' lower edge. So a
 *   rider reads as sitting in the sled, and nothing but wood is ever drawn over it.
 */
const RAIL_KEY = `${SLED_KEY}.rail`;
const SHADOW_KEY = `${SLED_KEY}.shadow`;
/** The shadow on the snow: the footprint softened by `blur` (picture px), in the map's cool snow-shade, nudged away from the upper-left light. */
const SHADOW = { blur: 12, colour: '#4f6390', alpha: 0.62, dx: 6, dy: 8 } as const;
/** Room round the picture for the shadow's soft edge (picture px each side). */
const SHADOW_PAD = 2 * SHADOW.blur + 12;

/** The three texture keys, or null while the sled picture is not loaded. */
export function sledTextures(scene: Phaser.Scene): { body: string; rail: string; shadow: string } | null {
  if (!scene.textures.exists(SLED_KEY)) return null;
  const { width: w, height: h } = SLED_ART;
  if (!scene.textures.exists(RAIL_KEY)) {
    const out = createCanvasTexture(scene, RAIL_KEY, w, h);
    if (!out) return null;
    const ctx = out.getContext();
    ctx.drawImage(scene.textures.get(SLED_KEY).getSourceImage() as CanvasImageSource, 0, 0);
    // Keep only what lies below the rail line (picture px: sled-local px plus the picture's centre).
    ctx.globalCompositeOperation = 'destination-in';
    ctx.beginPath();
    ctx.moveTo(0, railTopY(-w / 2) + h / 2);
    ctx.lineTo(w, railTopY(w / 2) + h / 2);
    ctx.lineTo(w, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fillStyle = '#000';
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    out.refresh();
  }
  if (!scene.textures.exists(SHADOW_KEY)) {
    const out = createCanvasTexture(scene, SHADOW_KEY, w + 2 * SHADOW_PAD, h + 2 * SHADOW_PAD);
    if (!out) return null;
    const ctx = out.getContext();
    const { ground, across } = SLED_ART;
    // The footprint: the near runner's foot, and the far runner's (the same line, across the sled).
    const quad = [ground.back, ground.front, { x: ground.front.x + across.x, y: ground.front.y + across.y }, { x: ground.back.x + across.x, y: ground.back.y + across.y }];
    // Softened by drawing it round a disc of offsets (a canvas blur filter is not there on every tablet).
    const offsets: [number, number][] = [];
    for (let dy = -SHADOW.blur; dy <= SHADOW.blur; dy += 4) for (let dx = -SHADOW.blur; dx <= SHADOW.blur; dx += 4) if (dx * dx + dy * dy <= SHADOW.blur * SHADOW.blur) offsets.push([dx, dy]);
    ctx.fillStyle = SHADOW.colour;
    ctx.globalAlpha = 2.2 / offsets.length;
    for (const [dx, dy] of offsets) {
      ctx.beginPath();
      quad.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](p.x + SHADOW_PAD + SHADOW.dx + dx, p.y + SHADOW_PAD + SHADOW.dy + dy));
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    out.refresh();
  }
  return { body: SLED_KEY, rail: RAIL_KEY, shadow: SHADOW_KEY };
}

/** The shadow layer's alpha at rest. */
export const SLED_SHADOW_ALPHA = SHADOW.alpha;

/**
 * A sled on the map: its shadow, body and near rail posed as one. `pose` takes the picture's centre
 * (world px), its turn and its scale (screen px per picture px); the layers sort at the near
 * runner's ground contact, the riders between the body and the rail (see `depth`).
 */
export class SledProp {
  readonly shadow: Phaser.GameObjects.Image;
  readonly body: Phaser.GameObjects.Image;
  readonly rail: Phaser.GameObjects.Image;
  private fade = 1;

  constructor(scene: Phaser.Scene, tex: { body: string; rail: string; shadow: string }, name: string) {
    this.shadow = scene.add.image(0, 0, tex.shadow).setAlpha(SHADOW.alpha).setName(`${name}-shadow`);
    this.body = scene.add.image(0, 0, tex.body).setName(name);
    this.rail = scene.add.image(0, 0, tex.rail).setName(`${name}-rail`);
  }

  /** Where the near runner meets the snow (world y): what the sled sorts at. */
  get depth(): number {
    return this.body.y + SLED_CONTACT_Y * Math.abs(this.body.scaleY);
  }

  /** Centre, turn (degrees) and scale; `facing` -1 flips it to head left. */
  pose(x: number, y: number, angleDeg: number, scale: number, facing: 1 | -1 = 1): this {
    const depth = y + SLED_CONTACT_Y * scale;
    // The shadow lies on the snow: under everything that stands in front of the far runner.
    this.shadow.setPosition(x, y).setAngle(angleDeg).setScale(scale * facing, scale).setDepth(depth + SLED_ART.across.y * scale - 1);
    this.body.setPosition(x, y).setAngle(angleDeg).setScale(scale * facing, scale).setDepth(depth);
    // Riders take depth + 0.01 and + 0.02; the rail goes over them.
    this.rail.setPosition(x, y).setAngle(angleDeg).setScale(scale * facing, scale).setDepth(depth + 0.03);
    return this;
  }

  /** Fade the whole sled (0 gone, 1 there); the shadow keeps its own softness. */
  set alpha(a: number) {
    this.fade = a;
    this.body.setAlpha(a);
    this.rail.setAlpha(a);
    this.shadow.setAlpha(a * SHADOW.alpha);
  }

  get alpha(): number {
    return this.fade;
  }

  setVisible(on: boolean): this {
    for (const o of [this.shadow, this.body, this.rail]) o.setVisible(on);
    return this;
  }

  destroy(): void {
    for (const o of [this.shadow, this.body, this.rail]) o.destroy();
  }
}
