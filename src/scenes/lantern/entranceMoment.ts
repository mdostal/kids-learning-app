import Phaser from 'phaser';
import {
  DOOR_THRESHOLD_ATLAS,
  ENTRANCE_PARTICLE_POOL,
  entranceFrame,
  newEntranceFrame,
  planEntranceMoment,
  type EntranceVariant,
} from '../../core/lantern/entranceMoments';
import { GAME_HEIGHT, GAME_WIDTH } from '../../core/layout';
import { markState } from '../../services';

/** Above all world sprites, signs, and cards so the threshold transition reads cleanly. */
const DEPTH_BASE = 55_000;
const DOOR_BASE_SIZE = 390;

export interface EntranceMomentOptions {
  placeId: string;
  variant: EntranceVariant;
  /** Hold the doorway threshold still at this time (ms) instead of auto-advancing: for E2E/screenshots (?enterHold=). */
  holdAt?: number;
  /** Called once the entrance beat finishes (or immediately on tap-to-skip). */
  onEnter: () => void;
}

export interface EntranceMomentHandle {
  cancel(): void;
}

/**
 * Plays a short (< 0.85 s), tap-skippable bespoke 3D doorway entrance beat
 * using the Nano Banana 3 doorway threshold atlas (`props/door-thresholds.webp`),
 * then invokes `onEnter` to open the destination painted room.
 */
export function playEntranceMoment(scene: Phaser.Scene, opts: EntranceMomentOptions): EntranceMomentHandle {
  const plan = planEntranceMoment(opts.placeId, opts.variant);
  const cx = GAME_WIDTH / 2;
  const cy = GAME_HEIGHT / 2 + 12;

  const scrim = scene.add
    .rectangle(cx, cy - 12, GAME_WIDTH, GAME_HEIGHT, 0x1c1824, 0)
    .setScrollFactor(0)
    .setDepth(DEPTH_BASE);

  // Warm interior doorway light pool nestled inside the open arch
  const glow = scene.add
    .ellipse(cx, cy + 4, 175, 215, plan.spec.glowColor, 0)
    .setScrollFactor(0)
    .setDepth(DEPTH_BASE + 1);

  const hasAtlas = scene.textures.exists(DOOR_THRESHOLD_ATLAS);
  const door = hasAtlas
    ? scene.add
        .image(cx, cy, DOOR_THRESHOLD_ATLAS, plan.spec.frame)
        .setScrollFactor(0)
        .setDepth(DEPTH_BASE + 2)
        .setDisplaySize(DOOR_BASE_SIZE, DOOR_BASE_SIZE)
        .setAlpha(0)
    : null;

  const particles: Phaser.GameObjects.Arc[] = [];
  for (let i = 0; i < ENTRANCE_PARTICLE_POOL; i++) {
    const col = plan.spec.particleColors[i % 3]!;
    const p = scene.add.circle(cx, cy, 8, col, 0).setScrollFactor(0).setDepth(DEPTH_BASE + 3).setVisible(false);
    particles.push(p);
  }

  const veil = scene.add
    .rectangle(cx, cy - 12, GAME_WIDTH, GAME_HEIGHT, plan.spec.veilColor, 0)
    .setScrollFactor(0)
    .setDepth(DEPTH_BASE + 4);

  const frame = newEntranceFrame();
  const held = opts.holdAt !== undefined && Number.isFinite(opts.holdAt);
  let elapsed = held ? Math.max(0, opts.holdAt!) : 0;
  let realElapsed = 0;
  let done = false;

  const cleanup = (): void => {
    scene.events.off(Phaser.Scenes.Events.UPDATE, tick);
    scene.input.off(Phaser.Input.Events.POINTER_DOWN, skip);
    scrim.destroy();
    glow.destroy();
    door?.destroy();
    for (const p of particles) p.destroy();
    veil.destroy();
  };

  const finish = (skipped: boolean): void => {
    if (done) return;
    done = true;
    cleanup();
    markState('enterMoment', skipped ? 'skipped' : 'done');
    if (scene.sys.isActive()) opts.onEnter();
  };

  const skip = (): void => {
    // Ignore accidental double-tap on the same frame the Go button was pressed (first 60 ms).
    if (realElapsed < 60) return;
    finish(true);
  };

  const draw = (): void => {
    entranceFrame(plan, elapsed, frame);
    scrim.setFillStyle(0x1c1824, frame.scrim);
    glow.setScale(frame.glowScale).setFillStyle(plan.spec.glowColor, frame.glowAlpha);
    if (door) {
      const sz = DOOR_BASE_SIZE * frame.doorScale;
      door.setDisplaySize(sz, sz).setAlpha(frame.doorAlpha);
    }
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i]!;
      const pf = frame.particles[i]!;
      if (!pf.visible) {
        p.setVisible(false);
        continue;
      }
      p.setVisible(true)
        .setPosition(cx + pf.x, cy + pf.y)
        .setRadius(pf.size * 0.5)
        .setFillStyle(plan.spec.particleColors[pf.colorIndex]!, pf.alpha);
    }
    veil.setFillStyle(plan.spec.veilColor, frame.veilAlpha);
  };

  const tick = (_time: number, delta: number): void => {
    const dt = Math.min(delta, 50);
    realElapsed += dt;
    if (held) return;
    elapsed += dt;
    if (elapsed >= plan.durationMs) {
      finish(false);
      return;
    }
    draw();
  };

  markState('enterMoment', `${plan.id}:${plan.variant}`);
  draw();
  scene.events.on(Phaser.Scenes.Events.UPDATE, tick);
  scene.input.on(Phaser.Input.Events.POINTER_DOWN, skip);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
    if (!done) {
      done = true;
      cleanup();
    }
  });

  return {
    cancel(): void {
      if (done) return;
      done = true;
      cleanup();
    },
  };
}
