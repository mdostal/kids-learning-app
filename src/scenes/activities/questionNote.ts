import Phaser from 'phaser';
import { QUESTION_NOTE } from '../../core/layout';
import { Palette } from '../../core/palette';
import { markState } from '../../services';
import type { ActivityScene } from './ActivityScene';
import { numberStyle } from './common';
import { thereAndBack } from '../steady';

/** A note's card and the answer box inside it, in design pixels. */
export interface NoteSize {
  w: number;
  h: number;
  box: number;
}

/** The two sizes, and where the small one sits in the panel's bar row (src/core/layout.ts). */
export const NOTE_SIZE = { big: QUESTION_NOTE.big, bar: QUESTION_NOTE.bar } as const satisfies Record<string, NoteSize>;
export const BAR_NOTE = QUESTION_NOTE.barAt;

/**
 * The "how many?" note: a picture of the thing being counted, two short bars
 * ("is"), and a box that holds a question mark until the number is found. It
 * asks the game's question without words, and the number buttons are its
 * answers (the founder's ask: "clear simple notation of what is being asked").
 *
 * The box can count up with the guide (1, 2, 3...), and the right answer
 * lands in it on a gold tile. Tests read `data-count-note`: "?", a number,
 * or "<n>:found".
 */
export class QuestionNote {
  private readonly box: Phaser.GameObjects.Graphics;
  private readonly text: Phaser.GameObjects.Text;
  private readonly objects: (Phaser.GameObjects.Image | Phaser.GameObjects.Graphics | Phaser.GameObjects.Text)[];
  private readonly boxX: number;
  private timers: Phaser.Time.TimerEvent[] = [];

  /**
   * `thing` adds the picture of what is counted, centred on (x, y) and no
   * bigger than `size` across or down, and returns it.
   */
  constructor(
    private readonly s: ActivityScene,
    private readonly at: { x: number; y: number },
    private readonly size: NoteSize,
    thing: (x: number, y: number, size: number) => Phaser.GameObjects.Image | Phaser.GameObjects.Graphics,
  ) {
    const { w, h } = size;
    const N = QUESTION_NOTE;
    const k = w / N.big.w;
    const card = s.add.graphics();
    card.fillStyle(Palette.white, 1).fillRoundedRect(at.x - w / 2, at.y - h / 2, w, h, 26);
    card.lineStyle(N.border, Palette.ink, 1).strokeRoundedRect(at.x - w / 2, at.y - h / 2, w, h, 26);
    const picture = thing(at.x - N.pictureDx * k, at.y, Math.min(h - 32, N.picture * k));
    // Two short bars: "is".
    card.fillStyle(Palette.ink, 1).fillRoundedRect(at.x - N.barsDx * k, at.y - 12, N.barsW * k, 8, 4).fillRoundedRect(at.x - N.barsDx * k, at.y + 6, N.barsW * k, 8, 4);
    this.boxX = at.x + N.boxDx * k;
    this.box = s.add.graphics();
    this.text = s.add.text(this.boxX, at.y, '?', numberStyle(Math.round(size.box * 0.75))).setOrigin(0.5);
    this.objects = [card, picture, this.box, this.text];
    this.objects.forEach((o) => o.setDepth(N.depth));
    this.set(null);
    // Nothing is being asked once the game closes.
    s.events.once(Phaser.Scenes.Events.SHUTDOWN, () => markState('countNote', 'none'));
  }

  /** Show a number in the box, or the question mark (an empty, dashed box) for null. */
  set(n: number | null, found = false): void {
    const g = this.box;
    const text = this.text;
    if (!text.active) return;
    const { y } = this.at;
    const x = this.boxX;
    const half = this.size.box / 2;
    g.clear();
    if (found) {
      g.fillStyle(Palette.sun, 1).fillRoundedRect(x - half, y - half, half * 2, half * 2, 16);
      g.lineStyle(6, Palette.ink, 1).strokeRoundedRect(x - half, y - half, half * 2, half * 2, 16);
    } else {
      // A dashed outline: the box is still empty.
      g.fillStyle(Palette.ink, 1);
      for (let d = -half + 6; d <= half - 14; d += 20) {
        g.fillRoundedRect(x + d, y - half - 3, 10, 6, 3).fillRoundedRect(x + d, y + half - 3, 10, 6, 3);
        g.fillRoundedRect(x - half - 3, y + d, 6, 10, 3).fillRoundedRect(x + half - 3, y + d, 6, 10, 3);
      }
    }
    text.setText(n === null ? '?' : String(n));
    // Two digits are drawn smaller so they stay inside the box.
    text.setFontSize(Math.round(this.size.box * (n !== null && n >= 10 ? 0.55 : 0.75)));
    text.setAlpha(n === null ? 0.55 : 1);
    markState('countNote', n === null ? '?' : `${n}${found ? ':found' : ''}`);
  }

  /** A new question: any count in progress stops and the box is empty again. */
  ask(): void {
    this.stop();
    this.set(null);
  }

  /** The right answer lands in the box. */
  found(n: number, calm: boolean): void {
    this.stop();
    this.set(n, true);
    if (!calm) thereAndBack(this.s, this.text, { scale: n >= 10 ? 1.15 : 1.35 }, { duration: 180 });
  }

  /**
   * The box counts up with the guide: 1 at `firstMs`, then one more every
   * `stepMs`; a moment after `n` it asks again (the child still answers).
   */
  countUp(n: number, firstMs: number, stepMs: number): void {
    this.ask(); // a count that was cut short starts again from the question mark
    for (let i = 0; i < n; i++) this.timers.push(this.s.time.delayedCall(firstMs + i * stepMs, () => this.set(i + 1)));
    this.timers.push(this.s.time.delayedCall(firstMs + n * stepMs + 1400, () => this.set(null)));
  }

  /** Stop a count in progress (the box keeps what it shows). */
  stop(): void {
    this.timers.forEach((t) => t.remove());
    this.timers = [];
  }

  /** Take the note away (a game whose question changes builds a new one each round). */
  destroy(): void {
    this.stop();
    this.s.tweens.killTweensOf(this.text);
    this.objects.forEach((o) => o.destroy());
  }
}
