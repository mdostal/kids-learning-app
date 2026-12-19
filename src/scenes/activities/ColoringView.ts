import Phaser from 'phaser';
import { line } from '../../content';
import { COLORING_PAGES, ColoringGame, regionPoint, type Crayon, type Shape } from '../../core/activities/coloring';
import { Palette } from '../../core/palette';
import { Tones } from '../../core/sound';
import type { ActivityScene, ActivityView } from './ActivityScene';
import { COLOR, drawCrayon } from './shapes';
import { tapZone } from './common';
import { screenAt } from '../hiDpi';
import { ACTIVITY_AREA } from '../../core/layout';

const crayonAt = (i: number) => ({ x: i < 4 ? 120 : 220, y: 310 + (i % 4) * 125 });
type PageWorld = keyof typeof COLORING_PAGES;

/** What the guide says on each world's page. */
const LINES: Record<PageWorld, { intro: string; hint: string; done: string }> = {
  christmas: {
    intro: line('christmas.coloring.intro'),
    hint: line('christmas.coloring.hint'),
    done: line('christmas.coloring.done'),
  },
  kwanzaa: {
    intro: line('kwanzaa.coloring.intro'),
    hint: line('kwanzaa.coloring.hint'),
    done: line('kwanzaa.coloring.done'),
  },
};
// The picture is drawn in page coordinates (src/core/activities/coloring.ts) on a 580 x 560 sheet at 440, 190,
// with shapes up to its edges (the star's tip is its top).
const SHEET = { x: 440, y: 190, w: 580, h: 560 };
// On screen the paper starts below the button bar (ACTIVITY_AREA.top) so it never covers the Play mode button, and ends
// left of the close button (x 1031+); the sheet is scaled down to fit inside it with a margin (layout sweep, t-016).
const PAPER_TOP = ACTIVITY_AREA.top + 10;
const PAPER_BOTTOM = SHEET.y + SHEET.h;
const MARGIN = 14;
const FIT = (PAPER_BOTTOM - PAPER_TOP - 2 * MARGIN) / SHEET.h;
const PICTURE = { x: SHEET.x + (SHEET.w * (1 - FIT)) / 2 - MARGIN, y: PAPER_TOP, w: SHEET.w * FIT + 2 * MARGIN, h: PAPER_BOTTOM - PAPER_TOP };
/** A page point on the screen, and a screen point back on the page. */
const toScreen = (x: number, y: number) => ({ x: PICTURE.x + MARGIN + (x - SHEET.x) * FIT, y: PICTURE.y + MARGIN + (y - SHEET.y) * FIT });
const toPage = (x: number, y: number) => ({ x: SHEET.x + (x - PICTURE.x - MARGIN) / FIT, y: SHEET.y + (y - PICTURE.y - MARGIN) / FIT });

/** The coloring page: pick a crayon, tap a part of the picture to fill it. */
export class ColoringView implements ActivityView {
  private readonly game: ColoringGame;
  private readonly picture: Phaser.GameObjects.Graphics;
  private readonly crayons: Phaser.GameObjects.Graphics[] = [];
  private readonly lines: (typeof LINES)[PageWorld];
  private readonly crayonAt: { x: number; y: number }[];

  constructor(private readonly s: ActivityScene) {
    const world: PageWorld = s.launch.worldId in COLORING_PAGES ? (s.launch.worldId as PageWorld) : 'christmas';
    this.lines = LINES[world];
    this.game = new ColoringGame(s.mode, COLORING_PAGES[world]);
    this.crayonAt = this.game.crayons.map((_, i) => crayonAt(i));
    const paper = s.add.graphics();
    paper.fillStyle(Palette.white, 1).fillRoundedRect(PICTURE.x, PICTURE.y, PICTURE.w, PICTURE.h, 20);
    paper.lineStyle(4, Palette.snowShade, 1).strokeRoundedRect(PICTURE.x, PICTURE.y, PICTURE.w, PICTURE.h, 20);
    const at = toScreen(0, 0);
    this.picture = s.add.graphics({ x: at.x, y: at.y }).setScale(FIT);
    this.game.crayons.forEach((c, i) => {
      const at = this.crayonAt[i];
      const g = s.add.graphics({ x: at.x, y: at.y });
      drawCrayon(g, 0, 0, COLOR[c]);
      this.crayons.push(g);
      tapZone(s, at.x, at.y, 90, 110, () => this.pick(c)).setName(`crayon-${c}`);
    });
    tapZone(s, PICTURE.x + PICTURE.w / 2, PICTURE.y + PICTURE.h / 2, PICTURE.w, PICTURE.h, (p) => {
      const pt = screenAt(p);
      const page = toPage(pt.x, pt.y);
      this.tap(page.x, page.y);
    }).setName('picture');
    this.drawPicture();
    this.markTarget();
  }

  intro(): string[] {
    return [this.lines.intro];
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
      this.s.setTarget(this.crayonAt[0].x, this.crayonAt[0].y);
      return;
    }
    const blank = this.game.nextBlank;
    if (blank) {
      const pt = regionPoint(blank);
      const p = toScreen(pt.x, pt.y);
      this.s.setTarget(p.x, p.y);
    }
  }

  private pick(c: Crayon): void {
    if (this.s.locked) return;
    this.game.pickColor(c);
    this.s.svc.sound.play(Tones.tap);
    this.crayons.forEach((g, i) => {
      const on = this.game.crayons[i] === c;
      this.s.tweens.add({ targets: g, y: this.crayonAt[i].y - (on ? 18 : 0), scale: on ? 1.15 : 1, duration: 140 });
    });
    this.markTarget();
  }

  private tap(x: number, y: number): void {
    if (this.s.locked) return;
    const out = this.game.tapAt(x, y);
    this.s.feedback(out, {
      say: this.lines.hint,
      show: () => this.crayonAt.forEach((at, i) => i < 4 && this.s.glow(at.x, at.y, 56)),
    });
    if (out.verdict !== 'right') return;
    this.drawPicture();
    this.markTarget();
    if (out.done) this.s.finish(this.lines.done);
  }
}
