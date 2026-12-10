import Phaser from 'phaser';
import { line } from '../content';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { Palette } from '../core/palette';
import { Tones } from '../core/sound';
import {
  DIWALI_GAME_LAYOUT,
  DIWALI_ROUNDS,
  DIWALI_SPOTS,
  DIWALI_VILLAGE,
  countPick,
  createDiwaliDiscovery,
  matchPick,
  shareTap,
  type DiwaliSpot,
} from '../core/villages/diwali';
import { SceneKey } from '../core/worlds';
import { markState, services } from '../services';
import { Tex } from './textures';

const SAFFRON = 0xff9933;
const INDIA_GREEN = 0x138808;
const CLAY = 0xc4784a;
const NIGHT = 0x24315c;

/**
 * Diwali place (PANT-1819), opened from India on the real-world map.
 * Our own fox guide, original shapes, three small games. Prayer is not a game.
 */
export class DiwaliScene extends Phaser.Scene {
  private pressed?: Phaser.GameObjects.GameObject;
  private lit?: Phaser.GameObjects.Arc;
  private fox?: Phaser.GameObjects.Container;
  private gameLayer?: Phaser.GameObjects.Container;
  private shared = 0;

  constructor() {
    super(SceneKey.Diwali);
  }

  create(): void {
    const { lines, sound } = services(this);
    if (this.scene.isActive(SceneKey.Geo)) this.scene.pause(SceneKey.Geo);

    this.pressed = undefined;
    this.shared = 0;
    const letGo = (): void => {
      this.pressed = undefined;
    };
    this.input.on(Phaser.Input.Events.POINTER_UP, letGo);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, letGo);

    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, Palette.ink, 0.45).setOrigin(0).setInteractive();
    this.onTap(shade, () => this.close());

    const { x, y, width, height } = DIWALI_VILLAGE.page;
    const left = x - width / 2;
    const top = y - height / 2;
    const g = this.add.graphics();
    g.fillStyle(Palette.wood, 1).fillRoundedRect(left - 14, top - 14, width + 28, height + 28, 40);
    g.fillStyle(NIGHT, 1).fillRoundedRect(left, top, width, height, 30);
    g.fillStyle(Palette.grassDark, 1).fillEllipse(left + width * 0.5, top + height * 0.62, width * 0.9, 280);
    g.fillStyle(Palette.cream, 0.9).fillRoundedRect(left + 140, top + height - 200, 820, 150, 28);
    this.drawFlag(g);
    this.add.zone(x, y, width, height).setInteractive();

    const discovery = createDiwaliDiscovery();
    for (const spot of DIWALI_SPOTS) {
      this.addSpot(spot, () => {
        sound.play(Tones.tap);
        this.clearGame();
        this.lit?.destroy();
        this.lit = this.add.circle(spot.x, spot.y, spot.r + 8, Palette.gold, 0.55).setName('village-lit');
        this.moveFox(spot.x, spot.y - spot.r - 12);
        markState('villageSpot', spot.id);
        if (spot.kind === 'game') {
          lines.say(line(spot.line));
          this.openGame(spot.id);
          return;
        }
        const res = discovery.visit(spot.id);
        if (res.newlyCompleted) {
          sound.play(Tones.sparkle);
          lines.say(line('diwali.all-done'));
        } else {
          lines.say(line(spot.line));
        }
      });
    }

    this.fox = this.createFox(DIWALI_VILLAGE.foxStart.x, DIWALI_VILLAGE.foxStart.y);
    const close = this.add.image(DIWALI_VILLAGE.close.x, DIWALI_VILLAGE.close.y, Tex.Close).setName('village-close').setInteractive({ useHandCursor: true });
    this.onTap(close, () => this.close());

    lines.say(line('diwali.arrive'));
    markState('village', 'diwali');
    markState('villageSpot', 'none');
    markState('villageGame', 'none');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      markState('village', 'none');
      markState('villageGame', 'none');
    });
  }

  private drawFlag(g: Phaser.GameObjects.Graphics): void {
    const { x, y, width, height } = DIWALI_VILLAGE.flag;
    const band = height / 3;
    g.fillStyle(Palette.ink, 0.25).fillRoundedRect(x - 4, y - 4, width + 8, height + 8, 6);
    g.fillStyle(SAFFRON, 1).fillRect(x, y, width, band);
    g.fillStyle(Palette.white, 1).fillRect(x, y + band, width, band);
    g.fillStyle(INDIA_GREEN, 1).fillRect(x, y + band * 2, width, band);
    g.lineStyle(3, Palette.blue, 1);
    g.strokeCircle(x + width / 2, y + height / 2, 10);
  }

  private addSpot(spot: DiwaliSpot, onSelect: () => void): void {
    const disc = this.add
      .circle(spot.x, spot.y, spot.r, Palette.cream, 0.95)
      .setStrokeStyle(4, Palette.gold)
      .setName(`diwali-${spot.id}`)
      .setInteractive({ useHandCursor: true });
    const icon = this.add.graphics();
    this.drawSpotArt(icon, spot);
    this.onTap(disc, onSelect);
  }

  private drawSpotArt(g: Phaser.GameObjects.Graphics, spot: DiwaliSpot): void {
    const { x, y } = spot;
    if (spot.id === 'diyas' || spot.id === 'count') {
      for (const dx of [-16, 0, 16]) {
        g.fillStyle(CLAY, 1).fillEllipse(x + dx, y + 8, 14, 8);
        g.fillStyle(Palette.flame, 1).fillTriangle(x + dx - 3, y + 4, x + dx + 3, y + 4, x + dx, y - 8);
      }
      return;
    }
    if (spot.id === 'rangoli' || spot.id === 'match') {
      g.lineStyle(3, Palette.berry, 1);
      g.strokeCircle(x, y, 16);
      g.lineStyle(3, Palette.gold, 1);
      g.strokeCircle(x, y, 8);
      g.fillStyle(INDIA_GREEN, 1).fillCircle(x, y, 4);
      return;
    }
    if (spot.id === 'mandir') {
      g.fillStyle(Palette.cream, 1).fillTriangle(x, y - 22, x - 22, y + 4, x + 22, y + 4);
      g.fillStyle(SAFFRON, 1).fillRect(x - 16, y + 4, 32, 18);
      g.fillStyle(Palette.woodDark, 1).fillRect(x - 5, y + 8, 10, 14);
      return;
    }
    if (spot.id === 'home') {
      g.fillStyle(Palette.wood, 1).fillRect(x - 18, y - 4, 36, 26);
      g.fillStyle(SAFFRON, 1).fillTriangle(x - 22, y - 4, x + 22, y - 4, x, y - 20);
      g.fillStyle(Palette.gold, 1).fillCircle(x - 12, y - 16, 3).fillCircle(x + 12, y - 16, 3);
      return;
    }
    g.fillStyle(Palette.white, 1).fillCircle(x, y + 6, 16);
    g.fillStyle(Palette.gold, 1).fillCircle(x - 6, y + 4, 6).fillCircle(x + 6, y + 2, 6).fillCircle(x, y + 10, 5);
  }

  private openGame(id: string): void {
    this.clearGame();
    const layer = this.add.container(0, 0).setDepth(4).setName(`diwali-game-${id}`);
    this.gameLayer = layer;
    markState('villageGame', id);
    const { lines, sound } = services(this);
    if (id === 'count') {
      for (const choice of DIWALI_GAME_LAYOUT.count) {
        const disc = this.add.circle(choice.x, choice.y, 28, Palette.cream).setStrokeStyle(3, Palette.gold).setInteractive({ useHandCursor: true });
        disc.setName(`diwali-count-${choice.n}`);
        this.drawLamps(this.add.graphics(), choice.x, choice.y - 4, choice.n);
        layer.add(disc);
        this.onTap(disc, () => {
          if (countPick(choice.n)) this.win('diwali.game.count-done');
          else {
            sound.play(Tones.tap);
            lines.say(line('diwali.game.try'));
          }
        });
      }
      return;
    }
    if (id === 'match') {
      for (const choice of DIWALI_GAME_LAYOUT.match) {
        const disc = this.add.circle(choice.x, choice.y, 36, Palette.cream).setStrokeStyle(3, Palette.gold).setInteractive({ useHandCursor: true });
        disc.setName(`diwali-match-${choice.n}`);
        this.drawPattern(this.add.graphics(), choice.x, choice.y, choice.n);
        layer.add(disc);
        this.onTap(disc, () => {
          if (matchPick(choice.n)) this.win('diwali.game.match-done');
          else {
            sound.play(Tones.tap);
            lines.say(line('diwali.game.try'));
          }
        });
      }
      return;
    }
    this.shared = 0;
    const plate = this.add
      .circle(DIWALI_GAME_LAYOUT.share.x, DIWALI_GAME_LAYOUT.share.y, DIWALI_GAME_LAYOUT.share.r, Palette.white)
      .setStrokeStyle(3, Palette.gold)
      .setName('diwali-share-plate')
      .setInteractive({ useHandCursor: true });
    layer.add(plate);
    this.onTap(plate, () => {
      const next = shareTap(this.shared);
      this.shared = next.have;
      markState('villageShare', this.shared);
      if (next.done) this.win('diwali.game.share-done');
      else sound.play(Tones.tap);
    });
  }

  private drawLamps(g: Phaser.GameObjects.Graphics, x: number, y: number, n: number): void {
    const start = x - (n - 1) * 5;
    for (let i = 0; i < n; i++) {
      g.fillStyle(Palette.flame, 1).fillCircle(start + i * 10, y, 3);
    }
  }

  private drawPattern(g: Phaser.GameObjects.Graphics, x: number, y: number, n: number): void {
    if (n === DIWALI_ROUNDS.match.shown) {
      g.lineStyle(3, Palette.berry, 1);
      g.strokeCircle(x, y, 14);
      g.fillStyle(INDIA_GREEN, 1).fillCircle(x, y, 4);
      return;
    }
    g.lineStyle(3, Palette.blue, 1);
    g.strokeRect(x - 12, y - 12, 24, 24);
  }

  private win(id: string): void {
    const { lines, sound } = services(this);
    sound.play(Tones.sparkle);
    lines.say(line(id));
    markState('villageGame', 'done');
    this.clearGame();
  }

  private clearGame(): void {
    this.gameLayer?.destroy(true);
    this.gameLayer = undefined;
  }

  private createFox(x: number, y: number): Phaser.GameObjects.Container {
    const c = this.add.container(x, y).setDepth(5).setName('diwali-fox');
    const g = this.add.graphics();
    g.fillStyle(SAFFRON, 1).fillEllipse(0, 4, 36, 28);
    g.fillStyle(Palette.cream, 1).fillEllipse(0, 8, 18, 14);
    g.fillStyle(SAFFRON, 1).fillTriangle(-10, -8, -2, -8, -14, -22).fillTriangle(10, -8, 2, -8, 14, -22);
    g.fillStyle(Palette.ink, 1).fillCircle(-6, 0, 2).fillCircle(6, 0, 2);
    c.add(g);
    return c;
  }

  private moveFox(tx: number, ty: number): void {
    if (!this.fox) return;
    this.tweens.killTweensOf(this.fox);
    this.tweens.add({ targets: this.fox, x: tx, y: ty, duration: 260, ease: 'Sine.easeOut' });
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
    markState('villageGame', 'none');
    this.scene.stop();
  }
}
