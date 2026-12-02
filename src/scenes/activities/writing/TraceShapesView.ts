import Phaser from 'phaser';
import { line } from '../../../content';
import { TraceShapes, type TraceItem } from '../../../core/activities/writing/tracing';
import type { ShapeName } from '../../../core/activities/writing/geometry';
import { Palette } from '../../../core/palette';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { becomesLine, sayThenRun, shapeLine, TraceRunner } from './kit';

/**
 * Trace shapes (WR-02): trace a circle, cross, square or triangle; the
 * finished shape turns into something (a sun, a twinkle, a present, a
 * sailboat). At the top level the child then draws it again with no model.
 */
export class TraceShapesView implements ActivityView {
  private readonly runner: TraceRunner;
  private shows: Phaser.GameObjects.GameObject[] = [];

  constructor(private readonly s: ActivityScene) {
    const a = new TraceShapes(s.mode, s.rng, s.level + 1);
    s.setInstruction(line('writing.trace-shapes.intro'));
    this.runner = new TraceRunner(s, a, {
      lead: false,
      doneLine: line('writing.trace-shapes.done'),
      itemLines: (item) => (item.kind === 'free' ? [line('writing.trace-shapes.again-draw')] : [shapeLine(item.label)]),
      itemDone: (item, next) => this.transform(item, next),
      decorate: () => {
        for (const o of this.shows) o.destroy();
        this.shows = [];
      },
    });
    this.runner.begin();
  }

  intro(): string[] {
    return [line('writing.trace-shapes.intro'), shapeLine(this.runner.a.items[0].label)];
  }

  /** The traced shape becomes its thing, which pops in where the shape was. */
  private transform(item: TraceItem, next: () => void): void {
    const s = this.s;
    const size = (this.runner.a as TraceShapes).config.size;
    const g = s.add.graphics().setDepth(9);
    g.setPosition(item.at.x, item.at.y);
    drawBecomes(g, item.label as ShapeName, size);
    g.setScale(0.2);
    this.shows.push(g);
    s.tweens.add({ targets: g, scale: 1, duration: 450, ease: 'Back.easeOut' });
    s.time.delayedCall(250, () => this.runner.clearPage());
    sayThenRun(s, [item.kind === 'free' ? line('writing.trace.free.yes') : becomesLine(item.label)], next);
  }
}

/** What a shape turns into, drawn around (0, 0) at about the shape's size. */
export function drawBecomes(g: Phaser.GameObjects.Graphics, shape: ShapeName, size: number): void {
  const r = size / 2;
  g.lineStyle(6, Palette.ink, 1);
  switch (shape) {
    case 'circle': {
      // A sun: rays around a round face.
      g.lineStyle(14, Palette.sunDark, 1);
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        g.lineBetween(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82, Math.cos(a) * r * 1.1, Math.sin(a) * r * 1.1);
      }
      g.lineStyle(6, Palette.ink, 1).fillStyle(Palette.sun, 1).fillCircle(0, 0, r * 0.7).strokeCircle(0, 0, r * 0.7);
      face(g, r * 0.7);
      break;
    }
    case 'cross': {
      // A twinkle: a four-pointed star.
      const pts: Phaser.Math.Vector2[] = [];
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2 - Math.PI / 2;
        const d = k % 2 === 0 ? r : r * 0.28;
        pts.push(new Phaser.Math.Vector2(Math.cos(a) * d, Math.sin(a) * d));
      }
      g.fillStyle(Palette.gold, 1).fillPoints(pts, true).strokePoints(pts, true);
      g.fillStyle(Palette.star, 1).fillCircle(0, 0, r * 0.14);
      break;
    }
    case 'square': {
      // A present: a box with a ribbon and a bow.
      const h = r * 0.85;
      g.fillStyle(Palette.coral, 1).fillRect(-h, -h, h * 2, h * 2).strokeRect(-h, -h, h * 2, h * 2);
      g.fillStyle(Palette.sun, 1).fillRect(-h * 0.15, -h, h * 0.3, h * 2).fillRect(-h, -h * 0.15, h * 2, h * 0.3);
      g.fillStyle(Palette.sun, 1).fillEllipse(-h * 0.3, -h - 18, h * 0.55, 34).fillEllipse(h * 0.3, -h - 18, h * 0.55, 34);
      g.strokeEllipse(-h * 0.3, -h - 18, h * 0.55, 34).strokeEllipse(h * 0.3, -h - 18, h * 0.55, 34);
      break;
    }
    case 'triangle': {
      // A sailboat: the triangle is the sail, on a little boat on a wave.
      const sail = [new Phaser.Math.Vector2(0, -r), new Phaser.Math.Vector2(r * 0.8, r * 0.45), new Phaser.Math.Vector2(-r * 0.8, r * 0.45)];
      g.fillStyle(Palette.white, 1).fillPoints(sail, true).strokePoints(sail, true);
      const hull = [new Phaser.Math.Vector2(-r, r * 0.55), new Phaser.Math.Vector2(r, r * 0.55), new Phaser.Math.Vector2(r * 0.7, r * 0.9), new Phaser.Math.Vector2(-r * 0.7, r * 0.9)];
      g.fillStyle(Palette.wood, 1).fillPoints(hull, true).strokePoints(hull, true);
      g.lineStyle(10, Palette.blue, 1);
      for (let x = -r * 1.1; x < r * 1.1; x += r * 0.4) g.lineBetween(x, r * 1.02, x + r * 0.2, r * 0.96);
      break;
    }
  }
}

/** Two eyes and a smile (the sun). */
function face(g: Phaser.GameObjects.Graphics, r: number): void {
  g.fillStyle(Palette.ink, 1).fillCircle(-r * 0.32, -r * 0.15, r * 0.1).fillCircle(r * 0.32, -r * 0.15, r * 0.1);
  g.lineStyle(6, Palette.ink, 1).beginPath().arc(0, r * 0.05, r * 0.42, 0.25 * Math.PI, 0.75 * Math.PI).strokePath();
  g.fillStyle(Palette.cheek, 1).fillCircle(-r * 0.55, r * 0.15, r * 0.1).fillCircle(r * 0.55, r * 0.15, r * 0.1);
}
