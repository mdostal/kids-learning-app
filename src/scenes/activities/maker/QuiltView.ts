import Phaser from 'phaser';
import { line } from '../../../content';
import { Quilt, QUILT_COLORS, QUILT_LEVELS, QUILT_MARKS, type QuiltColor } from '../../../core/activities/maker/quilt';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { Points } from '../letters/kit';
import { blockAt, K16_TARGET, QUILT_CARD, quiltGrid, quiltSquareAt, type QuiltGrid } from './layout';

const NAME: Readonly<Record<QuiltColor, string>> = {
  red: line('maker.pattern-quilt.color.red'),
  blue: line('maker.pattern-quilt.color.blue'),
  yellow: line('maker.pattern-quilt.color.yellow'),
  green: line('maker.pattern-quilt.color.green'),
};

export const QUILT_FILL: Readonly<Record<QuiltColor, number>> = {
  red: Palette.coral,
  blue: Palette.blue,
  yellow: Palette.sun,
  green: Palette.grass,
};

/** A quilt square: its color and its mark (color is never the only cue). */
export function drawQuiltSquare(g: Phaser.GameObjects.Graphics, x: number, y: number, size: number, color: QuiltColor | null): void {
  const h = size / 2;
  if (!color) {
    g.fillStyle(Palette.cream, 1).fillRoundedRect(x - h, y - h, size, size, 8);
    g.lineStyle(3, Palette.woodDark, 0.6).strokeRoundedRect(x - h, y - h, size, size, 8);
    return;
  }
  g.fillStyle(QUILT_FILL[color], 1).fillRoundedRect(x - h, y - h, size, size, 8);
  g.lineStyle(3, Palette.ink, 1).strokeRoundedRect(x - h, y - h, size, size, 8);
  const m = size * 0.3;
  g.lineStyle(Math.max(3, size / 16), Palette.ink, 0.8).fillStyle(Palette.ink, 0.8);
  switch (QUILT_MARKS[color]) {
    case 'dots':
      for (const [dx, dy] of [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]]) g.fillCircle(x + dx * m, y + dy * m, size / 14);
      break;
    case 'stripes':
      for (const d of [-m, 0, m]) g.lineBetween(x - h + 6, y + d, x + h - 6, y + d);
      break;
    case 'cross':
      g.lineBetween(x - m, y - m, x + m, y + m).lineBetween(x - m, y + m, x + m, y - m);
      break;
    case 'ring':
      g.strokeCircle(x, y, m);
      break;
  }
}

/**
 * BD-09 Pattern quilt. Pick a color swatch (each with its mark), then tap
 * squares. L1 free 4 x 4; L2 copies the card's row in every row; L3 is
 * 6 x 6 with a mirror line, each square painting its mirror too.
 */
export class QuiltView implements ActivityView {
  private readonly quilt: Quilt;
  private readonly grid: QuiltGrid;
  private readonly g: Phaser.GameObjects.Graphics;
  private readonly ring: Phaser.GameObjects.Graphics;
  private readonly points: Points;

  constructor(private readonly s: ActivityScene) {
    const level = QUILT_LEVELS[s.level];
    this.quilt = new Quilt(s.mode, s.rng, level);
    this.grid = quiltGrid(s.level, this.quilt.size);
    this.g = s.add.graphics().setDepth(1);
    this.ring = s.add.graphics().setDepth(32);
    this.points = new Points(s);
    if (this.quilt.row.length) this.drawCard();
    for (let i = 0; i < this.quilt.cells.length; i++) {
      const at = quiltSquareAt(this.grid, i);
      tapZone(s, at.x, at.y, this.grid.cell, this.grid.cell, () => this.paint(i)).setDepth(5).setName(`square-${i}`);
    }
    QUILT_COLORS.forEach((c, i) => {
      const at = blockAt(i);
      drawQuiltSquare(s.add.graphics().setDepth(30), at.x, at.y, 88, c);
      tapZone(s, at.x, at.y, K16_TARGET, K16_TARGET, () => this.pick(c)).setDepth(33).setName(`swatch-${c}`);
    });
    this.draw();
  }

