import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, touchTargetSize } from '../core/layout';
import { clampToArea, distance, stepToward, type Point, type Rect } from '../core/walk';
import { markScene, services, type Services } from '../services';
import { Tex } from './textures';

const WALK_SPEED = 360; // design px per second
const WALK_AREA: Rect = { x: 80, y: 430, width: GAME_WIDTH - 160, height: 330 };

/**
 * Shared base for walkable places (hub and worlds): background, the guide,
 * tap-to-walk and drag-to-walk, and tappable spots the guide walks to.
 */
export abstract class WalkScene extends Phaser.Scene {
  protected svc!: Services;
  protected guide!: Phaser.GameObjects.Image;
  private target: Point | null = null;
  private onArrive: (() => void) | null = null;
  private dragging = false;
  private leaving = false;

  protected abstract sceneName(): string;
  protected abstract colors(): { sky: number; ground: number };
  protected abstract buildPlace(): void;

  create(): void {
    this.svc = services(this);
    this.target = null;
    this.onArrive = null;
    this.dragging = false;
    this.leaving = false;

    const { sky, ground } = this.colors();
    this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, sky).setOrigin(0).setDepth(-10);
    this.add.image(220, 120, Tex.Cloud).setDepth(-9);
    this.add.image(760, 90, Tex.Cloud).setScale(0.8).setDepth(-9);
    this.add.ellipse(GAME_WIDTH / 2, GAME_HEIGHT + 120, GAME_WIDTH * 1.6, 820, ground).setDepth(-8);

    this.buildPlace();

    this.guide = this.add.image(GAME_WIDTH / 2 - 200, 620, Tex.Guide).setOrigin(0.5, 0.9).setDepth(10);
    this.tweens.add({ targets: this.guide, scaleY: 0.96, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });

    // Tap or drag on open ground moves the guide.
    this.input.on(Phaser.Input.Events.POINTER_DOWN, (p: Phaser.Input.Pointer, over: Phaser.GameObjects.GameObject[]) => {
      if (over.length > 0) return; // a spot or button handled it
      this.dragging = true;
      this.walkTo({ x: p.worldX, y: p.worldY });
    });
    this.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      if (this.dragging && p.isDown) this.walkTo({ x: p.worldX, y: p.worldY });
    });
    this.input.on(Phaser.Input.Events.POINTER_UP, () => {
      this.dragging = false;
    });

    this.cameras.main.fadeIn(250, 255, 255, 255);
    markScene(this.sceneName());
    this.svc.nav.arrived();
  }

  update(_time: number, delta: number): void {
    if (!this.target) return;
    const from = { x: this.guide.x, y: this.guide.y };
    const { pos, arrived } = stepToward(from, this.target, WALK_SPEED, delta);
    if (pos.x !== from.x) this.guide.setFlipX(pos.x < from.x);
    this.guide.setPosition(pos.x, pos.y);
    if (arrived) {
      this.target = null;
      const cb = this.onArrive;
      this.onArrive = null;
      cb?.();
    }
  }

  protected walkTo(p: Point, onArrive?: () => void): void {
    if (this.leaving) return;
    this.target = clampToArea(p, WALK_AREA);
    this.onArrive = onArrive ?? null;
  }

  /**
   * Make an image a tappable spot: hit area at least 64 px, a squish on tap,
   * then the guide walks to `standAt` and `action` runs.
   */
  protected addSpot(img: Phaser.GameObjects.Image, standAt: Point, action: () => void): void {
    const size = touchTargetSize({ width: img.width, height: img.height });
    img.setInteractive({
      hitArea: new Phaser.Geom.Rectangle((img.width - size.width) / 2, (img.height - size.height) / 2, size.width, size.height),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true,
    });
    img.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      if (this.leaving) return;
      this.svc.sound.play([{ freq: 660, ms: 70 }]);
      this.tweens.add({ targets: img, scale: img.scale * 1.08, duration: 90, yoyo: true });
      const here = { x: this.guide.x, y: this.guide.y };
      const stand = clampToArea(standAt, WALK_AREA);
      if (distance(here, stand) < 4) action();
      else this.walkTo(stand, action);
    });
  }

  /** Fade out, then let the navigator switch scenes. */
  protected leave(go: () => boolean): void {
    if (this.leaving) return;
    this.leaving = true;
    this.cameras.main.fadeOut(250, 255, 255, 255);
    this.cameras.main.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
      if (!go()) this.leaving = false;
    });
  }
}
