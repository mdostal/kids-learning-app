import Phaser from 'phaser';
import { line } from '../../../content';
import { CalmColoring } from '../../../core/activities/calm/coloring';
import { PAINT_COLORS, type PaintColor } from '../../../core/activities/calm/pages';
import { regionPoint } from '../../../core/activities/paint';
import { Palette } from '../../../core/palette';
import { Tones } from '../../../core/sound';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { screenAt } from '../../hiDpi';
import { Points } from '../letters/kit';
import { drawCrayon } from '../shapes';
import { drawShape, finishPicture, PAINT_HEX, savePicture } from './kit';
import { BUTTON, crayonAt, PAGE_AT, PAGE_NEXT, PAGE_PREV, PAGE_SIZE, pageToScreen } from './layout';

/**
 * Tap to color (CA-01): ten crayons in the tray, a picture book page on the
 * right. Pick a crayon, tap a part to fill it; the arrows turn the page. A
 * finished page goes to My pictures (on this device) and earns the star.
 */
export class CalmColoringView implements ActivityView {
  private readonly game: CalmColoring;
  private readonly points: Points;
  private readonly picture: Phaser.GameObjects.Graphics;
  private readonly crayons: Phaser.GameObjects.Graphics[] = [];

  constructor(private readonly s: ActivityScene) {
    // The panel's level counts from 0, the level table's rows from 1.
    this.game = new CalmColoring(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.setInstruction(line('calm.coloring.intro'));

    const paper = s.add.graphics();
    paper.fillStyle(Palette.white, 1).fillRoundedRect(PAGE_AT.x - 10, PAGE_AT.y - 10, PAGE_SIZE.w + 20, PAGE_SIZE.h + 20, 20);
    paper.lineStyle(4, Palette.snowShade, 1).strokeRoundedRect(PAGE_AT.x - 10, PAGE_AT.y - 10, PAGE_SIZE.w + 20, PAGE_SIZE.h + 20, 20);
    this.picture = s.add.graphics({ x: PAGE_AT.x, y: PAGE_AT.y });

    PAINT_COLORS.forEach((c, i) => {
      const at = crayonAt(i);
      const g = s.add.graphics({ x: at.x, y: at.y });
      drawCrayon(g, 0, 0, PAINT_HEX[c]);
      this.crayons.push(g);
      tapZone(s, at.x, at.y, BUTTON, BUTTON, () => this.pick(c)).setName(`crayon-${c}`);
    });
    this.arrow(PAGE_PREV.x, PAGE_PREV.y, -1);
    this.arrow(PAGE_NEXT.x, PAGE_NEXT.y, 1);

    tapZone(s, PAGE_AT.x + PAGE_SIZE.w / 2, PAGE_AT.y + PAGE_SIZE.h / 2, PAGE_SIZE.w, PAGE_SIZE.h, (p) => {
      const pt = screenAt(p);
      this.tap(pt.x, pt.y);
    }).setName('picture');
    this.drawPicture();
    this.markTarget();
  }

  intro(): string[] {
    return [line('calm.coloring.intro')];
  }

  /** A page-turn button: a round button with an arrow (a picture, no words). */
  private arrow(x: number, y: number, dir: 1 | -1): void {
    const g = this.s.add.graphics({ x, y });
    g.fillStyle(Palette.portal, 1).fillCircle(0, 0, BUTTON / 2);
    g.lineStyle(5, Palette.ink, 1).strokeCircle(0, 0, BUTTON / 2);
    g.fillStyle(Palette.white, 1);
    const pts = [-18, -22, 22, 0, -18, 22].map((v, i) => (i % 2 === 0 ? v * dir : v));
    g.fillTriangle(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5]);
    g.lineStyle(4, Palette.ink, 1).strokeTriangle(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5]);
    tapZone(this.s, x, y, BUTTON, BUTTON, () => this.turn(dir, g)).setName(dir === 1 ? 'page-next' : 'page-prev');
  }

  private drawPicture(): void {
    this.picture.clear();
    const fills = this.game.paint.fills;
    for (const r of this.game.page.regions) {
      const c = fills.get(r.id);
      drawShape(this.picture, r.shape, c ? PAINT_HEX[c] : Palette.white);
    }
    markState('page', this.game.page.id);
  }

  private markTarget(): void {
    if (!this.game.color) {
      const at = crayonAt(0);
      this.s.setTarget(at.x, at.y);
      return;
    }
    const blank = this.game.nextBlank;
    if (!blank) return this.s.clearTarget();
    const at = pageToScreen(regionPoint(blank));
    this.s.setTarget(at.x, at.y);
  }

  private pick(c: PaintColor): void {
    if (this.s.locked || !this.game.pick(c)) return;
    this.s.svc.sound.play(Tones.tap);
    markState('crayon', c);
    PAINT_COLORS.forEach((k, i) => {
      const on = k === c;
      this.s.tweens.add({ targets: this.crayons[i], y: crayonAt(i).y - (on ? 14 : 0), scale: on ? 1.15 : 1, duration: 140 });
    });
    this.markTarget();
  }

  private turn(dir: 1 | -1, button: Phaser.GameObjects.Graphics): void {
    if (this.s.locked) return;
    this.s.svc.sound.play(Tones.tap);
    this.s.pop(button);
    this.game.turn(dir);
    this.drawPicture();
    this.s.say(line('calm.coloring.page'));
    this.markTarget();
  }

  private tap(x: number, y: number): void {
    if (this.s.locked) return;
    if (!this.game.color) {
      // No crayon yet: point at the box (no hint ladder, nothing was wrong).
      this.s.say(line('calm.coloring.pick'));
      this.crayons.forEach((g) => this.s.pop(g));
      return;
    }
    const out = this.game.tapAt(x - PAGE_AT.x, y - PAGE_AT.y);
    if (out.verdict !== 'right') return;
    this.s.feedback(out, { say: line('calm.coloring.pick'), show: () => undefined });
    this.drawPicture();
    this.points.set(this.game.points);
    this.markTarget();
    if (!out.pageDone) return;
    this.s.locked = true;
    this.s.clearTarget();
    const about = { name: this.game.page.name };
    // The first finished page ends the game; a later one only says it was kept.
    if (out.done) void finishPicture(this.s, about, this.game.snapshot(), line('calm.coloring.done'));
    else void savePicture(this.s, about, this.game.snapshot(), () => (this.s.locked = false));
  }
}
