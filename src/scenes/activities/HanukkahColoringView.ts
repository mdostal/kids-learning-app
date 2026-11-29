import Phaser from 'phaser';
import { Coloring, CRAYONS, type Crayon } from '../../core/hanukkah/coloring';
import { Palette } from '../../core/palette';
import { line } from '../../content';
import { markState } from '../../services';
import type { ActivityScene, ActivityView } from './ActivityScene';
import { CRAYON_SIZE, crayonAt, PAGE_ORIGIN } from './layout';

/**
 * A coloring page (rules: src/core/hanukkah/coloring.ts): pick a crayon on
 * the right, tap a part of the picture to fill it. Easy is a dreidel and a
 * coin; Hard is a menorah. Done once every part has a color; coloring can go
 * on after the star.
 */
export class HanukkahColoringView implements ActivityView {
  private readonly rules: Coloring;
  private readonly page: Phaser.GameObjects.Graphics;
  private readonly crayons = new Map<Crayon, Phaser.GameObjects.Container>();

  constructor(private readonly host: ActivityScene) {
    const scene = host;
    this.rules = new Coloring(host.mode);
    const { width, height } = this.rules.page;

    // The paper, a bit bigger than the picture; tapping it anywhere colors (or hints).
    const paper = scene.add.graphics();
    paper.fillStyle(Palette.white, 1).fillRoundedRect(PAGE_ORIGIN.x - 20, PAGE_ORIGIN.y - 20, width + 40, height + 40, 20);
    paper.lineStyle(4, Palette.ink, 0.3).strokeRoundedRect(PAGE_ORIGIN.x - 20, PAGE_ORIGIN.y - 20, width + 40, height + 40, 20);
    this.page = scene.add.graphics();
    scene.add
      .zone(PAGE_ORIGIN.x - 20, PAGE_ORIGIN.y - 20, width + 40, height + 40)
      .setOrigin(0)
      .setName('coloring-page')
      .setInteractive({ useHandCursor: true })
      .on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => this.tap(p.worldX - PAGE_ORIGIN.x, p.worldY - PAGE_ORIGIN.y));

    for (const c of CRAYONS) this.crayons.set(c, this.crayon(c));

    this.draw();
  }

  /** The view talks in steps (start), so the panel has no intro of its own to say. */
  intro(): string[] {
    return [];
  }

  start(): void {
    this.host.instruct(line('hanukkah.coloring.start'));
  }

  /** A crayon lying on its side, in its color; the picked one sticks out to the left. */
  private crayon(c: Crayon): Phaser.GameObjects.Container {
    const { width: w, height: h } = CRAYON_SIZE;
    const g = this.host.add.graphics();
    g.fillStyle(Palette[c], 1).lineStyle(5, Palette.ink, 1);
    g.fillRoundedRect(-w / 2 + 30, -h / 2, w - 30, h, 8).strokeRoundedRect(-w / 2 + 30, -h / 2, w - 30, h, 8);
    g.fillTriangle(-w / 2, 0, -w / 2 + 32, -h / 2 + 6, -w / 2 + 32, h / 2 - 6).strokeTriangle(-w / 2, 0, -w / 2 + 32, -h / 2 + 6, -w / 2 + 32, h / 2 - 6);
    g.fillStyle(Palette.white, 1).fillRect(-6, -h / 2 + 3, 40, h - 6);
    const at = crayonAt(c);
    const crayon = this.host.add.container(at.x, at.y, [g]).setSize(w, h).setName(`crayon-${c}`).setInteractive({ useHandCursor: true });
    crayon.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
      this.rules.pick(c);
      this.host.svc.sound.play([{ freq: 520 + CRAYONS.indexOf(c) * 60, ms: 70 }]);
      this.draw();
    });
    return crayon;
  }

  private tap(x: number, y: number): void {
    const fb = this.host.react(this.rules.tap([x, y]), () => line('hanukkah.coloring.hint.tap-picture'));
    this.draw();
    if (fb.kind === 'done') this.host.finish(line('hanukkah.coloring.done'));
  }

  /** Nothing moves on its own here. */

  private draw(): void {
    const g = this.page.clear();
    for (const region of this.rules.page.regions) {
      const fill = this.rules.fills.get(region.id);
      const pts = region.points.map(([x, y]) => new Phaser.Math.Vector2(PAGE_ORIGIN.x + x, PAGE_ORIGIN.y + y));
      g.fillStyle(fill ? Palette[fill] : Palette.white, 1).fillPoints(pts, true);
      g.lineStyle(6, Palette.ink, 1).strokePoints(pts, true);
    }
    for (const [c, crayon] of this.crayons) {
      crayon.setX(crayonAt(c).x - (c === this.rules.crayon ? 30 : 0));
    }
    markState('coloring', `${this.rules.crayon}|${this.rules.fills.size}/${this.rules.page.regions.length}`);
  }
}
