import Phaser from 'phaser';
import { line, lineGroup } from '../../../content';
import { bannerSlot, BANNER_Y, glyphStrokes } from '../../../core/activities/writing/geometry';
import { PrintLetters, type LetterSet, type TraceItem } from '../../../core/activities/writing/tracing';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { BANNER_ROW, drawLine, glyphLines, TraceRunner } from './kit';

/** What the guide says when a traced word is finished: "Fit! You wrote the word fit." (writing.word.<word>). */
const WORD_DONE = new Set(lineGroup('writing.word.'));

/** Each set's lines, written out so the lines test sees every id. */
const LINES: Record<LetterSet, { intro: string; done: string }> = {
  'print-upper-lines': { intro: line('writing.print-upper-lines.intro'), done: line('writing.print-upper-lines.done') },
  'print-upper-slants': { intro: line('writing.print-upper-slants.intro'), done: line('writing.print-upper-slants.done') },
  'print-upper-curves': { intro: line('writing.print-upper-curves.intro'), done: line('writing.print-upper-curves.done') },
  'print-lower-c': { intro: line('writing.print-lower-c.intro'), done: line('writing.print-lower-c.done') },
  'print-lower-down': { intro: line('writing.print-lower-down.intro'), done: line('writing.print-lower-down.done') },
  'print-lower-humps': { intro: line('writing.print-lower-humps.intro'), done: line('writing.print-lower-humps.done') },
  'print-lower-rest': { intro: line('writing.print-lower-rest.intro'), done: line('writing.print-lower-rest.done') },
  'cursive-lower-1': { intro: line('writing.cursive-lower-1.intro'), done: line('writing.cursive-lower-1.done') },
  'cursive-lower-2': { intro: line('writing.cursive-lower-2.intro'), done: line('writing.cursive-lower-2.done') },
  'cursive-upper': { intro: line('writing.cursive-upper.intro'), done: line('writing.cursive-upper.done') },
};

/** Flag colors along the banner. */
const FLAGS = [Palette.coral, Palette.sun, Palette.portal, Palette.lilac, Palette.grass, Palette.cheek];

/** The flag's colour with a little ink mixed in: a letter that is there to see, not yet written. */
function faintOn(flag: number, ink = 0.22): number {
  const mix = (shift: number) => Math.round(((flag >> shift) & 255) * (1 - ink) + ((Palette.ink >> shift) & 255) * ink);
  return (mix(16) << 16) | (mix(8) << 8) | mix(0);
}

/**
 * Print letters: capitals (WR-03 straight lines, WR-04 slants, WR-05 curves)
 * and small letters (WR-07 c-start, WR-08 down-line, WR-09 humps, WR-10 the
 * rest). Trace a letter stroke by stroke, following the green dot, the
 * numbers and the arrows; small letters sit on their handwriting lines. Each
 * finished letter stamps onto a flag of the banner across the top. At the top
 * level the model is dotted, then the child writes the letter once on the
 * lines with no model.
 *
 * Cursive letters (WR-14 swing-up small letters, WR-15 over-and-around small
 * letters, WR-16 capitals) play the same way, on the lines, with each small
 * letter's lead-in and exit swing part of its one stroke.
 */
export class PrintLettersView implements ActivityView {
  private readonly a: PrintLetters;
  private readonly runner: TraceRunner;
  private readonly banner: Phaser.GameObjects.Graphics;
  private readonly lines: { intro: string; done: string };
  /** Letters on the banner so far. */
  private stamped = 0;

  constructor(
    private readonly s: ActivityScene,
    set: LetterSet,
  ) {
    this.a = new PrintLetters(set, s.mode, s.rng, s.level + 1);
    // A word round says so, and ends by saying the word; a letters round keeps the set's own lines.
    const wordDone = this.a.word ? `writing.word.${this.a.word.toLowerCase()}` : '';
    this.lines = WORD_DONE.has(wordDone) ? { intro: line('writing.print-word.intro'), done: wordDone } : LINES[set];
    markState('word', this.a.word ?? '');
    s.setInstruction(this.lines.intro);
    this.banner = s.add.graphics().setDepth(3);
    this.drawBanner();
    this.addPicture();
    this.runner = new TraceRunner(s, this.a, {
      lead: Boolean(this.a.config.lead),
      doneLine: this.lines.done,
      itemLines: (item) => glyphLines(item, this.a.style),
      itemDone: (item, next) => this.stamp(item, next),
      // The row along the top (the letters done so far) stays in the clear.
      question: BANNER_ROW,
    });
    this.runner.begin();
  }

