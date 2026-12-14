import Phaser from 'phaser';
import { line } from '../content';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { Palette } from '../core/palette';
import { Tones } from '../core/sound';
import { createJapanDiscovery, JAPAN_SPOTS, JAPAN_VILLAGE, type JapanSpot } from '../core/villages/japan';
import { SceneKey } from '../core/worlds';
import { markState, services } from '../services';
import { Tex } from './textures';

const FLAG_RED = 0xbc002d;
const TORII_RED = 0xd63b2f;
const SAKURA = 0xf4a8c0;
const WATER = 0x4b9bc4;
const MOSS = 0x4f7f44;
const THATCH = 0xb98d58;
const WARBLER = 0x6b8e4e;

/**
 * Japanese village (PANT-1820): opened from Japan on the real-world map.
 * Shows the flag, an onigiri rice ball, five staggered landmarks (Japanese garden,
 * shrine, onsen, historic house, Tokyo Tower), three customs (greetings, shoes off,
 * cherry blossom festivals), and our own little bush warbler guide.
 */
export class JapanScene extends Phaser.Scene {
  private pressed?: Phaser.GameObjects.GameObject;
  private lit?: Phaser.GameObjects.Arc;
  private bird?: Phaser.GameObjects.Container;

  constructor() {
    super(SceneKey.Japan);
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

    const { x, y, width, height } = JAPAN_VILLAGE.page;
    const left = x - width / 2;
    const top = y - height / 2;

    const g = this.add.graphics();
    g.fillStyle(Palette.wood, 1).fillRoundedRect(left - 14, top - 14, width + 28, height + 28, 40);
    g.fillStyle(Palette.sky, 1).fillRoundedRect(left, top, width, height, 30);
    g.fillStyle(Palette.grassLight, 1).fillEllipse(left + width * 0.54, top + height * 0.58, width * 0.92, 340);
    g.fillStyle(WATER, 1).fillRoundedRect(left, top + height - 210, width, 210, { tl: 0, tr: 0, bl: 30, br: 30 });
    g.fillStyle(Palette.cream, 0.92).fillRoundedRect(left + 350, top + height - 155, 620, 130, 28);
    this.drawFlag(g);
    this.add.zone(x, y, width, height).setInteractive();

    const discovery = createJapanDiscovery();

    for (const spot of JAPAN_SPOTS) {
      this.addSpot(spot, () => {
        sound.play(Tones.tap);
        this.lit?.destroy();
        this.lit = this.add.circle(spot.x, spot.y, spot.r + 8, Palette.gold, 0.55).setName('village-lit');
        this.moveBird(spot.x, spot.y - spot.r - 12);
        const res = discovery.visit(spot.id);
        markState('villageSpot', spot.id);
        if (res.newlyCompleted) {
          sound.play(Tones.sparkle);
          lines.say(line('japan.all-done'));
        } else {
          lines.say(line(spot.line));
        }
      });
    }

    this.bird = this.createBird(JAPAN_VILLAGE.birdStart.x, JAPAN_VILLAGE.birdStart.y);

    const close = this.add.image(JAPAN_VILLAGE.close.x, JAPAN_VILLAGE.close.y, Tex.Close).setName('village-close').setInteractive({ useHandCursor: true });
    this.onTap(close, () => this.close());

    lines.say(line('japan.arrive'));
    markState('village', 'japan');
    markState('villageSpot', 'none');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => markState('village', 'none'));
  }

  private drawFlag(g: Phaser.GameObjects.Graphics): void {
    const { x, y, width, height } = JAPAN_VILLAGE.flag;
    g.fillStyle(Palette.ink, 0.25).fillRoundedRect(x - 4, y - 4, width + 8, height + 8, 8);
    g.fillStyle(Palette.white, 1).fillRect(x, y, width, height);
    g.fillStyle(FLAG_RED, 1).fillCircle(x + width / 2, y + height / 2, 20);
  }

  private addSpot(spot: JapanSpot, onSelect: () => void): void {
    const bg = spot.kind === 'tradition' ? Palette.cream : Palette.white;
    const disc = this.add.circle(spot.x, spot.y, spot.r, bg, 0.95).setStrokeStyle(4, FLAG_RED).setName(`japan-${spot.id}`).setInteractive({ useHandCursor: true });
    const icon = this.add.graphics();
    this.drawSpotArt(icon, spot);
    this.onTap(disc, onSelect);
  }

  private drawSpotArt(g: Phaser.GameObjects.Graphics, spot: JapanSpot): void {
    const { x, y } = spot;
    switch (spot.id) {
      case 'food': {
        g.fillStyle(Palette.white, 1).fillTriangle(x - 20, y + 14, x + 20, y + 14, x, y - 18);
        g.fillStyle(Palette.ink, 1).fillRoundedRect(x - 10, y + 2, 20, 12, 3);
        break;
      }
      case 'garden': {
        g.fillStyle(WATER, 1).fillEllipse(x, y + 10, 40, 16);
        g.fillStyle(Palette.ink, 0.45).fillCircle(x - 10, y + 2, 7);
        g.fillStyle(MOSS, 1).fillCircle(x + 10, y - 6, 12);
        g.fillStyle(SAKURA, 1).fillCircle(x - 6, y - 12, 8);
        break;
      }
      case 'shrine': {
        g.fillStyle(TORII_RED, 1).fillRect(x - 24, y - 18, 48, 7);
        g.fillRect(x - 18, y - 8, 36, 5);
        g.fillRect(x - 14, y - 14, 6, 34);
        g.fillRect(x + 8, y - 14, 6, 34);
        break;
      }
      case 'onsen': {
        g.fillStyle(Palette.wood, 1).fillEllipse(x, y + 8, 44, 22);
        g.fillStyle(WATER, 1).fillEllipse(x, y + 6, 36, 14);
        g.fillStyle(Palette.white, 0.85).fillCircle(x - 8, y - 10, 5).fillCircle(x, y - 14, 6).fillCircle(x + 9, y - 10, 5);
        break;
      }
      case 'historic-house': {
        g.fillStyle(THATCH, 1).fillTriangle(x - 26, y + 2, x + 26, y + 2, x, y - 24);
        g.fillStyle(Palette.wood, 1).fillRect(x - 18, y + 2, 36, 18);
        g.fillStyle(Palette.cream, 1).fillRect(x - 6, y + 8, 12, 12);
        break;
      }
      case 'tokyo-tower': {
        g.fillStyle(TORII_RED, 1).fillTriangle(x - 16, y + 22, x + 16, y + 22, x, y - 26);
        g.fillStyle(Palette.white, 1).fillRect(x - 9, y + 2, 18, 6);
        g.fillRect(x - 5, y - 10, 10, 5);
        break;
      }
      case 'greetings': {
        g.fillStyle(Palette.gold, 1).fillCircle(x - 10, y - 6, 8).fillCircle(x + 10, y - 6, 8);
        g.fillStyle(Palette.wood, 1).fillRoundedRect(x - 16, y + 4, 12, 14, 4).fillRoundedRect(x + 4, y + 4, 12, 14, 4);
        break;
      }
      case 'shoes-off': {
        g.fillStyle(Palette.wood, 1).fillRect(x - 20, y + 10, 40, 6);
        g.fillStyle(Palette.berry, 1).fillRoundedRect(x - 14, y - 2, 12, 10, 4).fillRoundedRect(x + 2, y - 2, 12, 10, 4);
        break;
      }
      case 'festivals': {
        g.fillStyle(SAKURA, 1);
        for (const [dx, dy] of [[0, -10], [10, -2], [6, 10], [-6, 10], [-10, -2]] as const) {
          g.fillCircle(x + dx, y + dy, 7);
        }
        g.fillStyle(Palette.gold, 1).fillCircle(x, y, 5);
        break;
      }
    }
  }

  private createBird(x: number, y: number): Phaser.GameObjects.Container {
    const c = this.add.container(x, y).setDepth(5).setName('japan-warbler');
    const g = this.add.graphics();
    g.fillStyle(WARBLER, 1).fillEllipse(0, 2, 28, 18);
    g.fillStyle(Palette.cream, 1).fillEllipse(-2, 5, 14, 9);
    g.fillStyle(WARBLER, 1).fillCircle(10, -4, 7);
    g.fillStyle(Palette.ink, 1).fillCircle(12, -5, 2);
    g.fillStyle(Palette.gold, 1).fillTriangle(16, -4, 24, -2, 16, 0);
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
