import Phaser from 'phaser';
import { line } from '../content';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { Palette } from '../core/palette';
import { Tones } from '../core/sound';
import { createNorwayDiscovery, NORWAY_SPOTS, NORWAY_VILLAGE, type NorwaySpot } from '../core/villages/norway';
import { SceneKey } from '../core/worlds';
import { markState, services } from '../services';
import { Tex } from './textures';

const FLAG_RED = 0xba0c2f;
const FLAG_BLUE = 0x00205b;
const FJORD = 0x1a6a8a;
const WOOD_RED = 0xc23b2e;
const SNOW = 0xf7f4ee;

/**
 * Norwegian village (PANT-1826): opened from Norway on the real-world map.
 * Flag, brunost waffle, five staggered landmarks, three customs, our own puffin.
 */
export class NorwayScene extends Phaser.Scene {
  private pressed?: Phaser.GameObjects.GameObject;
  private lit?: Phaser.GameObjects.Arc;
  private puffin?: Phaser.GameObjects.Container;

  constructor() {
    super(SceneKey.Norway);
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

    const { x, y, width, height } = NORWAY_VILLAGE.page;
    const left = x - width / 2;
    const top = y - height / 2;

    const g = this.add.graphics();
    g.fillStyle(Palette.wood, 1).fillRoundedRect(left - 14, top - 14, width + 28, height + 28, 40);
    g.fillStyle(Palette.sky, 1).fillRoundedRect(left, top, width, height, 30);
    g.fillStyle(Palette.grassLight, 1).fillEllipse(left + width * 0.55, top + height * 0.52, width * 0.9, 300);
    g.fillStyle(FJORD, 1).fillRoundedRect(left, top + height - 200, width * 0.42, 200, { tl: 0, tr: 0, bl: 30, br: 0 });
    g.fillStyle(SNOW, 0.9).fillTriangle(left + 620, top + 90, left + 760, top + 250, left + 500, top + 250);
    this.drawFlag(g);
    this.add.zone(x, y, width, height).setInteractive();

    const discovery = createNorwayDiscovery();

    for (const spot of NORWAY_SPOTS) {
      this.addSpot(spot, () => {
        sound.play(Tones.tap);
        this.lit?.destroy();
        this.lit = this.add.circle(spot.x, spot.y, spot.r + 8, Palette.gold, 0.55).setName('village-lit');
        this.movePuffin(spot.x, spot.y - spot.r - 12);
        const res = discovery.visit(spot.id);
        markState('villageSpot', spot.id);
        if (res.newlyCompleted) {
          sound.play(Tones.sparkle);
          lines.say(line('norway.all-done'));
        } else {
          lines.say(line(spot.line));
        }
      });
    }

    this.puffin = this.createPuffin(NORWAY_VILLAGE.puffinStart.x, NORWAY_VILLAGE.puffinStart.y);

    const close = this.add.image(NORWAY_VILLAGE.close.x, NORWAY_VILLAGE.close.y, Tex.Close).setName('village-close').setInteractive({ useHandCursor: true });
    this.onTap(close, () => this.close());

    lines.say(line('norway.arrive'));
    markState('village', 'norway');
    markState('villageSpot', 'none');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => markState('village', 'none'));
  }

  private drawFlag(g: Phaser.GameObjects.Graphics): void {
    const { x, y, width, height } = NORWAY_VILLAGE.flag;
    g.fillStyle(Palette.ink, 0.25).fillRoundedRect(x - 4, y - 4, width + 8, height + 8, 6);
    g.fillStyle(FLAG_RED, 1).fillRect(x, y, width, height);
    const crossX = x + width * (6 / 22);
    const crossY = y + height * (6 / 16);
    const bar = height * (2 / 16);
    const white = height * (4 / 16);
    g.fillStyle(Palette.white, 1);
    g.fillRect(x, crossY - white / 2, width, white);
    g.fillRect(crossX - white / 2, y, white, height);
    g.fillStyle(FLAG_BLUE, 1);
    g.fillRect(x, crossY - bar / 2, width, bar);
    g.fillRect(crossX - bar / 2, y, bar, height);
  }

  private addSpot(spot: NorwaySpot, onSelect: () => void): void {
    const disc = this.add
      .circle(spot.x, spot.y, spot.r, Palette.cream, 0.96)
      .setStrokeStyle(4, FLAG_RED)
      .setName(`norway-${spot.id}`)
      .setInteractive({ useHandCursor: true });
    const icon = this.add.graphics();
    this.drawSpotArt(icon, spot);
    this.onTap(disc, onSelect);
  }

  private drawSpotArt(g: Phaser.GameObjects.Graphics, spot: NorwaySpot): void {
    const { x, y } = spot;
    switch (spot.id) {
      case 'food': {
        g.fillStyle(Palette.white, 1).fillCircle(x, y, 24);
        g.fillStyle(Palette.gold, 1).fillRoundedRect(x - 16, y - 6, 32, 16, 4);
        g.fillStyle(0x8a4b12, 1).fillRect(x - 10, y - 2, 20, 6);
        break;
      }
      case 'stave': {
        g.fillStyle(Palette.wood, 1).fillTriangle(x, y - 28, x - 22, y - 6, x + 22, y - 6);
        g.fillStyle(0x6b3e1f, 1).fillRect(x - 16, y - 6, 32, 28);
        g.fillStyle(Palette.wood, 1).fillRect(x - 3, y - 22, 6, 16);
        g.fillStyle(FLAG_RED, 1).fillRoundedRect(x - 5, y + 6, 10, 16, { tl: 5, tr: 5, bl: 0, br: 0 });
        break;
      }
      case 'fjord': {
        g.fillStyle(0x7d8a78, 1).fillTriangle(x - 28, y + 8, x - 4, y - 26, x + 8, y + 8);
        g.fillStyle(0x5c6b58, 1).fillTriangle(x - 6, y + 10, x + 18, y - 20, x + 30, y + 10);
        g.fillStyle(FJORD, 1).fillRect(x - 28, y + 8, 58, 14);
        break;
      }
      case 'opera': {
        g.fillStyle(SNOW, 1).fillTriangle(x - 30, y + 16, x + 30, y + 16, x + 8, y - 18);
        g.fillStyle(FJORD, 1).fillRect(x - 28, y + 16, 56, 8);
        break;
      }
      case 'palace': {
        g.fillStyle(WOOD_RED, 1).fillRect(x - 20, y - 4, 40, 24);
        g.fillStyle(Palette.ink, 1).fillTriangle(x - 24, y - 2, x + 24, y - 2, x, y - 20);
        g.fillStyle(Palette.cream, 1).fillRect(x - 6, y + 4, 10, 16);
        g.fillStyle(FJORD, 1).fillRect(x - 26, y + 20, 52, 6);
        break;
      }
      case 'eidsvoll': {
        g.fillStyle(Palette.wood, 1).fillEllipse(x, y + 8, 48, 16);
        g.fillStyle(0x6b3e1f, 1).fillTriangle(x - 22, y + 4, x - 8, y - 18, x + 2, y + 4);
        g.fillStyle(Palette.ink, 1).fillRect(x + 6, y - 16, 3, 20);
        break;
      }
      case 'may17': {
        g.fillStyle(FLAG_RED, 1).fillRect(x - 4, y - 8, 8, 28);
        g.fillStyle(FLAG_RED, 1).fillRect(x - 2, y - 22, 4, 16);
        g.fillStyle(FLAG_BLUE, 1).fillRect(x + 2, y - 20, 14, 10);
        g.fillStyle(Palette.white, 1).fillRect(x + 7, y - 18, 3, 6);
        break;
      }
      case 'bunad': {
        g.fillStyle(0x5a3a22, 1).fillRect(x - 16, y + 8, 32, 6);
        g.fillStyle(Palette.gold, 1).fillTriangle(x, y - 22, x - 12, y + 8, x + 12, y + 8);
        g.fillStyle(Palette.coral, 1).fillTriangle(x, y - 12, x - 7, y + 6, x + 7, y + 6);
        break;
      }
      case 'hurra': {
        g.fillStyle(Palette.white, 1).fillRect(x - 16, y - 4, 32, 24);
        g.fillStyle(Palette.ink, 1).fillTriangle(x - 20, y - 4, x + 20, y - 4, x, y - 18);
        g.fillStyle(Palette.gold, 1).fillRect(x - 2, y - 28, 4, 12).fillRect(x - 6, y - 24, 12, 3);
        break;
      }
    }
  }

  private createPuffin(x: number, y: number): Phaser.GameObjects.Container {
    const c = this.add.container(x, y).setDepth(5).setName('norway-puffin');
    const g = this.add.graphics();
    g.fillStyle(Palette.ink, 1).fillEllipse(0, 2, 36, 32);
    g.fillStyle(Palette.white, 1).fillEllipse(0, 8, 22, 18);
    g.fillStyle(Palette.white, 1).fillCircle(-6, -6, 5).fillCircle(6, -6, 5);
    g.fillStyle(Palette.ink, 1).fillCircle(-6, -6, 2).fillCircle(6, -6, 2);
    g.fillStyle(Palette.gold, 1).fillTriangle(-6, 0, 8, 0, 2, 6);
    g.fillStyle(Palette.coral, 1).fillTriangle(-4, 1, 6, 1, 1, 5);
    c.add(g);
    return c;
  }

  private movePuffin(tx: number, ty: number): void {
    if (!this.puffin) return;
    this.tweens.killTweensOf(this.puffin);
    this.tweens.add({ targets: this.puffin, x: tx, y: ty, duration: 260, ease: 'Sine.easeOut' });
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