  intro(): string[] {
    return [this.lines.intro, ...glyphLines(this.a.items[0], this.a.style)];
  }

  private get letters(): number {
    return new Set(this.a.items.map((it) => it.label)).size;
  }

  /** The string and empty flags; letters already earned are drawn on theirs. */
  private drawBanner(): void {
    const g = this.banner.clear();
    const n = this.letters;
    const first = bannerSlot(0, n);
    const last = bannerSlot(n - 1, n);
    g.lineStyle(5, Palette.woodDark, 1).beginPath();
    g.moveTo(first.x - 70, BANNER_Y - 34);
    g.lineTo(last.x + 70, BANNER_Y - 34);
    g.strokePath();
    for (let i = 0; i < n; i++) {
      const c = bannerSlot(i, n);
      const pts = [new Phaser.Math.Vector2(c.x - 40, BANNER_Y - 34), new Phaser.Math.Vector2(c.x + 40, BANNER_Y - 34), new Phaser.Math.Vector2(c.x, BANNER_Y + 46)];
      g.fillStyle(FLAGS[i % FLAGS.length], 1).lineStyle(4, Palette.ink, 1).fillPoints(pts, true).strokePoints(pts, true);
    }
    const done = this.a.banner;
    done.forEach((ch, i) => this.drawLetter(g, ch, i, n));
    // The word to come, faint on its flags, so the child sees what the letters are building.
    // Not at the level where the child writes with no model: the flags would be a model.
    // Drawn in a solid shade of the flag (not see-through ink), so strokes that cross do not darken.
    const word = this.a.word;
    const writesAlone = this.a.items.some((it) => it.kind === 'free');
    if (word && !writesAlone) [...word].forEach((ch, i) => i >= done.length && this.drawLetter(g, ch, i, n, faintOn(FLAGS[i % FLAGS.length])));
  }

  private drawLetter(g: Phaser.GameObjects.Graphics, ch: string, i: number, n: number, color: number = Palette.ink): void {
    const c = bannerSlot(i, n);
    for (const st of glyphStrokes(ch, { x: c.x, y: BANNER_Y - 6 }, 0.42, this.a.style)) drawLine(g, st, 7, color);
  }

  /** A picture of the word at the end of the banner, when the art set has one (cat, dog, sun...). */
  private addPicture(): void {
    const word = this.a.word;
    const key = word ? `word-${word.toLowerCase()}` : '';
    if (!word || !this.s.textures.exists(key)) return;
    const last = bannerSlot(this.letters - 1, this.letters);
    this.s.add
      .image(last.x + 130, BANNER_Y, key)
      .setDisplaySize(96, 96)
      .setDepth(3);
  }

  /** The finished letter shrinks up onto its flag. */
  private stamp(item: TraceItem, next: () => void): void {
    const s = this.s;
    const done = this.a.banner;
    const stamped = done.length > this.stamped;
    this.stamped = done.length;
    s.praise();
    if (!stamped) {
      // A traced letter that still has its free-writing turn: straight on to it.
      s.time.delayedCall(1200, next);
      return;
    }
    const n = this.letters;
    const slot = bannerSlot(done.length - 1, n);
    const fly = s.add.graphics().setDepth(10);
    for (const st of item.strokes) drawLine(fly, st, 22, Palette.coral);
    s.time.delayedCall(200, () => this.runner.clearPage());
    s.tweens.add({
      targets: fly,
      x: slot.x - item.at.x * 0.12,
      y: BANNER_Y - 6 - item.at.y * 0.12,
      scale: 0.12,
      alpha: 0.4,
      duration: 650,
      ease: 'Sine.easeIn',
      onComplete: () => {
        fly.destroy();
        this.drawBanner();
        s.time.delayedCall(500, next);
      },
    });
  }
}
