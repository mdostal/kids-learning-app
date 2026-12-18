import Phaser from 'phaser';
import {
  CLOUD_LANDING_SCALE,
  CLOUD_PRINT_ALPHA,
  CLOUD_PRINT_COLOR,
  CLOUD_PRINT_SWELL,
  CLOUD_PRINT_TEX,
  CLOUD_PRINT_TIERS,
} from '../../core/lantern/cloudPrints';
import type { QualityTier } from '../../core/lantern/quality';
import { markState } from '../../services';
import { createCanvasTexture } from '../canvasTexture';

const rgb = (c: number): string => `${(c >> 16) & 255}, ${(c >> 8) & 255}, ${c & 255}`;

/** The cream puff, baked once: a soft oval that fades to nothing at its rim. */
function cloudPrintTexture(scene: Phaser.Scene): string {
  const { key, width, height } = CLOUD_PRINT_TEX;
  if (scene.textures.exists(key)) return key;
  const tex = createCanvasTexture(scene, key, width, height);
  if (!tex) return key;
  const ctx = tex.getContext();
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.scale(width / height, 1);
  const r = height / 2;
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  grad.addColorStop(0, `rgba(${rgb(CLOUD_PRINT_COLOR)}, 1)`);
  grad.addColorStop(0.6, `rgba(${rgb(CLOUD_PRINT_COLOR)}, 0.75)`);
  grad.addColorStop(1, `rgba(${rgb(CLOUD_PRINT_COLOR)}, 0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  tex.refresh();
  return key;
}

/**
 * Cotton-puff prints on a cloud deck (PANT-2656, plan §3.4): the place's own effects, owned by
 * LanternWorldScene and used only by places with `fx: { prints: 'cloud' }`. A fixed pool per
 * quality tier; the oldest print is reused, so a long walk never makes new objects.
 */
export class PlaceFx {
  private readonly pool: { img: Phaser.GameObjects.Image; age: number; scale: number }[] = [];
  private next = 0;
  private stamped = 0;
  private readonly fadeMs: number;

  constructor(
    scene: Phaser.Scene,
    tier: QualityTier,
  ) {
    const { pool, fadeMs } = CLOUD_PRINT_TIERS[tier];
    this.fadeMs = fadeMs;
    const key = cloudPrintTexture(scene);
    for (let i = 0; i < pool; i++) {
      const img = scene.add.image(0, 0, key).setVisible(false).setDepth(0.6).setName('cloud-print');
      this.pool.push({ img, age: fadeMs, scale: 1 });
    }
  }

  /** A step's print where a foot planted, turned along the walk (`scale`: the guide's size here). */
  print(x: number, y: number, dirX: number, dirY: number, scale: number): void {
    this.stamp(x, y, Math.atan2(dirY * 0.6, dirX), scale);
  }

  /** The bigger puff a touchdown leaves on the cloud. */
  landing(x: number, y: number, scale: number): void {
    this.stamp(x, y, 0, scale * CLOUD_LANDING_SCALE);
  }

  private stamp(x: number, y: number, rotation: number, scale: number): void {
    const slot = this.pool[this.next];
    this.next = (this.next + 1) % this.pool.length;
    slot.age = 0;
    slot.scale = scale;
    slot.img.setPosition(x, y).setRotation(rotation).setScale(scale).setAlpha(CLOUD_PRINT_ALPHA).setVisible(true);
    markState('cloudPrints', ++this.stamped);
  }

  /** Sine ease-out, with the clock stored in the slot to avoid a new tween per step. */
  tick(deltaMs: number): void {
    for (let i = 0; i < this.pool.length; i++) {
      const slot = this.pool[i];
      if (slot.age >= this.fadeMs) continue;
      slot.age += deltaMs;
      if (slot.age >= this.fadeMs) {
        slot.img.setVisible(false);
        continue;
      }
      const eased = Math.sin((slot.age / this.fadeMs) * Math.PI / 2);
      slot.img.setScale(slot.scale * (1 + (CLOUD_PRINT_SWELL - 1) * eased)).setAlpha(CLOUD_PRINT_ALPHA * (1 - eased));
    }
  }
}
