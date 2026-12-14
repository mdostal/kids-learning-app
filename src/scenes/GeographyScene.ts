import Phaser from 'phaser';
import { line } from '../content';
import { GEO, geoDots } from '../core/geography';
import { culturalTownById, type CulturalTravelMode } from '../core/lantern/culturalTowns';
import { GAME_HEIGHT, GAME_WIDTH } from '../core/layout';
import { Palette } from '../core/palette';
import { SceneKey } from '../core/worlds';
import { Tones } from '../core/sound';
import { markState, services } from '../services';
import { Tex } from './textures';

/**
 * The real-world map, opened from the picture map's globe. Our play world is
 * made up; this page shows where each real country is. Tapping a country
 * lights it and the guide says where it is. No words on screen.
 */
export class GeographyScene extends Phaser.Scene {
  private pressed?: Phaser.GameObjects.GameObject;
  private lit?: Phaser.GameObjects.Arc;
  private visitBtn?: Phaser.GameObjects.Container;

  constructor() {
    super(SceneKey.Geo);
  }

  create(): void {
    const { lines, sound } = services(this);
    if (this.scene.isActive(SceneKey.Map)) this.scene.pause(SceneKey.Map);

    this.pressed = undefined;
    const letGo = (): void => {
      this.pressed = undefined;
    };
    this.input.on(Phaser.Input.Events.POINTER_UP, letGo);
    this.input.on(Phaser.Input.Events.POINTER_UP_OUTSIDE, letGo);

    const shade = this.add.rectangle(0, 0, GAME_WIDTH, GAME_HEIGHT, Palette.ink, 0.45).setOrigin(0).setInteractive();
    this.onTap(shade, () => this.close());

    const { x, y, width, height } = GEO.page;
    const left = x - width / 2;
    const top = y - height / 2;
    const g = this.add.graphics();
    g.fillStyle(Palette.wood, 1).fillRoundedRect(left - 14, top - 14, width + 28, height + 28, 40);
    g.fillStyle(Palette.sky, 1).fillRoundedRect(left, top, width, height, 30);
    // Soft land shapes, our own, not a copied coastline. The dots carry the real places.
    g.fillStyle(Palette.grassLight, 1);
    g.fillEllipse(left + 220, top + 340, 200, 280);
    g.fillEllipse(left + 250, top + 520, 120, 160);
    g.fillEllipse(left + 520, top + 280, 160, 200);
    g.fillEllipse(left + 560, top + 460, 140, 200);
    g.fillEllipse(left + 820, top + 300, 280, 220);
    this.add.zone(x, y, width, height).setInteractive();

    for (const dot of geoDots()) {
      const disc = this.add.circle(dot.x, dot.y, GEO.r, Palette.cream).setName(`geo-${dot.id}`).setInteractive({ useHandCursor: true });
      this.add.circle(dot.x, dot.y, 14, Palette.berry);
      this.onTap(disc, () => {
        sound.play(Tones.tap);
        this.lit?.destroy();
        this.lit = this.add.circle(dot.x, dot.y, GEO.r + 8, Palette.gold, 0.55).setName('geo-lit');
        disc.setDepth(1);
        lines.say(line(dot.line));
        markState('geoPlace', dot.id);
        this.showVisit(dot.village);
      });
    }

    const close = this.add.image(GEO.close.x, GEO.close.y, Tex.Close).setName('geo-close').setInteractive({ useHandCursor: true });
    this.onTap(close, () => this.close());

    lines.say(line('guide.geo.open'));
    markState('geo', '1');
    markState('geoPlace', 'none');
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => markState('geo', '0'));
  }

  private showVisit(village: string | null): void {
    this.visitBtn?.destroy();
    this.visitBtn = undefined;
    const town = culturalTownById(village);
    if (!town) return;
    const target = town.sceneKey;
    const { x, y, r } = GEO.visit;
    const c = this.add.container(x, y).setDepth(3).setName('geo-visit');
    const halo = this.add.circle(0, 0, r + 6, town.themeColor, 0.35);
    const bg = this.add.circle(0, 0, r, Palette.gold).setStrokeStyle(5, Palette.ink).setInteractive({ useHandCursor: true });
    const icon = this.add.graphics();
    icon.fillStyle(Palette.white, 1).fillRoundedRect(-14, -18, 28, 36, { tl: 14, tr: 14, bl: 2, br: 2 });
    icon.fillStyle(Palette.wood, 1).fillCircle(6, 2, 3);
    const badge = this.drawTravelBadge(town.mode, town.themeColor, r);
    c.add([halo, bg, icon, badge]);
    this.onTap(bg, () => {
      if (this.scene.isActive(target)) return;
      this.scene.launch(target);
      this.scene.bringToTop(SceneKey.Ui);
    });
    this.visitBtn = c;
  }

  /** Word-free badge on the visit portal indicating how the outer-ring town is reached (walk/sail/bridge). */
  private drawTravelBadge(mode: CulturalTravelMode, color: number, r: number): Phaser.GameObjects.Graphics {
    const g = this.add.graphics();
    const bx = r - 6;
    const by = -r + 6;
    g.fillStyle(color, 1).fillCircle(bx, by, 14);
    g.lineStyle(2.5, Palette.ink, 1).strokeCircle(bx, by, 14);
    g.fillStyle(Palette.white, 1);
    if (mode === 'sail') {
      g.fillTriangle(bx - 4, by + 4, bx + 6, by + 4, bx, by - 7);
      g.fillRoundedRect(bx - 7, by + 5, 14, 3, 1);
    } else if (mode === 'bridge') {
      g.fillRect(bx - 7, by - 2, 14, 3);
      g.fillRect(bx - 6, by + 1, 3, 5);
      g.fillRect(bx + 3, by + 1, 3, 5);
    } else {
      g.fillCircle(bx - 3, by - 2, 3);
      g.fillCircle(bx + 3, by + 3, 3);
    }
    return g;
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
    if (this.scene.isPaused(SceneKey.Map)) this.scene.resume(SceneKey.Map);
    markState('geo', '0');
    this.scene.stop();
  }
}
