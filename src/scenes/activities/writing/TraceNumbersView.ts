import Phaser from 'phaser';
import { line } from '../../../content';
import { BOWL_AT } from '../../../core/activities/writing/geometry';
import { TraceNumbers, type TraceItem } from '../../../core/activities/writing/tracing';
import { DIGITS } from '../../../core/letters/strokes';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { addPicture } from '../letters/kit';
import { isCalm, numberLine } from '../numbers/kit';
import { BAR_NOTE, NOTE_SIZE, QuestionNote } from '../questionNote';
import { glyphLines, sayThenRun, TraceRunner } from './kit';
import { thereAndBack } from '../../steady';

/** Where the fish sit in the bowl: up to nine, in three rows. */
function fishSpot(i: number): { x: number; y: number } {
  const row = Math.floor(i / 3);
  const col = i % 3;
  return { x: BOWL_AT.x + (col - 1) * 62 + (row % 2) * 14, y: BOWL_AT.y + 40 - row * 50 };
}

/**
 * Trace numbers (WR-06): trace a numeral, then that many fish swim into the
 * bowl, one at a time, while Nubbin counts them. Zero is "none at all". At
 * the top level the numeral is written freely on the lines, then one number
 * from 10 to 20 is traced.
 *
 * A freely written numeral has no model on the lines, so the game shows and
 * says which one to write: that many fish are in the bowl already, the note
 * at the top asks "fish = ?", and Nubbin names the number.
 */
export class TraceNumbersView implements ActivityView {
  private readonly a: TraceNumbers;
  private readonly runner: TraceRunner;
  private fish: Phaser.GameObjects.Image[] = [];
  private note: QuestionNote | null = null;
  private readonly introLine: string;

  constructor(private readonly s: ActivityScene) {
    this.a = new TraceNumbers(s.mode, s.rng, s.level + 1);
    this.introLine = this.a.items[0].kind === 'free' ? line('writing.trace-numbers.intro-count') : line('writing.trace-numbers.intro');
    s.setInstruction(this.introLine);
    addPicture(s, Tex.BigFishbowl, BOWL_AT.x, BOWL_AT.y, 300, 300).setDepth(3);
    this.runner = new TraceRunner(s, this.a, {
      lead: Boolean(this.a.config.lead),
      doneLine: line('writing.trace-numbers.done'),
      itemLines: (item) => this.ask(item),
      itemDone: (item, next) => this.swim(item, next),
      decorate: (item) => this.setUp(item),
    });
    this.runner.begin();
  }

  intro(): string[] {
    return [this.introLine, ...this.ask(this.a.items[0])];
  }

  /** What Nubbin says for an item. A numeral written with no model is named, or nothing would say which one to write. */
  private ask(item: TraceItem): string[] {
    if (item.kind === 'free' && DIGITS.includes(item.label)) return [line('writing.trace-numbers.write'), numberLine(Number(item.label))];
    return glyphLines(item);
  }

  /** Clear the bowl; for a freely written numeral, put its fish in the bowl and ask "fish = ?". */
  private setUp(item: TraceItem): void {
    for (const f of this.fish) f.destroy();
    this.fish = [];
    this.note?.destroy();
    this.note = null;
    markState('countNote', 'none');
    if (item.kind !== 'free' || !DIGITS.includes(item.label)) return;
    for (let i = 0; i < Number(item.label); i++) this.fish.push(this.addFish(fishSpot(i)));
    this.note = new QuestionNote(this.s, BAR_NOTE, NOTE_SIZE.bar, (x, y, size) => addPicture(this.s, Tex.WordFish, x, y, size, size));
  }

  private addFish(at: { x: number; y: number }): Phaser.GameObjects.Image {
    return addPicture(this.s, Tex.WordFish, at.x, at.y, 56, 56).setDepth(4).setFlipX(true);
  }

  /** That many fish swim into the bowl while Nubbin counts. */
  private swim(item: TraceItem, next: () => void): void {
    const s = this.s;
    if (!DIGITS.includes(item.label)) {
      // A teen number: say it, no fish.
      sayThenRun(s, [numberLine(Number(item.label))], next);
      return;
    }
    const n = Number(item.label);
    const calm = isCalm(s);
    // The number the child wrote lands in the note's box.
    this.note?.found(n, calm);
    if (n === 0) {
      sayThenRun(s, [line('writing.trace-numbers.none')], next);
      return;
    }
    const lines = [line('writing.trace-numbers.count')];
    for (let i = 1; i <= n; i++) lines.push(numberLine(i));
    if (item.kind === 'free') {
      // The fish are in the bowl already: each gives a little hop as it is counted.
      if (!calm) this.fish.forEach((f, i) => thereAndBack(s, f, { y: (rest) => rest - 14 }, { delay: 900 + i * 650, duration: 220, ease: 'Sine.easeOut' }));
    } else {
      for (let i = 0; i < n; i++) {
        const to = fishSpot(i);
        const f = this.addFish(calm ? to : { x: 1200, y: to.y - 20 });
        this.fish.push(f);
        if (!calm) s.tweens.add({ targets: f, x: to.x, y: to.y, delay: 900 + i * 650, duration: 600, ease: 'Sine.easeOut' });
      }
    }
    sayThenRun(s, lines, next);
  }
}
