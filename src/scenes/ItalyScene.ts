import Phaser from 'phaser';
import { line } from '../content';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { Palette } from '../core/palette';
import { Tones } from '../core/sound';
import { createItalyDiscovery, ITALY_SPOTS, ITALY_VILLAGE, type ItalySpot } from '../core/villages/italy';
import { SceneKey } from '../core/worlds';
import { markState, services } from '../services';
import { Tex } from './textures';

const ITALY_GREEN = 0x008c45;
const ITALY_RED = 0xcd212a;
const MED_BLUE = 0x1e78b4;
const TERRACOTTA = 0xd67a4d;
const STONE = 0xdfd3be;
const STONE_DARK = 0xb8a88e;
const VOLCANO = 0x5c534d;

/**
 * Italian village with Sicily as its own island part (PANT-1824):
 * opened from Italy on the real-world map. Shows the Italian tricolore flag,
 * Pizza Margherita food plate, mainland Italy and the separate island of Sicily
 * across the blue Mediterranean strait, five staggered landmarks, three customs,
 * and our own original little swallow guide.
 */
export class ItalyScene extends Phaser.Scene {
  private pressed?: Phaser.GameObjects.GameObject;
  private lit?: Phaser.GameObjects.Arc;
  private bird?: Phaser.GameObjects.Container;

