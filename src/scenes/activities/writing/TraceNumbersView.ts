import Phaser from 'phaser';
import { line } from '../../../content';
import { BOWL_AT } from '../../../core/activities/writing/geometry';
import { TraceNumbers, type TraceItem } from '../../../core/activities/writing/tracing';
import { DIGITS } from '../../../core/letters/strokes';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { addPicture } from '../letters/kit';
import { isCalm, numberLine } from '../numbers/kit';
import { glyphLines, sayThenRun, TraceRunner } from './kit';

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
 */
export class TraceNumbersView implements ActivityView {
  private readonly a: TraceNumbers;
  private readonly runner: TraceRunner;
  private fish: Phaser.GameObjects.Image[] = [];

  constructor(private readonly s: ActivityScene) {
    this.a = new TraceNumbers(s.mode, s.rng, s.level + 1);
    s.setInstruction(line('writing.trace-numbers.intro'));
    addPicture(s, Tex.BigFishbowl, BOWL_AT.x, BOWL_AT.y, 300, 300).setDepth(3);
    this.runner = new TraceRunner(s, this.a, {
      lead: Boolean(this.a.config.lead),
      doneLine: line('writing.trace-numbers.done'),
      itemLines: (item) => glyphLines(item),
      itemDone: (item, next) => this.swim(item, next),
      decorate: () => {
        for (const f of this.fish) f.destroy();
        this.fish = [];
      },
    });
    this.runner.begin();
  }

  intro(): string[] {
    return [line('writing.trace-numbers.intro'), ...glyphLines(this.a.items[0])];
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
    if (n === 0) {
      sayThenRun(s, [line('writing.trace-numbers.none')], next);
      return;
    }
    const calm = isCalm(s);
    const lines = [line('writing.trace-numbers.count')];
    for (let i = 1; i <= n; i++) lines.push(numberLine(i));
    for (let i = 0; i < n; i++) {
      const to = fishSpot(i);
      const f = addPicture(s, Tex.WordFish, calm ? to.x : 1200, calm ? to.y : to.y - 20, 56, 56).setDepth(4);
      f.setFlipX(true);
      this.fish.push(f);
      if (!calm) s.tweens.add({ targets: f, x: to.x, y: to.y, delay: 900 + i * 650, duration: 600, ease: 'Sine.easeOut' });
    }
    sayThenRun(s, lines, next);
  }
}
