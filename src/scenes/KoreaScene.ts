import Phaser from 'phaser';
import { line } from '../content';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { Palette } from '../core/palette';
import { Tones } from '../core/sound';
import { createKoreaDiscovery, KOREA_SPOTS, KOREA_VILLAGE, type KoreaSpot } from '../core/villages/korea';
import { SceneKey } from '../core/worlds';
import { markState, services } from '../services';
import { Tex } from './textures';

const FLAG_RED = 0xcd2e3a;
const FLAG_BLUE = 0x0047a0;
const TILE = 0x4b5563;
const STONE = 0x9ca3af;
const WATER = 0x3a8fb7;
const PINE = 0x2f6b3a;

/**
 * Korean village (PANT-1822): opened from Korea on the real-world map.
 * Shows the flag, a bowl of kimchi, five staggered landmarks, three customs,
 * and our own little red-crowned crane.
 */
export class KoreaScene extends Phaser.Scene {
  private pressed?: Phaser.GameObjects.GameObject;
  private lit?: Phaser.GameObjects.Arc;
  private bird?: Phaser.GameObjects.Container;

  constructor() {
    super(SceneKey.Korea);
  }

  create(): void {
    const { lines, sound } = services(this);
    if (this.scene.isActive(SceneKey.Geo)) this.scene.pause(SceneKey.Geo);

    this.pressed = undefined;
    const letGo = (): void => {
      this.pressed = undefined;
    };
    this.input.on(Phaser.Input.Events.POINTER_UP, letGo);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, letGo);

    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, Palette.ink, 0.45).setOrigin(0).setInteractive();
    this.onTap(shade, () => this.close());

    const { x, y, width, height } = KOREA_VILLAGE.page;
    const left = x - width / 2;
    const top = y - height / 2;

    const g = this.add.graphics();
    g.fillStyle(Palette.wood, 1).fillRoundedRect(left - 14, top - 14, width + 28, height + 28, 40);
    g.fillStyle(Palette.sky, 1).fillRoundedRect(left, top, width, height, 30);
    g.fillStyle(Palette.grassLight, 1).fillEllipse(left + width * 0.56, top + height * 0.58, width * 0.92, 340);
    g.fillStyle(WATER, 1).fillRoundedRect(left, top + height - 210, width, 210, { tl: 0, tr: 0, bl: 30, br: 30 });
    g.fillStyle(Palette.cream, 0.92).fillRoundedRect(left + 350, top + height - 155, 620, 130, 28);
    this.drawFlag(g);
    this.add.zone(x, y, width, height).setInteractive();

    const discovery = createKoreaDiscovery();

    for (const spot of KOREA_SPOTS) {
      this.addSpot(spot, () => {
        sound.play(Tones.tap);
        this.lit?.destroy();
        this.lit = this.add.circle(spot.x, spot.y, spot.r + 8, Palette.gold, 0.55).setName('village-lit');
        this.moveBird(spot.x, spot.y - spot.r - 12);
        const res = discovery.visit(spot.id);
        markState('villageSpot', spot.id);
        if (res.newlyCompleted) {
          sound.play(Tones.sparkle);
          lines.say(line('korea.all-done'));
        } else {
          lines.say(line(spot.line));
        }
      });
    }

    this.bird = this.createBird(KOREA_VILLAGE.birdStart.x, KOREA_VILLAGE.birdStart.y);

    const close = this.add.image(KOREA_VILLAGE.close.x, KOREA_VILLAGE.close.y, Tex.Close).setName('village-close').setInteractive({ useHandCursor: true });
    this.onTap(close, () => this.close());

    lines.say(line('korea.arrive'));
    markState('village', 'korea');
    markState('villageSpot', 'none');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => markState('village', 'none'));
  }

  private drawFlag(g: Phaser.GameObjects.Graphics): void {
    const { x, y, width, height } = KOREA_VILLAGE.flag;
    g.fillStyle(Palette.ink, 0.25).fillRoundedRect(x - 4, y - 4, width + 8, height + 8, 8);
    g.fillStyle(Palette.white, 1).fillRect(x, y, width, height);
    const cx = x + width / 2;
    const cy = y + height / 2;
    g.fillStyle(FLAG_BLUE, 1).fillCircle(cx, cy, 16);
    g.fillStyle(FLAG_RED, 1).slice(cx, cy, 16, Math.PI, 0, false).fillPath();
    g.fillStyle(Palette.ink, 1);
    for (const [dx, dy] of [[-32, -18], [22, -18], [-32, 12], [22, 12]] as const) {
      g.fillRect(cx + dx, cy + dy, 12, 3);
      g.fillRect(cx + dx, cy + dy + 5, 12, 3);
    }
  }

  private addSpot(spot: KoreaSpot, onSelect: () => void): void {
    const bg = spot.kind === 'tradition' ? Palette.cream : Palette.white;
    const disc = this.add.circle(spot.x, spot.y, spot.r, bg, 0.95).setStrokeStyle(4, FLAG_BLUE).setName(`korea-${spot.id}`).setInteractive({ useHandCursor: true });
    const icon = this.add.graphics();
    this.drawSpotArt(icon, spot);
    this.onTap(disc, onSelect);
  }

  private drawSpotArt(g: Phaser.GameObjects.Graphics, spot: KoreaSpot): void {
    const { x, y } = spot;
    switch (spot.id) {
      case 'food': {
        g.fillStyle(Palette.white, 1).fillEllipse(x, y + 6, 36, 16);
        g.fillStyle(FLAG_RED, 1).fillEllipse(x, y, 26, 16);
        g.fillStyle(PINE, 1).fillCircle(x - 5, y - 2, 4).fillCircle(x + 6, y + 1, 4);
        break;
      }
      case 'gyeongbokgung': {
        g.fillStyle(FLAG_RED, 1).fillRect(x - 22, y - 2, 44, 22);
        g.fillStyle(TILE, 1).fillTriangle(x - 28, y - 2, x + 28, y - 2, x, y - 22);
        g.fillStyle(PINE, 1).fillRect(x - 20, y - 4, 40, 4);
        g.fillStyle(Palette.wood, 1).fillRect(x - 6, y + 6, 12, 14);
        break;
      }
      case 'hanok-village': {
        g.fillStyle(Palette.cream, 1).fillRect(x - 20, y, 40, 18);
        g.fillStyle(TILE, 1).fillRoundedRect(x - 26, y - 12, 52, 14, 6);
        g.fillStyle(Palette.wood, 1).fillRect(x - 6, y + 6, 12, 12);
        break;
      }
      case 'bulguksa': {
        g.fillStyle(STONE, 1).fillRect(x - 24, y + 6, 48, 12);
        g.fillStyle(Palette.wood, 1).fillRect(x - 16, y - 6, 32, 12);
        g.fillStyle(TILE, 1).fillTriangle(x - 24, y - 6, x + 24, y - 6, x, y - 22);
        break;
      }
      case 'hwaseong': {
        g.fillStyle(STONE, 1).fillRect(x - 28, y - 6, 56, 22);
        g.fillStyle(Palette.ink, 1).fillRoundedRect(x - 8, y + 2, 16, 14, { tl: 8, tr: 8, bl: 0, br: 0 });
        g.fillStyle(TILE, 1).fillRect(x - 18, y - 14, 36, 8);
        break;
      }
      case 'jeju': {
        g.fillStyle(WATER, 1).fillEllipse(x, y + 12, 52, 18);
        g.fillStyle(PINE, 1).fillTriangle(x - 20, y + 10, x + 20, y + 10, x, y - 18);
        g.fillStyle(Palette.white, 1).fillTriangle(x - 6, y - 10, x + 6, y - 10, x, y - 18);
        break;
      }
      case 'ondol': {
        g.fillStyle(Palette.wood, 1).fillRoundedRect(x - 22, y - 4, 44, 18, 4);
        g.fillStyle(FLAG_RED, 1).fillCircle(x - 10, y + 5, 4).fillCircle(x, y + 5, 4).fillCircle(x + 10, y + 5, 4);
        break;
      }
      case 'hangul': {
        g.fillStyle(Palette.white, 1).fillRoundedRect(x - 18, y - 16, 36, 32, 6);
        g.fillStyle(FLAG_BLUE, 1).fillCircle(x, y - 4, 8);
        g.fillStyle(Palette.white, 1).fillCircle(x, y - 4, 4);
        g.fillStyle(FLAG_BLUE, 1).fillRect(x - 10, y + 8, 20, 4);
        break;
      }
      case 'chuseok': {
        g.fillStyle(Palette.gold, 1).fillCircle(x, y - 4, 14);
        g.fillStyle(Palette.cream, 1).fillEllipse(x - 6, y + 12, 14, 8).fillEllipse(x + 8, y + 12, 14, 8);
        break;
      }
    }
  }

  private createBird(x: number, y: number): Phaser.GameObjects.Container {
    const c = this.add.container(x, y).setDepth(5).setName('korea-crane');
    const g = this.add.graphics();
    g.fillStyle(Palette.white, 1).fillEllipse(0, 2, 28, 16);
    g.fillStyle(Palette.ink, 1).fillEllipse(-10, 4, 10, 8);
    g.fillStyle(Palette.white, 1).fillCircle(12, -6, 6);
    g.fillStyle(FLAG_RED, 1).fillCircle(12, -10, 3);
    g.fillStyle(Palette.ink, 1).fillCircle(14, -6, 1.5);
    g.fillStyle(Palette.gold, 1).fillTriangle(17, -6, 25, -4, 17, -2);
    c.add(g);
    return c;
  }

  private moveBird(tx: number, ty: number): void {
    if (!this.bird) return;
    this.tweens.killTweensOf(this.bird);
    this.tweens.add({ targets: this.bird, x: tx, y: ty, duration: 260, ease: 'Sine.easeOut' });
  }

  private onTap(target: Phaser.GameObjects.GameObject, act: () => void): void {
    target.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      this.pressed = target;
    });
    target.on(Phaser.Input.Events.POINTER_UP, () => {
      const tapped = this.pressed === target;
      this.pressed = undefined;
      if (tapped) act();
    });
  }

  private close(): void {
    if (this.scene.isPaused(SceneKey.Geo)) this.scene.resume(SceneKey.Geo);
    markState('village', 'none');
    this.scene.stop();
  }
}
