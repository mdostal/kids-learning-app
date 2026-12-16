import Phaser from 'phaser';
import { EXIT_PARTICLE_POOL, ExitMomentRun, exitFrame, newExitFrame, SCRAP_COLORS, SPILL_CANVAS_FACTOR, SPILL_COLOR, type ExitFrame, type ExitPlan } from '../../core/lantern/exitMoments';
import type { Pt } from '../../core/lantern/homeMap';
import type { PuppetView } from '../../puppet/phaser/PuppetView';
import { markState } from '../../services';
import { createCanvasTexture } from '../canvasTexture';

/**
 * Draws a building exit moment (`src/core/lantern/exitMoments.ts`) at the door
 * in world space: the camera is never touched. Every picture is baked once and
 * every object made once per scene and reused, so a frame allocates nothing.
 */

const TEX_SPILL = 'lantern.fx.exit.spill';
const TEX_SOFT = 'lantern.fx.exit.soft';
const TEX_RIM = 'lantern.fx.exit.rim';
const scrapTexture = (i: number): string => `lantern.fx.exit.scrap${i}`;
/** The light spill picture: narrow at the door, wide on the snow. */
const SPILL = { top: 70, bottom: 210, height: 150 } as const;

function bakeTextures(scene: Phaser.Scene): void {
  const spillHex = `#${SPILL_COLOR.toString(16).padStart(6, '0')}`;
  if (!scene.textures.exists(TEX_SPILL)) {
    const tex = createCanvasTexture(scene, TEX_SPILL, SPILL.bottom, SPILL.height);
    if (tex) {
      const ctx = tex.getContext();
      const grad = ctx.createLinearGradient(0, 0, 0, SPILL.height);
      grad.addColorStop(0, spillHex);
      grad.addColorStop(1, 'rgba(255, 214, 138, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo((SPILL.bottom - SPILL.top) / 2, 0);
      ctx.lineTo((SPILL.bottom + SPILL.top) / 2, 0);
      ctx.lineTo(SPILL.bottom, SPILL.height);
      ctx.lineTo(0, SPILL.height);
      ctx.closePath();
      ctx.fill();
      tex.refresh();
    }
  }
  // `edge` gives a puff a cool rim so white snow still reads on white snow.
  const soft = (key: string, rgb: string, edge = rgb): void => {
    if (scene.textures.exists(key)) return;
    const size = 64;
    const tex = createCanvasTexture(scene, key, size, size);
    if (!tex) return;
    const ctx = tex.getContext();
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, `rgba(${rgb}, 1)`);
    grad.addColorStop(0.55, `rgba(${edge}, 0.85)`);
    grad.addColorStop(1, `rgba(${edge}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    tex.refresh();
  };
  soft(TEX_SOFT, '255, 255, 255', '196, 212, 232');
  soft(TEX_RIM, '255, 214, 138');
  // Felt scraps: drawn in their own colours (no tint, so Canvas and WebGL look the same).
  SCRAP_COLORS.forEach((color, i) => {
    if (scene.textures.exists(scrapTexture(i))) return;
    const g = scene.make.graphics({}, false);
    g.fillStyle(color, 1);
    g.fillRoundedRect(0, 0, 16, 10, 3);
    g.generateTexture(scrapTexture(i), 16, 10);
    g.destroy();
  });
}

export interface ExitMomentOptions {
  /** The door, in screen px (world space of the main camera). */
  door: Pt;
  guide: PuppetView;
  /** Hold the moment still at this time (ms) instead of playing it out: for screenshots (`?exitHold=`). */
  holdAt?: number;
}

export class ExitMomentView {
  private run: ExitMomentRun | null = null;
  private readonly spill: Phaser.GameObjects.Image;
  private readonly rim: Phaser.GameObjects.Image;
  private readonly clump: Phaser.GameObjects.Image;
  private readonly disc: Phaser.GameObjects.Image;
  private readonly bits: Phaser.GameObjects.Image[] = [];
  private readonly frame: ExitFrame;
  private readonly webgl: boolean;
  private readonly onUpdate = (_time: number, delta: number): void => this.tick(delta);

  constructor(
    private readonly scene: Phaser.Scene,
    private readonly opts: ExitMomentOptions,
  ) {
    bakeTextures(scene);
    this.webgl = scene.game.renderer.type === Phaser.WEBGL;
    const { door } = opts;
    const blend = this.webgl ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL;
    this.spill = scene.add.image(door.x, door.y - 6, TEX_SPILL).setOrigin(0.5, 0).setBlendMode(blend).setDepth(door.y).setVisible(false);
    this.rim = scene.add.image(0, 0, TEX_RIM).setDisplaySize(170, 210).setBlendMode(blend).setVisible(false);
    this.clump = scene.add.image(0, 0, TEX_SOFT).setDisplaySize(46, 30).setDepth(door.y + 2).setVisible(false);
    this.disc = scene.add.image(0, 0, TEX_SOFT).setDisplaySize(110, 34).setVisible(false);
    for (let i = 0; i < EXIT_PARTICLE_POOL; i++) this.bits.push(scene.add.image(0, 0, TEX_SOFT).setVisible(false));
    this.frame = newExitFrame();
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.stop());
  }

  get playing(): boolean {
    return this.run?.state === 'playing';
  }

  play(plan: ExitPlan): void {
    this.stop();
    this.run = new ExitMomentRun(plan);
    markState('exitMoment', `${plan.id}:${plan.variant}`);
    for (const bit of this.bits) {
      if (plan.id === 'outfit-shake') continue;
      bit.setTexture(TEX_SOFT);
    }
    this.scene.events.on(Phaser.Scenes.Events.UPDATE, this.onUpdate);
    this.tick(0);
  }

  /** A tap on the map: everything is hidden and the guide is itself again at once. */
  cancel(): void {
    if (!this.run?.cancel()) return;
    this.stop();
    markState('exitMoment', 'cancelled');
  }

  private tick(delta: number): void {
    const run = this.run;
    if (!run) return;
    const hold = this.opts.holdAt;
    const frame = hold === undefined ? run.advance(delta) : run.state === 'playing' ? exitFrame(run.plan, hold, this.frame) : null;
    if (!frame) {
      this.stop();
      if (run.state === 'done') markState('exitMoment', 'done');
      return;
    }
    this.draw(run.plan, frame);
  }

  private draw(plan: ExitPlan, f: ExitFrame): void {
    const { door, guide } = this.opts;
    this.spill.setVisible(f.spill > 0).setAlpha(this.webgl ? f.spill : f.spill * SPILL_CANVAS_FACTOR);
    this.rim
      .setVisible(f.rim > 0)
      .setAlpha(f.rim)
      .setPosition(guide.x, guide.y - 70 * (guide.scaleY || 1))
      .setDepth(guide.depth + 1);
    this.clump.setVisible(f.clump.visible).setPosition(door.x + f.clump.x, door.y + f.clump.y);
    this.disc
      .setVisible(f.disc > 0)
      .setAlpha(f.disc)
      .setPosition(guide.x, guide.y + 4)
      .setDepth(guide.depth - 1);
    guide.setAngle(f.guide.angle);
    guide.beat.sx = f.guide.sx;
    guide.beat.sy = f.guide.sy;
    const anchor = f.particleAnchor === 'door' ? door : guide;
    const depth = f.particleAnchor === 'door' ? door.y + 3 : guide.depth + 2;
    for (let i = 0; i < this.bits.length; i++) {
      const bit = this.bits[i]!;
      const p = f.particles[i]!;
      if (!p.visible) {
        bit.setVisible(false);
        continue;
      }
      if (plan.id === 'outfit-shake') bit.setTexture(scrapTexture(p.color));
      bit
        .setVisible(true)
        .setPosition(anchor.x + p.x, anchor.y + p.y)
        .setDisplaySize(p.size * (plan.id === 'outfit-shake' ? 1.6 : 1), p.size)
        .setAngle(p.angle)
        .setAlpha(p.alpha)
        .setDepth(depth);
    }
  }

  private stop(): void {
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.onUpdate);
    this.spill.setVisible(false);
    this.rim.setVisible(false);
    this.clump.setVisible(false);
    this.disc.setVisible(false);
    for (const bit of this.bits) bit.setVisible(false);
    const { guide } = this.opts;
    if (guide.active) guide.setAngle(0);
    guide.beat.sx = 1;
    guide.beat.sy = 1;
  }
}
