import Phaser from 'phaser';
import { line } from '../content';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { Palette } from '../core/palette';
import { Tones } from '../core/sound';
import { createFinlandDiscovery, FINLAND_SPOTS, FINLAND_VILLAGE, type FinlandSpot } from '../core/villages/finland';
import { SceneKey } from '../core/worlds';
import { markState, services } from '../services';
import { Tex } from './textures';

const FLAG_BLUE = 0x002f6c;
const LAKE = 0x1a6a8a;
const PINE = 0x2f5d3a;
const LOG = 0x8b5a2b;

/**
 * Finnish village (PANT-1825): opened from Finland on the real-world map.
 * Flag, Karelian pasty, five staggered landmarks, three customs, our own lake bird.
 */
export class FinlandScene extends Phaser.Scene {
  private pressed?: Phaser.GameObjects.GameObject;
  private lit?: Phaser.GameObjects.Arc;
  private bird?: Phaser.GameObjects.Container;

  constructor() {
    super(SceneKey.Finland);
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

    const { x, y, width, height } = FINLAND_VILLAGE.page;
    const left = x - width / 2;
    const top = y - height / 2;

    const g = this.add.graphics();
    g.fillStyle(Palette.wood, 1).fillRoundedRect(left - 14, top - 14, width + 28, height + 28, 40);
    g.fillStyle(Palette.sky, 1).fillRoundedRect(left, top, width, height, 30);
    g.fillStyle(Palette.grassLight, 1).fillEllipse(left + width * 0.52, top + height * 0.5, width * 0.88, 280);
    g.fillStyle(LAKE, 1).fillEllipse(left + width * 0.62, top + height * 0.62, 420, 160);
    g.fillStyle(PINE, 1).fillTriangle(left + 80, top + 280, left + 110, top + 160, left + 140, top + 280);
    g.fillStyle(PINE, 1).fillTriangle(left + 900, top + 240, left + 940, top + 120, left + 980, top + 240);
    this.drawFlag(g);
    this.add.zone(x, y, width, height).setInteractive();

    const discovery = createFinlandDiscovery();

    for (const spot of FINLAND_SPOTS) {
      this.addSpot(spot, () => {
        sound.play(Tones.tap);
        this.lit?.destroy();
        this.lit = this.add.circle(spot.x, spot.y, spot.r + 8, Palette.gold, 0.55).setName('village-lit');
        this.moveBird(spot.x, spot.y - spot.r - 12);
        const res = discovery.visit(spot.id);
        markState('villageSpot', spot.id);
        if (res.newlyCompleted) {
          sound.play(Tones.sparkle);
          lines.say(line('finland.all-done'));
        } else {
          lines.say(line(spot.line));
        }
      });
    }

    this.bird = this.createBird(FINLAND_VILLAGE.birdStart.x, FINLAND_VILLAGE.birdStart.y);

    const close = this.add.image(FINLAND_VILLAGE.close.x, FINLAND_VILLAGE.close.y, Tex.Close).setName('village-close').setInteractive({ useHandCursor: true });
    this.onTap(close, () => this.close());

    lines.say(line('finland.arrive'));
    markState('village', 'finland');
    markState('villageSpot', 'none');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => markState('village', 'none'));
  }

  private drawFlag(g: Phaser.GameObjects.Graphics): void {
    const { x, y, width, height } = FINLAND_VILLAGE.flag;
    g.fillStyle(Palette.ink, 0.25).fillRoundedRect(x - 4, y - 4, width + 8, height + 8, 6);
    g.fillStyle(Palette.white, 1).fillRect(x, y, width, height);
    const crossX = x + width * (5 / 18);
    const bar = width * (3 / 18);
    g.fillStyle(FLAG_BLUE, 1);
    g.fillRect(x, y + height / 2 - bar / 2, width, bar);
    g.fillRect(crossX, y, bar, height);
  }

  private addSpot(spot: FinlandSpot, onSelect: () => void): void {
    const disc = this.add
      .circle(spot.x, spot.y, spot.r, Palette.cream, 0.96)
      .setStrokeStyle(4, FLAG_BLUE)
      .setName(`finland-${spot.id}`)
      .setInteractive({ useHandCursor: true });
    const icon = this.add.graphics();
    this.drawSpotArt(icon, spot);
    this.onTap(disc, onSelect);
  }

  private drawSpotArt(g: Phaser.GameObjects.Graphics, spot: FinlandSpot): void {
    const { x, y } = spot;
    switch (spot.id) {
      case 'food': {
        g.fillStyle(0xc4a574, 1).fillEllipse(x, y + 4, 36, 18);
        g.fillStyle(Palette.white, 1).fillEllipse(x, y, 22, 10);
        break;
      }
      case 'suomenlinna': {
        g.fillStyle(0x8a8f86, 1).fillRect(x - 22, y - 4, 44, 22);
        g.fillStyle(0x6e736b, 1).fillRect(x - 8, y - 18, 16, 16);
        g.fillStyle(LAKE, 1).fillRect(x - 26, y + 18, 52, 8);
        break;
      }
      case 'saimaa': {
        g.fillStyle(LAKE, 1).fillEllipse(x, y + 4, 48, 22);
        g.fillStyle(PINE, 1).fillEllipse(x - 8, y - 2, 16, 10);
        g.fillStyle(Palette.grassLight, 1).fillEllipse(x + 10, y + 2, 12, 8);
        break;
      }
      case 'sauna': {
        g.fillStyle(LOG, 1).fillRect(x - 18, y - 4, 36, 22);
        g.fillStyle(0x5c3a1e, 1).fillTriangle(x - 22, y - 2, x + 22, y - 2, x, y - 20);
        g.fillStyle(Palette.cream, 1).fillRect(x - 5, y + 4, 10, 14);
        g.fillStyle(0xb8c4cc, 0.8).fillCircle(x + 16, y - 16, 6);
        break;
      }
      case 'cottage': {
        g.fillStyle(0xa33b2b, 1).fillTriangle(x - 24, y, x + 24, y, x, y - 18);
        g.fillStyle(Palette.cream, 1).fillRect(x - 16, y, 32, 18);
        g.fillStyle(LAKE, 1).fillRect(x - 26, y + 18, 52, 6);
        break;
      }
      case 'church': {
        g.fillStyle(LOG, 1).fillRect(x - 16, y - 2, 32, 22);
        g.fillStyle(0x5c3a1e, 1).fillTriangle(x - 20, y - 2, x + 20, y - 2, x, y - 22);
        g.fillStyle(Palette.wood, 1).fillRect(x - 2, y - 28, 4, 10);
        g.fillStyle(Palette.gold, 1).fillRect(x - 5, y - 30, 10, 3);
        break;
      }
      case 'juhannus': {
        g.fillStyle(LOG, 1).fillTriangle(x - 8, y + 16, x, y - 6, x + 8, y + 16);
        g.fillStyle(Palette.gold, 1).fillTriangle(x - 10, y + 2, x, y - 20, x + 10, y + 2);
        g.fillStyle(Palette.coral, 1).fillTriangle(x - 6, y + 4, x, y - 12, x + 6, y + 4);
        break;
      }
      case 'loyly': {
        g.fillStyle(0x9bb0bc, 0.9).fillCircle(x - 8, y - 6, 8).fillCircle(x + 6, y - 2, 10).fillCircle(x, y + 8, 8);
        g.fillStyle(Palette.wood, 1).fillRect(x - 14, y + 14, 28, 6);
        break;
      }
      case 'homes': {
        g.fillStyle(Palette.wood, 1).fillRect(x - 18, y - 2, 16, 18);
        g.fillStyle(LOG, 1).fillTriangle(x - 20, y - 2, x, y - 2, x - 10, y - 14);
        g.fillStyle(Palette.wood, 1).fillRect(x + 2, y, 16, 16);
        g.fillStyle(LOG, 1).fillTriangle(x, y, x + 20, y, x + 10, y - 12);
        break;
      }
    }
  }

  private createBird(x: number, y: number): Phaser.GameObjects.Container {
    const c = this.add.container(x, y).setDepth(5).setName('finland-bird');
    const g = this.add.graphics();
    g.fillStyle(Palette.white, 1).fillEllipse(0, 4, 40, 22);
    g.fillStyle(Palette.white, 1).fillEllipse(10, -6, 16, 14);
    g.fillStyle(Palette.gold, 1).fillTriangle(16, -6, 28, -4, 16, -1);
    g.fillStyle(Palette.ink, 1).fillCircle(12, -8, 2);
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
