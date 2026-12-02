import Phaser from 'phaser';
import { line } from '../../../content';
import { WarmUpLines } from '../../../core/activities/writing/warmup';
import { resample, type Point } from '../../../core/activities/writing/trace';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { addPicture, Points } from '../letters/kit';
import { drawLine, INK, PenInput } from './kit';

/**
 * Warm-up lines (WR-01): help the ladybug home. The child puts a finger on
 * the ladybug (on the green dot) and pulls it along the path, which fills
 * with color behind it. Leaving the path never fails: the bug waits.
 */
export class WarmUpLinesView implements ActivityView {
  private readonly a: WarmUpLines;
  private readonly points: Points;
  private readonly road: Phaser.GameObjects.Graphics;
  private readonly fill: Phaser.GameObjects.Graphics;
  private bug!: Phaser.GameObjects.Image;
  private home!: Phaser.GameObjects.Image;
  private readonly input: PenInput;

  constructor(private readonly s: ActivityScene) {
    this.a = new WarmUpLines(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.setInstruction(line('writing.warm-up-lines.intro'));
    this.road = s.add.graphics().setDepth(2);
    this.fill = s.add.graphics().setDepth(3);
    this.input = new PenInput(s, {
      start: (p) => this.down(p),
      move: (p) => this.move(p),
      end: () => this.a.up(),
      cancel: () => this.a.up(),
    });
    this.build();
  }

  intro(): string[] {
    return [line('writing.warm-up-lines.intro')];
  }

  private build(): void {
    const s = this.s;
    const path = this.a.path;
    const width = this.a.config.corridor * 2;
    const g = this.road.clear();
    // The road: a soft edge, then the path itself, wide enough for the level's corridor.
    drawLine(g, path, width + 10, Palette.grassDark);
    drawLine(g, path, width, Palette.cream);
    // Little dashes down the middle show the way.
    for (const p of resample(path, Math.max(8, Math.round(this.a.follower.length / 40))))
      g.fillStyle(Palette.earth, 1).fillCircle(p.x, p.y, 4);
    const start = path[0];
    g.fillStyle(Palette.grass, 1).lineStyle(5, Palette.ink, 1).fillCircle(start.x, start.y, INK.dot + 10).strokeCircle(start.x, start.y, INK.dot + 10);
    this.home?.destroy();
    this.bug?.destroy();
    const end = this.a.home;
    this.home = addPicture(s, Tex.BugHome, end.x, end.y - 30, 150, 150).setDepth(4);
    const size = Math.max(96, this.a.config.target);
    this.bug = addPicture(s, Tex.Ladybug, start.x, start.y, size, size).setDepth(8);
    this.fill.clear();
    this.markTarget();
    markState('trace', path.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(';'));
    markState('item', `trace:${this.a.names[this.a.round]}`);
  }

  private markTarget(): void {
    const b = this.a.bug;
    this.s.setTarget(b.x, b.y);
  }

  private down(p: Point): void {
    const out = this.a.down(p);
    this.s.feedback(out, {
      say: line('writing.warm-up-lines.again'),
      show: () => {
        const b = this.a.bug;
        this.s.glow(b.x, b.y, INK.dot * 2.2);
      },
    });
  }

  private move(p: Point): void {
    const before = this.a.follower.progress;
    const out = this.a.move(p);
    if (this.a.follower.progress !== before) this.drawFill();
    if (out.verdict !== 'right') return;
    this.s.feedback(out, { say: '', show: () => {} });
    this.points.set(this.a.points);
    this.s.locked = true;
    this.s.clearTarget();
    markState('trace', '');
    this.input.reset();
    const end = this.a.home;
    this.s.tweens.add({ targets: this.bug, x: end.x, y: end.y - 40, scale: this.bug.scale * 0.8, duration: 400, ease: 'Sine.easeOut' });
    this.s.pop(this.home);
    if (out.done) return this.s.finish(line('writing.warm-up-lines.done'));
    this.s.praise();
    this.s.time.delayedCall(1500, () => {
      this.a.nextPath();
      this.s.locked = false;
      this.build();
    });
  }

  /** Color fills the path up to the ladybug, and the ladybug sits at the front, facing the way. */
  private drawFill(): void {
    const path = this.a.path;
    const reached = this.a.follower.progress;
    const shown: Point[] = [path[0]];
    let d = 0;
    for (let i = 1; i < path.length; i++) {
      const seg = Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y);
      if (d + seg <= reached) shown.push(path[i]);
      else {
        const t = (reached - d) / seg;
        shown.push({ x: path[i - 1].x + (path[i].x - path[i - 1].x) * t, y: path[i - 1].y + (path[i].y - path[i - 1].y) * t });
        break;
      }
      d += seg;
    }
    drawLine(this.fill.clear(), shown, this.a.config.corridor * 1.1, Palette.coral, 0.85);
    const b = this.a.bug;
    const prev = shown[Math.max(0, shown.length - 2)];
    this.bug.setPosition(b.x, b.y);
    if (prev && (prev.x !== b.x || prev.y !== b.y)) this.bug.setRotation(Math.atan2(b.y - prev.y, b.x - prev.x) + Math.PI / 2);
    this.markTarget();
  }
}
