import Phaser from 'phaser';
import { line } from '../content';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { Palette } from '../core/palette';
import { Tones } from '../core/sound';
import { createGreeceDiscovery, GREECE_SPOTS, GREECE_VILLAGE, type GreeceSpot } from '../core/villages/greece';
import { SceneKey } from '../core/worlds';
import { markState, services } from '../services';
import { Tex } from './textures';

const AEGEAN_BLUE = 0x1d6fb8;
const AEGEAN_DEEP = 0x0d5eaf;
const MARBLE = 0xf4efe4;
const STONE = 0xd8cdb8;
const PASCHA_RED = 0xc93131;

/**
 * Greek village (PANT-1823): opened from Greece on the real-world map.
 * Shows the Greek flag, spanakopita food plate, five staggered landmarks,
 * three Greek & Greek Orthodox traditions, and our own little owl guide.
 */
export class GreeceScene extends Phaser.Scene {
  private pressed?: Phaser.GameObjects.GameObject;
  private lit?: Phaser.GameObjects.Arc;
  private owl?: Phaser.GameObjects.Container;

  constructor() {
    super(SceneKey.Greece);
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

    const { x, y, width, height } = GREECE_VILLAGE.page;
    const left = x - width / 2;
    const top = y - height / 2;

    const g = this.add.graphics();
    // Wooden frame & bright Aegean sky
    g.fillStyle(Palette.wood, 1).fillRoundedRect(left - 14, top - 14, width + 28, height + 28, 40);
    g.fillStyle(Palette.sky, 1).fillRoundedRect(left, top, width, height, 30);
    // Warm sunlit hillside
    g.fillStyle(Palette.grassLight, 1).fillEllipse(left + width * 0.56, top + height * 0.58, width * 0.92, 340);
    // Aegean sea band along the bottom-left and lower village edge
    g.fillStyle(AEGEAN_BLUE, 1).fillRoundedRect(left, top + height - 210, width, 210, { tl: 0, tr: 0, bl: 30, br: 30 });
    // Soft cobblestone village plaza for traditions
    g.fillStyle(MARBLE, 0.92).fillRoundedRect(left + 350, top + height - 155, 620, 130, 28);
    // Greek flag (9 blue/white stripes, blue canton with white cross)
    this.drawGreekFlag(g);
    this.add.zone(x, y, width, height).setInteractive();

    const discovery = createGreeceDiscovery();

    for (const spot of GREECE_SPOTS) {
      this.addSpot(spot, () => {
        sound.play(Tones.tap);
        this.lit?.destroy();
        this.lit = this.add.circle(spot.x, spot.y, spot.r + 8, Palette.gold, 0.55).setName('village-lit');
        this.moveOwl(spot.x, spot.y - spot.r - 12);
        const res = discovery.visit(spot.id);
        markState('villageSpot', spot.id);
        if (res.newlyCompleted) {
          sound.play(Tones.sparkle);
          lines.say(line('greece.all-done'));
        } else {
          lines.say(line(spot.line));
        }
      });
    }

    // Our own original little owl villager
    this.owl = this.createOwl(GREECE_VILLAGE.owlStart.x, GREECE_VILLAGE.owlStart.y);

    const close = this.add.image(GREECE_VILLAGE.close.x, GREECE_VILLAGE.close.y, Tex.Close).setName('village-close').setInteractive({ useHandCursor: true });
    this.onTap(close, () => this.close());

    lines.say(line('greece.arrive'));
    markState('village', 'greece');
    markState('villageSpot', 'none');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => markState('village', 'none'));
  }

  private drawGreekFlag(g: Phaser.GameObjects.Graphics): void {
    const { x, y, width, height } = GREECE_VILLAGE.flag;
    const stripeH = height / 9;
    g.fillStyle(Palette.ink, 0.25).fillRoundedRect(x - 4, y - 4, width + 8, height + 8, 8);
    for (let i = 0; i < 9; i++) {
      g.fillStyle(i % 2 === 0 ? AEGEAN_DEEP : Palette.white, 1);
      g.fillRect(x, y + i * stripeH, width, stripeH + 0.5);
    }
    const canton = stripeH * 5;
    g.fillStyle(AEGEAN_DEEP, 1).fillRect(x, y, canton, canton);
    g.fillStyle(Palette.white, 1);
    g.fillRect(x + canton * 0.4, y, canton * 0.2, canton);
    g.fillRect(x, y + canton * 0.4, canton, canton * 0.2);
  }

  private addSpot(spot: GreeceSpot, onSelect: () => void): void {
    const bg = spot.kind === 'tradition' ? Palette.cream : Palette.white;
    const disc = this.add.circle(spot.x, spot.y, spot.r, bg, 0.95).setStrokeStyle(4, AEGEAN_DEEP).setName(`greece-${spot.id}`).setInteractive({ useHandCursor: true });
    const icon = this.add.graphics();
    this.drawSpotArt(icon, spot);
    this.onTap(disc, onSelect);
  }

  private drawSpotArt(g: Phaser.GameObjects.Graphics, spot: GreeceSpot): void {
    const { x, y } = spot;
    switch (spot.id) {
      case 'food': {
        // Plate with golden triangular spanakopita + olives
        g.fillStyle(MARBLE, 1).fillCircle(x, y, 26);
        g.fillStyle(Palette.gold, 1).fillTriangle(x - 18, y + 12, x + 18, y + 12, x, y - 16);
        g.fillStyle(Palette.grass, 1).fillTriangle(x - 10, y + 8, x + 10, y + 8, x, y - 8);
        g.fillStyle(Palette.ink, 1).fillCircle(x + 14, y - 6, 4).fillCircle(x - 14, y - 4, 4);
        break;
      }
      case 'parthenon': {
        // Pediment + 4 marble columns + base
        g.fillStyle(MARBLE, 1).fillTriangle(x - 32, y - 8, x + 32, y - 8, x, y - 28);
        g.fillStyle(STONE, 1).fillRect(x - 30, y - 8, 60, 5);
        for (const dx of [-22, -8, 8, 22]) {
          g.fillStyle(MARBLE, 1).fillRect(x + dx - 4, y - 3, 8, 24);
        }
        g.fillStyle(STONE, 1).fillRect(x - 32, y + 21, 64, 7);
        break;
      }
      case 'island-house': {
        // Whitewashed Cycladic house with blue dome and blue door
        g.fillStyle(Palette.white, 1).fillRect(x - 24, y - 4, 48, 28);
        g.fillStyle(AEGEAN_DEEP, 1).fillCircle(x, y - 4, 18);
        g.fillStyle(Palette.white, 1).fillRect(x - 24, y - 4, 48, 28);
        g.fillStyle(AEGEAN_BLUE, 1).fillRoundedRect(x - 7, y + 6, 14, 18, { tl: 7, tr: 7, bl: 0, br: 0 });
        g.fillStyle(AEGEAN_BLUE, 1).fillRect(x - 18, y + 2, 7, 7).fillRect(x + 11, y + 2, 7, 7);
        break;
      }
      case 'orthodox-church': {
        // White church with blue dome and gold cross on top
        g.fillStyle(AEGEAN_DEEP, 1).fillCircle(x, y - 8, 17);
        g.fillStyle(Palette.white, 1).fillRect(x - 22, y - 8, 44, 32);
        g.fillStyle(Palette.gold, 1).fillRect(x - 2, y - 34, 4, 14).fillRect(x - 6, y - 30, 12, 4);
        g.fillStyle(Palette.wood, 1).fillRoundedRect(x - 6, y + 8, 12, 16, { tl: 6, tr: 6, bl: 0, br: 0 });
        break;
      }
      case 'epidaurus': {
        // Semicircular stone seating arcs
        g.lineStyle(4, STONE, 1);
        for (const r of [12, 20, 28]) {
          g.beginPath();
          g.arc(x, y + 18, r, Math.PI, 0, false);
          g.strokePath();
        }
        g.fillStyle(MARBLE, 1).fillCircle(x, y + 18, 8);
        break;
      }
      case 'harbour': {
        // Painted wooden fishing boat (kaiki) on waves
        g.fillStyle(AEGEAN_BLUE, 1).fillRect(x - 30, y + 12, 60, 12);
        g.fillStyle(Palette.coral, 1).fillRoundedRect(x - 22, y + 2, 44, 14, { tl: 2, tr: 2, bl: 12, br: 12 });
        g.fillStyle(Palette.wood, 1).fillRect(x - 2, y - 22, 4, 24);
        g.fillStyle(Palette.white, 1).fillTriangle(x + 2, y - 20, x + 2, y, x + 20, y - 2);
        break;
      }
      case 'pascha': {
        // Red Pascha egg with gentle gold shine
        g.fillStyle(PASCHA_RED, 1).fillEllipse(x, y, 30, 40);
        g.fillStyle(Palette.gold, 0.85).fillEllipse(x - 5, y - 8, 6, 12);
        break;
      }
      case 'nameday': {
        // Festive golden star / ribbon emblem
        g.fillStyle(Palette.gold, 1).fillCircle(x, y, 18);
        g.fillStyle(AEGEAN_DEEP, 1).fillCircle(x, y, 9);
        g.fillStyle(Palette.gold, 1).fillCircle(x, y, 4);
        break;
      }
      case 'epiphany': {
        // Sea waves with a bright golden cross above
        g.fillStyle(AEGEAN_BLUE, 1).fillRoundedRect(x - 22, y + 6, 44, 12, 6);
        g.fillStyle(Palette.gold, 1).fillRect(x - 3, y - 22, 6, 22).fillRect(x - 10, y - 16, 20, 5);
        break;
      }
    }
  }

  private createOwl(x: number, y: number): Phaser.GameObjects.Container {
    const c = this.add.container(x, y).setDepth(5).setName('greece-owl');
    const g = this.add.graphics();
    g.fillStyle(Palette.wood, 1).fillEllipse(0, 0, 34, 40);
    g.fillStyle(Palette.cream, 1).fillEllipse(0, 6, 22, 22);
    g.fillStyle(Palette.white, 1).fillCircle(-7, -8, 7).fillCircle(7, -8, 7);
    g.fillStyle(Palette.ink, 1).fillCircle(-7, -8, 3).fillCircle(7, -8, 3);
    g.fillStyle(Palette.gold, 1).fillTriangle(-4, -2, 4, -2, 0, 4);
    c.add(g);
    return c;
  }

  private moveOwl(tx: number, ty: number): void {
    if (!this.owl) return;
    this.tweens.killTweensOf(this.owl);
    this.tweens.add({ targets: this.owl, x: tx, y: ty, duration: 260, ease: 'Sine.easeOut' });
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
