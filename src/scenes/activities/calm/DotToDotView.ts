import Phaser from 'phaser';
import { line } from '../../../content';
import { dotLabel, DotToDot } from '../../../core/activities/calm/dots';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { numberStyle, tapZone } from '../common';
import { drawLetter } from '../letters/draw';
import { nameLine, Points, sayThenRun } from '../letters/kit';
import { numberLine } from '../numbers/kit';
import { drawPoly, PAINT_HEX } from './kit';
import { dotToScreen } from './layout';

/**
 * Dot to dot (CA-04): tap the dots in order (1, 2, 3; 2, 4, 6; or a, b, c)
 * and each one is said aloud as it joins. The last dot closes the outline
 * and the picture colors itself in. Numerals and letters are what the child
 * is learning, so they are drawn on the dots; nothing spoken is written.
 */
export class DotToDotView implements ActivityView {
  private readonly game: DotToDot;
  private readonly points: Points;
  private readonly fill: Phaser.GameObjects.Graphics;
  private readonly lines: Phaser.GameObjects.Graphics;
  private things: Phaser.GameObjects.GameObject[] = [];
  private dots: Phaser.GameObjects.Graphics[] = [];

  constructor(private readonly s: ActivityScene) {
    // The panel's level counts from 0, the level table's rows from 1.
    this.game = new DotToDot(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.setInstruction(line('calm.dot-to-dot.intro'));
    this.fill = s.add.graphics();
    this.lines = s.add.graphics();
    this.build();
  }

  intro(): string[] {
    return [this.labelsLine() ?? line('calm.dot-to-dot.intro')];
  }

  /** The line that says how this round's dots count, when they are not plain ones. */
  private labelsLine(): string | undefined {
    const labels = this.game.current?.labels;
    if (labels === 'twos') return line('calm.dot-to-dot.twos');
    if (labels === 'letters') return line('calm.dot-to-dot.letters');
    return undefined;
  }

  private get r(): number {
    return this.game.config.target / 2;
  }

  private build(): void {
    const s = this.s;
    for (const t of this.things) t.destroy();
    this.things = [];
    this.dots = [];
    this.fill.clear();
    this.lines.clear();
    const round = this.game.current;
    if (!round) return;
    const r = this.r;
    round.dots.forEach((d, i) => {
      const at = dotToScreen(d);
      const g = s.add.graphics({ x: at.x, y: at.y }).setDepth(4);
      this.dots.push(g);
      const label = dotLabel(round.labels, i);
      let text: Phaser.GameObjects.GameObject | null = null;
      // Letters are drawn on the disc (drawDots); numerals are text on top.
      if (round.labels !== 'letters') text = s.add.text(at.x, at.y, label, numberStyle(Math.round(r * (label.length > 1 ? 0.8 : 0.95)))).setOrigin(0.5).setDepth(5);
      const z = tapZone(s, at.x, at.y, r * 2, r * 2, () => this.tap(i)).setName(`dot-${i}`);
      this.things.push(g, z);
      if (text) this.things.push(text);
    });
    this.drawDots();
    markState('dots', `${round.picture.id}:${round.labels}:${round.dots.length}`);
    this.markTarget();
  }

  /** Each dot's disc: joined ones filled, the rest white. The label sits on top. */
  private drawDots(): void {
    const round = this.game.current;
    if (!round) return;
    const r = this.r;
    this.dots.forEach((g, i) => {
      const joined = i < this.game.joined;
      g.clear();
      g.fillStyle(joined ? Palette.sun : Palette.white, 1).fillCircle(0, 0, r);
      g.lineStyle(5, Palette.ink, 1).strokeCircle(0, 0, r);
      if (round.labels === 'letters') drawLetter(g, dotLabel(round.labels, i), 0, 0, (r * 0.95) / 70);
    });
  }

  private drawLines(): void {
    const round = this.game.current;
    if (!round) return;
    const g = this.lines.clear();
    g.lineStyle(8, Palette.ink, 1);
    for (let i = 1; i < this.game.joined; i++) {
      const a = dotToScreen(round.dots[i - 1]);
      const b = dotToScreen(round.dots[i]);
      g.lineBetween(a.x, a.y, b.x, b.y);
    }
  }

  private markTarget(): void {
    const round = this.game.current;
    if (!round || this.game.pictureDone) return this.s.clearTarget();
    const at = dotToScreen(round.dots[this.game.next]);
    this.s.setTarget(at.x, at.y);
  }

  private tap(i: number): void {
    if (this.s.locked) return;
    const round = this.game.current;
    if (!round) return;
    const next = this.game.next;
    const out = this.game.tap(i);
    this.s.feedback(out, {
      say: line('calm.dot-to-dot.again'),
      show: () => {
        const at = dotToScreen(round.dots[next]);
        this.s.glow(at.x, at.y, this.r + 10);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(this.dots[i]);
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.drawDots();
    this.drawLines();
    this.s.pop(this.dots[i]);
    const label = dotLabel(round.labels, i);
    const said = round.labels === 'letters' ? nameLine(label) : numberLine(Number(label));
    this.markTarget();
    if (!this.game.pictureDone) {
      this.s.say(said);
      return;
    }
    this.colorIn();
    this.s.locked = true;
    if (out.done) {
      this.s.say(said);
      this.s.finish(line('calm.dot-to-dot.done'));
      return;
    }
    sayThenRun(this.s, [said, line('calm.dot-to-dot.next')], () => {
      this.game.nextRound();
      this.s.locked = false;
      this.build();
      const intro = this.labelsLine();
      if (intro) this.s.instruct(intro);
    });
  }

  /** The outline closes and fills with the picture's color. */
  private colorIn(): void {
    const round = this.game.current;
    if (!round) return;
    const at = dotToScreen({ x: 0, y: 0 });
    const g = this.fill.clear();
    g.fillStyle(PAINT_HEX[round.picture.color], 1);
    g.lineStyle(8, Palette.ink, 1);
    const flat = round.dots.flatMap((d) => [d.x, d.y]);
    drawPoly(g, flat, true, at.x, at.y);
    g.setAlpha(0);
    this.s.tweens.add({ targets: g, alpha: 1, duration: 500 });
    this.lines.clear();
    markState('pictureDone', round.picture.id);
  }
}
