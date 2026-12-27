import Phaser from 'phaser';
import { line } from '../../../content';
import { bannerSlot, BANNER_Y, CORNER_AT, CORNER_SCALE, glyphStrokes } from '../../../core/activities/writing/geometry';
import { FreeLetters, tracedLetters, type LetterSet, type TraceItem } from '../../../core/activities/writing/tracing';
import { Palette } from '../../../core/palette';
import { KINDS } from '../../../core/skills';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { nameLine } from '../letters/kit';
import { BANNER_ROW, drawLine, TraceRunner } from './kit';

/** The tiny model's card in the corner (L1). */
const CARD = { w: 150, h: 150 } as const;

/**
 * Write it yourself (WR-12): Nubbin names a letter and the child writes it on
 * the lines with no gray line to trace. Close enough shines; not yet shows the
 * model under the child's letter once, with no wrong sound; after three not
 * yet tries the model writes itself and the letter counts anyway. Each letter
 * joins the row of written letters along the top.
 * L1 letters the child has traced at a top level (the first capitals when
 * none yet), with a tiny model in the corner; L2 the same, no model; L3 any
 * letter, small or capital. Letters follow the child's print or cursive
 * setting.
 */
export class FreeLettersView implements ActivityView {
  private readonly a: FreeLetters;
  private readonly runner: TraceRunner;
  private readonly row: Phaser.GameObjects.Graphics;
  private readonly corner: Phaser.GameObjects.Graphics;

  constructor(private readonly s: ActivityScene) {
    const progress = s.svc.progress;
    // The child's print or cursive setting picks the letters' style.
    const style = progress.child.style;
    // A set counts once the child has played it at its top level (where the letter is written with no model).
    const traced = tracedLetters((set: LetterSet) => (progress.skillOf('writing', set)?.best ?? -1) >= KINDS[set].levels - 1, style);
    this.a = new FreeLetters(s.mode, s.rng, s.level + 1, traced, style);
    s.setInstruction(line('writing.free-letters.intro'));
    this.row = s.add.graphics().setDepth(3);
    this.corner = s.add.graphics().setDepth(3);
    this.drawRow();
    this.runner = new TraceRunner(s, this.a, {
      lead: false,
      doneLine: line('writing.free-letters.done'),
      itemLines: (item) => this.ask(item),
      itemDone: (item, next) => this.itemDone(item, next),
      decorate: (item) => this.drawCorner(item),
      // The row of letters along the top, and the small model in the corner where it is shown.
      question: this.a.corner ? { ...BANNER_ROW, y: (BANNER_ROW.y - BANNER_ROW.h / 2 + CORNER_AT.y + CARD.h / 2) / 2, h: CORNER_AT.y + CARD.h / 2 - (BANNER_ROW.y - BANNER_ROW.h / 2) } : BANNER_ROW,
      free: { yes: line('writing.free-letters.shine'), again: line('writing.free-letters.again'), model: line('writing.free-letters.model') },
    });
    this.runner.begin();
  }

  intro(): string[] {
    return [line('writing.free-letters.intro'), ...this.ask(this.a.items[0]), ...(this.a.corner ? [line('writing.free-letters.peek')] : [])];
  }

  /** "Can you write the small letter... b?" */
  private ask(item: TraceItem): string[] {
    const small = item.label === item.label.toLowerCase();
    return [small ? line('writing.free-letters.ask.small') : line('writing.free-letters.ask.big'), nameLine(item.label)];
  }

  /** L1: the letter, small, on a card in the top right corner of the panel. */
  private drawCorner(item: TraceItem): void {
    const g = this.corner.clear();
    if (!this.a.corner) return;
    g.fillStyle(Palette.snow, 1).lineStyle(4, Palette.ink, 1);
    g.fillRoundedRect(CORNER_AT.x - CARD.w / 2, CORNER_AT.y - CARD.h / 2, CARD.w, CARD.h, 18);
    g.strokeRoundedRect(CORNER_AT.x - CARD.w / 2, CORNER_AT.y - CARD.h / 2, CARD.w, CARD.h, 18);
    for (const st of glyphStrokes(item.label, CORNER_AT, CORNER_SCALE, this.a.style)) drawLine(g, st, 8, Palette.silver);
  }

  /** The letters written so far, in a row along the top. */
  private drawRow(): void {
    const g = this.row.clear();
    const n = this.a.items.length;
    for (let i = 0; i < n; i++) {
      const c = bannerSlot(i, n);
      g.fillStyle(i < this.a.finished ? Palette.snow : Palette.snowShade, 1).lineStyle(3, Palette.ink, 1);
      g.fillRoundedRect(c.x - 38, BANNER_Y - 40, 76, 80, 12).strokeRoundedRect(c.x - 38, BANNER_Y - 40, 76, 80, 12);
      const it = this.a.items[i];
      // Small letters are half a capital's height, so they get more scale to read as clearly in the card.
      const k = it.label === it.label.toLowerCase() ? 0.6 : 0.42;
      if (i < this.a.finished) for (const st of glyphStrokes(it.label, { x: c.x, y: BANNER_Y }, k, this.a.style)) drawLine(g, st, 6, Palette.coral);
    }
  }

  private itemDone(_item: TraceItem, next: () => void): void {
    const s = this.s;
    this.drawRow();
    s.time.delayedCall(1400, () => {
      this.runner.clearPage();
      next();
    });
  }
}
