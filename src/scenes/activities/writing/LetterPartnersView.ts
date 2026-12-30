import Phaser from 'phaser';
import { line } from '../../../content';
import { bannerSlot, BANNER_Y, glyphStrokes } from '../../../core/activities/writing/geometry';
import { LetterPartners, type TraceItem } from '../../../core/activities/writing/tracing';
import { Palette } from '../../../core/palette';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { nameLine } from '../letters/kit';
import { BANNER_ROW, drawLine, glyphLines, INK, letterLine, sayThenRun, TraceRunner } from './kit';

/** Heart colors along the top. */
const HEARTS = [Palette.coral, Palette.cheek, Palette.lilac];

/** One heart, centred on (x, y), `r` wide on each side. */
function drawHeart(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, color: number): void {
  const pts: Phaser.Math.Vector2[] = [];
  // The classic heart curve, upside down for the screen.
  for (let i = 0; i <= 48; i++) {
    const t = (i / 48) * Math.PI * 2;
    const hx = 16 * Math.sin(t) ** 3;
    const hy = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    pts.push(new Phaser.Math.Vector2(x + (hx * r) / 16, y - (hy * r) / 16));
  }
  g.fillStyle(color, 1).lineStyle(4, Palette.ink, 1).fillPoints(pts, true).strokePoints(pts, true);
}

/**
 * Letter partners (WR-11): Nubbin names a letter; the child traces the
 * capital, then writes its small partner on the lines beside it. The capital
 * stays on the page as the small letter is written. Each finished pair fills
 * a heart along the top with both letters. L1 both traced; L2 the small
 * letter free; L3 both free. Letters follow the child's print or cursive
 * setting.
 */
export class LetterPartnersView implements ActivityView {
  private readonly a: LetterPartners;
  private readonly runner: TraceRunner;
  private readonly hearts: Phaser.GameObjects.Graphics;
  /** The finished capital, kept beside its small partner. */
  private readonly kept: Phaser.GameObjects.Graphics;

  constructor(private readonly s: ActivityScene) {
    this.a = new LetterPartners(s.mode, s.rng, s.level + 1, s.svc.progress.child.style);
    s.setInstruction(line('writing.letter-partners.intro'));
    this.hearts = s.add.graphics().setDepth(3);
    this.kept = s.add.graphics().setDepth(3);
    this.drawHearts();
    this.runner = new TraceRunner(s, this.a, {
      lead: Boolean(this.a.config.lead),
      doneLine: line('writing.letter-partners.done'),
      itemLines: (item) => this.itemLines(item),
      itemDone: (item, next) => this.itemDone(item, next),
      decorate: (item) => this.keep(item),
      // The row along the top (the letters done so far) stays in the clear.
      question: BANNER_ROW,
    });
    this.runner.begin();
  }

  intro(): string[] {
    return [line('writing.letter-partners.intro'), ...this.itemLines(this.a.items[0])];
  }

  private get count(): number {
    return this.a.items.length / 2;
  }

  /** The capital: its name and how it goes. The small partner: "now its small partner", then how it goes. */
  private itemLines(item: TraceItem): string[] {
    const small = item.label === item.label.toLowerCase();
    if (!small) return item.kind === 'free' ? [line('writing.letter-partners.capital'), nameLine(item.label)] : glyphLines(item, this.a.style);
    return [line('writing.letter-partners.small'), ...(item.kind === 'free' ? [nameLine(item.label)] : [letterLine(item.label, this.a.style)])];
  }

  /** The finished capital stays (green) next to the small letter being written. */
  private keep(item: TraceItem): void {
    const g = this.kept.clear();
    const small = item.label === item.label.toLowerCase();
    if (!small) return;
    const cap = this.a.items[this.a.round - 1];
    if (cap) for (const st of cap.strokes) drawLine(g, st, INK.model, Palette.grassLight);
  }

  /** Empty hearts, and the pairs already written inside theirs. */
  private drawHearts(): void {
    const g = this.hearts.clear();
    const n = this.count;
    for (let i = 0; i < n; i++) {
      const c = bannerSlot(i, n);
      drawHeart(g, c.x, BANNER_Y, 44, i < this.a.pairs ? HEARTS[i % HEARTS.length] : Palette.snowShade);
      const cap = this.a.items[i * 2];
      if (i >= this.a.pairs || !cap) continue;
      // Small letters sit on the line under the capital's height, so they get a little more scale and a thinner pen.
      for (const st of glyphStrokes(cap.label, { x: c.x - 17, y: BANNER_Y - 6 }, 0.4, this.a.style)) drawLine(g, st, 5, Palette.ink);
      for (const st of glyphStrokes(cap.label.toLowerCase(), { x: c.x + 17, y: BANNER_Y - 2 }, 0.5, this.a.style)) drawLine(g, st, 4, Palette.ink);
    }
  }

  private itemDone(item: TraceItem, next: () => void): void {
    const s = this.s;
    if (item.label !== item.label.toLowerCase()) {
      // The capital: on to its partner.
      s.praise();
      s.time.delayedCall(900, next);
      return;
    }
    this.drawHearts();
    sayThenRun(s, [line('writing.letter-partners.pair')], () => {
      this.kept.clear();
      this.runner.clearPage();
      next();
    });
  }
}