  intro(): string[] {
    const rule = this.quilt.level.rule;
    return [line('maker.pattern-quilt.intro'), ...(rule === 'copy' ? [line('maker.pattern-quilt.copy')] : rule === 'mirror' ? [line('maker.pattern-quilt.mirror')] : [])];
  }

  private drawCard(): void {
    const g = this.s.add.graphics().setDepth(1);
    const n = this.quilt.row.length;
    const w = n * (QUILT_CARD.cell + QUILT_CARD.gap) - QUILT_CARD.gap;
    g.fillStyle(Palette.white, 1).fillRoundedRect(470 - w / 2 - 20, QUILT_CARD.y - QUILT_CARD.cell / 2 - 14, w + 40, QUILT_CARD.cell + 28, 16);
    g.lineStyle(5, Palette.woodDark, 1).strokeRoundedRect(470 - w / 2 - 20, QUILT_CARD.y - QUILT_CARD.cell / 2 - 14, w + 40, QUILT_CARD.cell + 28, 16);
    this.quilt.row.forEach((c, i) => drawQuiltSquare(g, 470 - w / 2 + QUILT_CARD.cell / 2 + i * (QUILT_CARD.cell + QUILT_CARD.gap), QUILT_CARD.y, QUILT_CARD.cell, c));
  }

  private draw(): void {
    const q = this.quilt;
    const g = this.g.clear();
    const span = q.size * this.grid.pitch - 24;
    g.fillStyle(Palette.woodDark, 1).fillRoundedRect(this.grid.left - 16, this.grid.top - 16, span + 32, span + 32, 20);
    q.cells.forEach((c, i) => {
      const at = quiltSquareAt(this.grid, i);
      drawQuiltSquare(g, at.x, at.y, this.grid.cell, c);
    });
    if (q.level.rule === 'mirror') {
      // The mirror line: a dashed gold line down the middle.
      const x = this.grid.left + span / 2;
      g.lineStyle(8, Palette.gold, 1);
      for (let y = this.grid.top - 10; y < this.grid.top + span + 10; y += 36) g.lineBetween(x, y, x, Math.min(y + 20, this.grid.top + span + 10));
    }
    const sel = blockAt(QUILT_COLORS.indexOf(q.color));
    this.ring.clear().lineStyle(8, Palette.ink, 1).strokeRoundedRect(sel.x - 54, sel.y - 54, 108, 108, 18);
    markState('quilt', `${q.color}:${q.filled}`);
    this.aim();
  }

  /** Where the e2e tests tap next: the right swatch (L2), then the next empty square. */
  private aim(): void {
    const q = this.quilt;
    if (q.done) return;
    const i = q.next;
    if (i < 0) return;
    const want = q.want(i);
    const at = want && want !== q.color ? blockAt(QUILT_COLORS.indexOf(want)) : quiltSquareAt(this.grid, i);
    this.s.setTarget(at.x, at.y);
  }

  private pick(c: QuiltColor): void {
    if (this.s.locked || this.quilt.done) return;
    this.quilt.pick(c);
    this.s.say(NAME[c]);
    this.draw();
  }

  private paint(i: number): void {
    const q = this.quilt;
    if (this.s.locked || q.done) return;
    const want = q.want(i);
    const out = q.paint(i);
    this.s.feedback(out, {
      say: line('maker.pattern-quilt.again'),
      show: () => {
        if (!want) return;
        const at = blockAt(QUILT_COLORS.indexOf(want));
        this.s.glow(at.x, at.y, 60);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(this.ring);
    this.points.set(q.points);
    this.draw();
    if (out.done) this.s.finish(line('maker.pattern-quilt.done'));
  }
}
