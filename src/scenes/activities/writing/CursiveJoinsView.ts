import Phaser from 'phaser';
import { line } from '../../../content';
import { BANNER_Y } from '../../../core/activities/writing/geometry';
import { CursiveJoins, type TraceItem } from '../../../core/activities/writing/tracing';
import { Palette } from '../../../core/palette';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { nameLine } from '../letters/kit';
import { BANNER_ROW, TraceRunner } from './kit';

/** Segment colors along the caterpillar. */
const SEGMENTS = [Palette.grass, Palette.sun, Palette.grassLight, Palette.portal];
const R = 30;
const STEP = 52;

/**
 * Cursive joins (WR-17): Nubbin says a word and its letters; the child traces
 * it in joined cursive, one line from the first letter's swing up to the
 * last letter's exit, then any dots and crosses. Each word grows the
 * caterpillar along the top by one segment per letter. L1 two letters joined
 * on the baseline (in, it); L2 joins from the middle line (on, ow, we); L3
 * three-letter words, traced, then written once with no model.
 */
export class CursiveJoinsView implements ActivityView {
  private readonly a: CursiveJoins;
  private readonly runner: TraceRunner;
  private readonly bug: Phaser.GameObjects.Graphics;
  /** Segments drawn so far. */
  private grown = 0;

  constructor(private readonly s: ActivityScene) {
    this.a = new CursiveJoins(s.mode, s.rng, s.level + 1);
    s.setInstruction(line('writing.cursive-joins.intro'));
    this.bug = s.add.graphics().setDepth(3);
    this.drawCaterpillar();
    this.runner = new TraceRunner(s, this.a, {
      lead: Boolean(this.a.config.lead),
      doneLine: line('writing.cursive-joins.done'),
      itemLines: (item) => this.itemLines(item),
      itemDone: (item, next) => this.grow(item, next),
      // The row along the top (the letters done so far) stays in the clear.
      question: BANNER_ROW,
    });
    this.runner.begin();
  }

  intro(): string[] {
    return [line('writing.cursive-joins.intro'), ...this.itemLines(this.a.items[0])];
  }

  /** "Join the letters" and each letter's name; a free turn asks for the word again, and names its letters too. */
  private itemLines(item: TraceItem): string[] {
    if (item.kind === 'free') return [line('writing.cursive-joins.free'), ...[...item.label].map((ch) => nameLine(ch))];
    return [line('writing.cursive-joins.word'), ...[...item.label].map((ch) => nameLine(ch))];
  }

  /** The caterpillar's body: a head on the right and a segment per letter written. */
  private drawCaterpillar(): void {
    const g = this.bug.clear();
    const n = this.a.segments;
    const head = { x: 590 + (n * STEP) / 2, y: BANNER_Y };
    for (let i = n - 1; i >= 0; i--) {
      const x = head.x - (i + 1) * STEP;
      const y = BANNER_Y + (i % 2 === 0 ? 6 : -6);
      g.fillStyle(SEGMENTS[i % SEGMENTS.length], 1).lineStyle(4, Palette.ink, 1).fillCircle(x, y, R).strokeCircle(x, y, R);
      // Little feet.
      g.lineStyle(4, Palette.ink, 1).lineBetween(x - 10, y + R - 2, x - 12, y + R + 10).lineBetween(x + 10, y + R - 2, x + 12, y + R + 10);
    }
    g.fillStyle(Palette.grassDark, 1).lineStyle(4, Palette.ink, 1).fillCircle(head.x, head.y, R + 4).strokeCircle(head.x, head.y, R + 4);
    // Feelers, eyes and a smile.
    g.lineStyle(4, Palette.ink, 1).lineBetween(head.x - 10, head.y - R, head.x - 18, head.y - R - 18).lineBetween(head.x + 10, head.y - R, head.x + 18, head.y - R - 18);
    g.fillStyle(Palette.sun, 1).fillCircle(head.x - 18, head.y - R - 18, 6).fillCircle(head.x + 18, head.y - R - 18, 6);
    g.fillStyle(Palette.snow, 1).fillCircle(head.x - 10, head.y - 6, 8).fillCircle(head.x + 10, head.y - 6, 8);
    g.fillStyle(Palette.ink, 1).fillCircle(head.x - 8, head.y - 5, 4).fillCircle(head.x + 12, head.y - 5, 4);
    g.lineStyle(4, Palette.ink, 1).beginPath().arc(head.x, head.y + 4, 12, 0.2, Math.PI - 0.2).strokePath();
  }

  /** A finished word: the caterpillar grows a segment for each of its letters. */
  private grow(_item: TraceItem, next: () => void): void {
    const s = this.s;
    const grew = this.a.segments > this.grown;
    this.grown = this.a.segments;
    s.praise();
    if (!grew) {
      // A traced word that still has its free turn: straight on to it.
      s.time.delayedCall(1200, next);
      return;
    }
    s.time.delayedCall(300, () => {
      this.runner.clearPage();
      this.drawCaterpillar();
    });
    s.time.delayedCall(1300, next);
  }
}