  constructor() {
    super(SceneKey.Italy);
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

    const { x, y, width, height } = ITALY_VILLAGE.page;
    const left = x - width / 2;
    const top = y - height / 2;

    const g = this.add.graphics();
    // Wooden frame & bright Mediterranean sky
    g.fillStyle(Palette.wood, 1).fillRoundedRect(left - 14, top - 14, width + 28, height + 28, 40);
    g.fillStyle(Palette.sky, 1).fillRoundedRect(left, top, width, height, 30);
    // Mediterranean sea across the lower half and forming the strait between mainland Italy and Sicily
    g.fillStyle(MED_BLUE, 1).fillRoundedRect(left, top + 210, width, height - 210, { tl: 0, tr: 0, bl: 30, br: 30 });
    // Mainland Italy: warm sunlit hillside on the left/centre
    g.fillStyle(Palette.grassLight, 1).fillEllipse(left + 350, top + 375, 640, 390);
    // Cobblestone piazza along lower mainland for customs
    g.fillStyle(STONE, 0.92).fillRoundedRect(left + 85, top + height - 165, 455, 130, 28);
    // Sicily: its own sunlit island across the narrow blue strait on the right
    g.fillStyle(Palette.potato, 1).fillEllipse(left + 865, top + 430, 340, 410);
    g.fillStyle(Palette.grassLight, 0.75).fillEllipse(left + 870, top + 390, 260, 270);
    // Italian tricolore flag (vertical green, white, red)
    this.drawItalianFlag(g);
    this.add.zone(x, y, width, height).setInteractive();

    const discovery = createItalyDiscovery();

    for (const spot of ITALY_SPOTS) {
      this.addSpot(spot, () => {
        sound.play(Tones.tap);
        this.lit?.destroy();
        this.lit = this.add.circle(spot.x, spot.y, spot.r + 8, Palette.gold, 0.55).setName('village-lit');
        this.moveBird(spot.x, spot.y - spot.r - 12);
        const res = discovery.visit(spot.id);
        markState('villageSpot', spot.id);
        if (res.newlyCompleted) {
          sound.play(Tones.sparkle);
          lines.say(line('italy.all-done'));
        } else {
          lines.say(line(spot.line));
        }
      });
    }

    // Our own original little swallow villager
    this.bird = this.createBird(ITALY_VILLAGE.birdStart.x, ITALY_VILLAGE.birdStart.y);

    const close = this.add.image(ITALY_VILLAGE.close.x, ITALY_VILLAGE.close.y, Tex.Close).setName('village-close').setInteractive({ useHandCursor: true });
    this.onTap(close, () => this.close());

    lines.say(line('italy.arrive'));
    markState('village', 'italy');
    markState('villageSpot', 'none');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => markState('village', 'none'));
  }

  private drawItalianFlag(g: Phaser.GameObjects.Graphics): void {
    const { x, y, width, height } = ITALY_VILLAGE.flag;
    const stripeW = width / 3;
    g.fillStyle(Palette.ink, 0.25).fillRoundedRect(x - 4, y - 4, width + 8, height + 8, 8);
    g.fillStyle(ITALY_GREEN, 1).fillRect(x, y, stripeW, height);
    g.fillStyle(Palette.white, 1).fillRect(x + stripeW, y, stripeW, height);
    g.fillStyle(ITALY_RED, 1).fillRect(x + stripeW * 2, y, stripeW, height);
  }

  private addSpot(spot: ItalySpot, onSelect: () => void): void {
    const bg = spot.kind === 'tradition' ? Palette.cream : Palette.white;
    const border = spot.region === 'sicily' ? TERRACOTTA : ITALY_GREEN;
    const disc = this.add.circle(spot.x, spot.y, spot.r, bg, 0.95).setStrokeStyle(4, border).setName(`italy-${spot.id}`).setInteractive({ useHandCursor: true });
    const icon = this.add.graphics();
    this.drawSpotArt(icon, spot);
    this.onTap(disc, onSelect);
  }

  private drawSpotArt(g: Phaser.GameObjects.Graphics, spot: ItalySpot): void {
    const { x, y } = spot;
    switch (spot.id) {
      case 'food': {
        // Pizza Margherita: golden crust, tomato red, mozzarella circles, basil leaves
        g.fillStyle(Palette.gold, 1).fillCircle(x, y, 26);
        g.fillStyle(ITALY_RED, 1).fillCircle(x, y, 21);
        g.fillStyle(Palette.white, 1)
          .fillCircle(x - 8, y - 6, 5)
          .fillCircle(x + 9, y - 4, 5)
          .fillCircle(x, y + 9, 5);
        g.fillStyle(ITALY_GREEN, 1)
          .fillEllipse(x + 2, y - 8, 8, 4)
          .fillEllipse(x - 9, y + 6, 8, 4)
          .fillEllipse(x + 9, y + 6, 8, 4);
        break;
      }
      case 'colosseum': {
        // Rounded stone amphitheatre with two tiers of arches
        g.fillStyle(STONE, 1).fillRoundedRect(x - 32, y - 16, 64, 38, { tl: 10, tr: 10, bl: 4, br: 4 });
        g.fillStyle(STONE_DARK, 1).fillRect(x - 32, y + 2, 64, 4);
        for (const dx of [-20, -7, 7, 20]) {
          g.fillStyle(Palette.ink, 0.65)
            .fillRoundedRect(x + dx - 4, y - 10, 8, 10, { tl: 4, tr: 4, bl: 0, br: 0 })
            .fillRoundedRect(x + dx - 4, y + 8, 8, 12, { tl: 4, tr: 4, bl: 0, br: 0 });
        }
        break;
      }
      case 'venice': {
        // Blue canal water + curved dark gondola + striped pole
        g.fillStyle(MED_BLUE, 1).fillRoundedRect(x - 30, y + 10, 60, 14, 6);
        g.fillStyle(Palette.ink, 1).fillRoundedRect(x - 24, y + 2, 48, 12, { tl: 2, tr: 2, bl: 12, br: 12 });
        g.fillStyle(Palette.ink, 1).fillRect(x - 26, y - 6, 5, 12).fillRect(x + 21, y - 4, 4, 10);
        g.fillStyle(ITALY_RED, 1).fillRect(x + 12, y - 22, 5, 32);
        g.fillStyle(Palette.white, 1).fillRect(x + 12, y - 16, 5, 5).fillRect(x + 12, y - 6, 5, 5);
        break;
      }
      case 'pisa': {
        // Tilted white marble tower with horizontal bands
        g.fillStyle(Palette.grassLight, 1).fillRect(x - 26, y + 20, 52, 6);
        g.fillStyle(STONE, 1).fillPoints(
          [
            { x: x - 12, y: y + 20 },
            { x: x + 8, y: y + 20 },
            { x: x + 16, y: y - 24 },
            { x: x - 4, y: y - 24 },
          ],
          true,
        );
        g.lineStyle(2, STONE_DARK, 1);
        for (const dy of [-14, -4, 6, 14]) {
          const shift = (20 - (dy + 20)) * 0.18;
          g.lineBetween(x - 11 + shift, y + dy, x + 7 + shift, y + dy);
        }
        break;
      }
      case 'etna': {
        // Mount Etna: tall volcano cone with snow cap and gentle puff of smoke
        g.fillStyle(VOLCANO, 1).fillTriangle(x - 32, y + 22, x + 32, y + 22, x, y - 18);
        g.fillStyle(Palette.white, 1).fillTriangle(x - 11, y - 4, x + 11, y - 4, x, y - 18);
        g.fillStyle(Palette.cream, 0.9).fillCircle(x + 4, y - 25, 6).fillCircle(x + 12, y - 29, 8);
        break;
      }
      case 'agrigento': {
        // Valley of the Temples: warm sandstone pediment and 4 columns on a sunny ridge
        g.fillStyle(TERRACOTTA, 0.85).fillTriangle(x - 30, y - 6, x + 30, y - 6, x, y - 24);
        g.fillStyle(STONE, 1).fillRect(x - 28, y - 6, 56, 5);
        for (const dx of [-20, -7, 7, 20]) {
          g.fillStyle(TERRACOTTA, 0.9).fillRect(x + dx - 3, y - 1, 6, 20);
        }
        g.fillStyle(STONE_DARK, 1).fillRect(x - 30, y + 19, 60, 7);
        break;
      }
      case 'passeggiata': {
        // Evening stroll: warm piazza lantern & cobblestone path
        g.fillStyle(Palette.wood, 1).fillRect(x - 2, y - 12, 4, 30);
        g.fillStyle(Palette.gold, 1).fillCircle(x, y - 16, 10);
        g.fillStyle(STONE_DARK, 1).fillRoundedRect(x - 22, y + 14, 44, 8, 4);
        break;
      }
      case 'befana': {
        // Epiphany stocking with colorful stripes and little sweets
        g.fillStyle(ITALY_RED, 1).fillRoundedRect(x - 10, y - 18, 18, 28, 5);
        g.fillStyle(ITALY_RED, 1).fillRoundedRect(x - 10, y + 2, 26, 14, 7);
        g.fillStyle(Palette.white, 1).fillRoundedRect(x - 12, y - 22, 22, 8, 3);
        g.fillStyle(Palette.gold, 1).fillCircle(x - 2, y - 25, 4).fillCircle(x + 6, y - 24, 3);
        break;
      }
      case 'carretto': {
        // Painted Sicilian cart: bright yellow & red box on a spoked wheel
        g.fillStyle(Palette.gold, 1).fillRoundedRect(x - 20, y - 12, 40, 18, 4);
        g.fillStyle(ITALY_RED, 1).fillRect(x - 16, y - 8, 12, 10).fillRect(x + 4, y - 8, 12, 10);
        g.lineStyle(3, TERRACOTTA, 1).strokeCircle(x, y + 12, 12);
        g.lineBetween(x - 12, y + 12, x + 12, y + 12);
        g.lineBetween(x, y, x, y + 24);
        break;
      }
    }
  }

  private createBird(x: number, y: number): Phaser.GameObjects.Container {
    const c = this.add.container(x, y).setDepth(5).setName('italy-bird');
    const g = this.add.graphics();
    // Original little Italian swallow (rondine)
    g.fillStyle(MED_BLUE, 1).fillEllipse(0, 0, 34, 28);
    g.fillStyle(Palette.white, 1).fillEllipse(0, 6, 20, 14);
    g.fillStyle(TERRACOTTA, 1).fillCircle(0, -4, 6);
    g.fillStyle(Palette.white, 1).fillCircle(-6, -8, 4).fillCircle(6, -8, 4);
    g.fillStyle(Palette.ink, 1).fillCircle(-6, -8, 2).fillCircle(6, -8, 2);
    g.fillStyle(Palette.gold, 1).fillTriangle(-3, -4, 3, -4, 0, 1);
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
