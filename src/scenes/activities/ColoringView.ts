import Phaser from 'phaser';
import { line } from '../../content';
import { CRAYONS, ColoringGame, regionPoint, type Crayon, type Shape } from '../../core/activities/coloring';
import { Palette } from '../../core/palette';
import { Tones } from '../../core/sound';
import type { ActivityScene, ActivityView } from './ActivityScene';
import { COLOR, drawCrayon } from './shapes';
import { tapZone } from './common';

const CRAYON_AT = CRAYONS.map((_, i) => ({ x: i < 4 ? 120 : 220, y: 310 + (i % 4) * 125 }));
// Ends left of the close button (x 1031+) so its whole tap area stays free.
const PICTURE = { x: 440, y: 190, w: 580, h: 560 };

/** The coloring page: pick a crayon, tap a part of the picture to fill it. */
export class ColoringView implements ActivityView {
  private readonly game: ColoringGame;
  private readonly picture: Phaser.GameObjects.Graphics;
  private readonly crayons: Phaser.GameObjects.Graphics[] = [];

  constructor(private readonly s: ActivityScene) {
    this.game = new ColoringGame(s.mode);
    const paper = s.add.graphics();
    paper.fillStyle(Palette.white, 1).fillRoundedRect(PICTURE.x, PICTURE.y, PICTURE.w, PICTURE.h, 20);
    paper.lineStyle(4, Palette.snowShade, 1).strokeRoundedRect(PICTURE.x, PICTURE.y, PICTURE.w, PICTURE.h, 20);
    this.picture = s.add.graphics();
    CRAYONS.forEach((c, i) => {
      const at = CRAYON_AT[i];
      const g = s.add.graphics({ x: at.x, y: at.y });
      drawCrayon(g, 0, 0, COLOR[c]);
      this.crayons.push(g);
      tapZone(s, at.x, at.y, 90, 110, () => this.pick(c)).setName(`crayon-${c}`);
    });
    tapZone(s, PICTURE.x + PICTURE.w / 2, PICTURE.y + PICTURE.h / 2, PICTURE.w, PICTURE.h, (p) => this.tap(p.x, p.y)).setName('picture');
    this.drawPicture();
    this.markTarget();
  }

  intro(): string[] {
    return [line('christmas.coloring.intro')];
  }

  private drawShape(g: Phaser.GameObjects.Graphics, s: Shape, fill: number): void {
    g.fillStyle(fill, 1);
    g.lineStyle(5, Palette.ink, 1);
    switch (s.kind) {
      case 'circle':
        g.fillCircle(s.cx, s.cy, s.r).strokeCircle(s.cx, s.cy, s.r);
        break;
      case 'rect':
        g.fillRect(s.x, s.y, s.w, s.h).strokeRect(s.x, s.y, s.w, s.h);
        break;
      case 'poly': {
        const pts = [];
        for (let i = 0; i < s.points.length; i += 2) pts.push(new Phaser.Math.Vector2(s.points[i], s.points[i + 1]));
        g.fillPoints(pts, true).strokePoints(pts, true);
        break;
      }
    }
  }

  private drawPicture(): void {
    this.picture.clear();
    for (const r of this.game.regions) {
      const c = this.game.fills.get(r.id);
      this.drawShape(this.picture, r.shape, c ? COLOR[c] : Palette.white);
    }
  }

  private markTarget(): void {
    if (!this.game.brush) {
      this.s.setTarget(CRAYON_AT[0].x, CRAYON_AT[0].y);
      return;
    }
    const blank = this.game.nextBlank;
    if (blank) {
      const p = regionPoint(blank);
      this.s.setTarget(p.x, p.y);
    }
  }

  private pick(c: Crayon): void {
    if (this.s.locked) return;
    this.game.pickColor(c);
    this.s.svc.sound.play(Tones.tap);
    this.crayons.forEach((g, i) => {
      const on = CRAYONS[i] === c;
      this.s.tweens.add({ targets: g, y: CRAYON_AT[i].y - (on ? 18 : 0), scale: on ? 1.15 : 1, duration: 140 });
    });
    this.markTarget();
  }

  private tap(x: number, y: number): void {
    if (this.s.locked) return;
    const out = this.game.tapAt(x, y);
    this.s.feedback(out, {
      say: line('christmas.coloring.hint'),
      show: () => CRAYON_AT.forEach((at, i) => i < 4 && this.s.glow(at.x, at.y, 56)),
    });
    if (out.verdict !== 'right') return;
    this.drawPicture();
    this.markTarget();
    if (out.done) this.s.finish(line('christmas.coloring.done'));
  }
}
