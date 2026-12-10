import Phaser from 'phaser';
import { line } from '../content';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { Palette } from '../core/palette';
import { Tones } from '../core/sound';
import { createChinaDiscovery, CHINA_SPOTS, CHINA_VILLAGE, type ChinaSpot } from '../core/villages/china';
import { SceneKey } from '../core/worlds';
import { markState, services } from '../services';
import { Tex } from './textures';

const FLAG_RED = 0xde2910;
const FLAG_GOLD = 0xffde00;
const TILE = 0xc45c3e;
const WATER = 0x3a8fb7;
const PINE = 0x2f6b3a;

/**
 * Chinese village (PANT-1821): opened from China on the real-world map.
 * Shows the flag, a rice bowl, five staggered landmarks, three customs,
 * and our own little magpie.
 */
export class ChinaScene extends Phaser.Scene {
  private pressed?: Phaser.GameObjects.GameObject;
  private lit?: Phaser.GameObjects.Arc;
  private bird?: Phaser.GameObjects.Container;

  constructor() {
    super(SceneKey.China);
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

    const { x, y, width, height } = CHINA_VILLAGE.page;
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

    const discovery = createChinaDiscovery();

    for (const spot of CHINA_SPOTS) {
      this.addSpot(spot, () => {
        sound.play(Tones.tap);
        this.lit?.destroy();
        this.lit = this.add.circle(spot.x, spot.y, spot.r + 8, Palette.gold, 0.55).setName('village-lit');
        this.moveBird(spot.x, spot.y - spot.r - 12);
        const res = discovery.visit(spot.id);
        markState('villageSpot', spot.id);
        if (res.newlyCompleted) {
          sound.play(Tones.sparkle);
          lines.say(line('china.all-done'));
        } else {
          lines.say(line(spot.line));
        }
      });
    }

    this.bird = this.createBird(CHINA_VILLAGE.birdStart.x, CHINA_VILLAGE.birdStart.y);

    const close = this.add.image(CHINA_VILLAGE.close.x, CHINA_VILLAGE.close.y, Tex.Close).setName('village-close').setInteractive({ useHandCursor: true });
    this.onTap(close, () => this.close());

    lines.say(line('china.arrive'));
    markState('village', 'china');
    markState('villageSpot', 'none');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => markState('village', 'none'));
  }

  private drawFlag(g: Phaser.GameObjects.Graphics): void {
    const { x, y, width, height } = CHINA_VILLAGE.flag;
    g.fillStyle(Palette.ink, 0.25).fillRoundedRect(x - 4, y - 4, width + 8, height + 8, 8);
    g.fillStyle(FLAG_RED, 1).fillRect(x, y, width, height);
    g.fillStyle(FLAG_GOLD, 1).fillCircle(x + 22, y + 24, 8);
    for (const [dx, dy] of [[38, 10], [46, 20], [46, 32], [36, 40]] as const) {
      g.fillCircle(x + dx, y + dy, 3);
    }
  }

  private addSpot(spot: ChinaSpot, onSelect: () => void): void {
    const bg = spot.kind === 'tradition' ? Palette.cream : Palette.white;
    const disc = this.add.circle(spot.x, spot.y, spot.r, bg, 0.95).setStrokeStyle(4, FLAG_RED).setName(`china-${spot.id}`).setInteractive({ useHandCursor: true });
    const icon = this.add.graphics();
    this.drawSpotArt(icon, spot);
    this.onTap(disc, onSelect);
  }

  private drawSpotArt(g: Phaser.GameObjects.Graphics, spot: ChinaSpot): void {
    const { x, y } = spot;
    switch (spot.id) {
      case 'food': {
        g.fillStyle(Palette.white, 1).fillEllipse(x, y + 6, 36, 16);
        g.fillStyle(Palette.cream, 1).fillEllipse(x, y, 28, 18);
        g.fillStyle(Palette.white, 1).fillEllipse(x, y - 2, 16, 8);
        break;
      }
      case 'great-wall': {
        g.fillStyle(TILE, 1).fillRect(x - 28, y - 4, 56, 16);
        for (const dx of [-22, 0, 22]) {
          g.fillRect(x + dx - 6, y - 16, 12, 14);
        }
        g.fillStyle(Palette.wood, 1).fillRect(x - 30, y + 12, 60, 6);
        break;
      }
      case 'forbidden-city': {
        g.fillStyle(FLAG_RED, 1).fillRect(x - 22, y - 2, 44, 24);
        g.fillStyle(FLAG_GOLD, 1).fillTriangle(x - 26, y - 2, x + 26, y - 2, x, y - 22);
        g.fillStyle(Palette.wood, 1).fillRect(x - 6, y + 6, 12, 16);
        break;
      }
      case 'suzhou-garden': {
        g.fillStyle(WATER, 1).fillEllipse(x, y + 8, 36, 16);
        g.fillStyle(Palette.wood, 1).fillCircle(x - 8, y - 2, 8);
        g.fillStyle(PINE, 1).fillCircle(x + 10, y - 6, 10);
        break;
      }
      case 'temple-of-heaven': {
        g.fillStyle(Palette.wood, 1).fillCircle(x, y + 10, 16);
        g.fillStyle(FLAG_RED, 1).fillCircle(x, y - 2, 14);
        g.fillStyle(FLAG_GOLD, 1).fillCircle(x, y - 14, 10);
        g.fillStyle(Palette.gold, 1).fillRect(x - 2, y - 28, 4, 8);
        break;
      }
      case 'grand-canal': {
        g.fillStyle(WATER, 1).fillRoundedRect(x - 26, y - 6, 52, 18, 8);
        g.fillStyle(Palette.wood, 1).fillRoundedRect(x - 14, y - 2, 22, 8, 3);
        break;
      }
      case 'harvest': {
        g.fillStyle(Palette.gold, 1).fillCircle(x, y, 16);
        g.fillStyle(FLAG_RED, 1).fillCircle(x, y, 6);
        break;
      }
      case 'rice': {
        g.fillStyle(Palette.cream, 1).fillEllipse(x, y, 28, 18);
        g.fillStyle(Palette.white, 1).fillEllipse(x - 6, y - 2, 6, 4).fillEllipse(x + 4, y + 2, 6, 4);
        break;
      }
      case 'home-garden': {
        g.fillStyle(Palette.wood, 1).fillRect(x - 16, y, 32, 16);
        g.fillStyle(PINE, 1).fillCircle(x, y - 6, 10);
        g.fillStyle(WATER, 1).fillEllipse(x, y + 8, 20, 8);
        break;
      }
    }
  }

  private createBird(x: number, y: number): Phaser.GameObjects.Container {
    const c = this.add.container(x, y).setDepth(5).setName('china-magpie');
    const g = this.add.graphics();
    g.fillStyle(Palette.ink, 1).fillEllipse(0, 2, 28, 18);
    g.fillStyle(Palette.white, 1).fillEllipse(-2, 4, 12, 10);
    g.fillStyle(Palette.ink, 1).fillCircle(10, -4, 7);
    g.fillStyle(Palette.white, 1).fillCircle(12, -5, 2);
    g.fillStyle(FLAG_GOLD, 1).fillTriangle(16, -4, 24, -2, 16, 0);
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
