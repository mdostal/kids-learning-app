import Phaser from 'phaser';
import { line } from '../../content';
import { CountGame } from '../../core/activities/count';
import { XMAS_COLORS } from '../../core/activities/rules';
import { Palette } from '../../core/palette';
import { Tex } from '../textures';
import { markState } from '../../services';
import type { ActivityScene, ActivityView } from './ActivityScene';
import { COLOR, drawOrnament } from './shapes';
import { numberStyle, tapZone } from './common';
import { isCalm } from './numbers/kit';

const NUMBER: Record<number, string> = {
  1: line('numbers.1'),
  2: line('numbers.2'),
  3: line('numbers.3'),
  4: line('numbers.4'),
  5: line('numbers.5'),
  6: line('numbers.6'),
  7: line('numbers.7'),
  8: line('numbers.8'),
  9: line('numbers.9'),
  10: line('numbers.10'),
};

/** Where ornaments hang on the tree, in an order that spreads them out. */
const SLOTS: readonly [number, number][] = [
  [330, 480],
  [290, 590],
  [370, 600],
  [250, 700],
  [410, 700],
  [330, 690],
  [300, 520],
  [210, 740],
  [450, 745],
  [365, 535],
];

/** The "how many?" note above the tree: an ornament, then a box that holds a question mark until the number is found. */
const NOTE = { x: 330, y: 318, w: 236, h: 104, box: { x: 386, size: 80 } } as const;

/**
 * Count the ornaments on the tree and tap the number.
 *
 * A note above the tree asks the question in a picture: one ornament and an
 * empty box with a question mark. The number cards on the side are the
 * answers, so the child matches a card to the box. When the guide counts
 * along, the box counts up with it; the right card fills the box.
 */
export class CountView implements ActivityView {
  private readonly game: CountGame;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private ornaments: Phaser.GameObjects.Graphics[] = [];
  private buttons = new Map<number, { x: number; y: number }>();
  private noteBox?: Phaser.GameObjects.Graphics;
  private noteText?: Phaser.GameObjects.Text;
  private noteTimers: Phaser.Time.TimerEvent[] = [];

  constructor(private readonly s: ActivityScene) {
    this.game = new CountGame(s.mode, s.rng);
    s.add.image(330, 780, Tex.FirTree).setOrigin(0.5, 1).setScale(0.8);
    this.showRound();
  }

  intro(): string[] {
    return [line('christmas.count.intro')];
  }

  private showRound(): void {
    this.clearNoteTimers();
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.buttons.clear();
    const r = this.game.current;
    if (!r) return;
    this.ornaments = SLOTS.slice(0, r.n).map(([x, y], i) => {
      const g = this.s.add.graphics({ x, y });
      drawOrnament(g, 0, 0, 22, COLOR[XMAS_COLORS[i % XMAS_COLORS.length]]);
      g.setScale(0);
      this.s.tweens.add({ targets: g, scale: 1, duration: 300, delay: i * 60, ease: 'Back.easeOut' });
      this.roundObjects.push(g);
      return g;
    });
    const gap = r.choices.length === 3 ? 170 : 140;
    r.choices.forEach((k, i) => {
      const x = 820 + (i - (r.choices.length - 1) / 2) * gap;
      const y = 480;
      this.buttons.set(k, { x, y });
      const g = this.s.add.graphics();
      g.fillStyle(Palette.white, 1).fillRoundedRect(x - 60, y - 70, 120, this.game.showDots ? 210 : 140, 28);
      g.lineStyle(6, Palette.ink, 1).strokeRoundedRect(x - 60, y - 70, 120, this.game.showDots ? 210 : 140, 28);
      if (this.game.showDots)
        for (let d = 0; d < k; d++) g.fillStyle(Palette.berry, 1).fillCircle(x - 30 + (d % 3) * 30, y + 85 + Math.floor(d / 3) * 30, 11);
      const text = this.s.add.text(x, y, String(k), numberStyle(76)).setOrigin(0.5);
      const zone = tapZone(this.s, x, y + (this.game.showDots ? 35 : 0), 120, this.game.showDots ? 210 : 140, () => this.answer(k, text)).setName(`number-${k}`);
      this.roundObjects.push(g, text, zone);
    });
    this.addNote();
    markState('countCards', r.choices.map((k) => `${k}:${this.buttons.get(k)!.x},${this.buttons.get(k)!.y}`).join(' '));
    const at = this.buttons.get(r.n)!;
    this.s.setTarget(at.x, at.y);
  }

  /** The note above the tree: "this many ornaments = ?". */
  private addNote(): void {
    const { x, y, w, h, box } = NOTE;
    const card = this.s.add.graphics();
    card.fillStyle(Palette.white, 1).fillRoundedRect(x - w / 2, y - h / 2, w, h, 26);
    card.lineStyle(6, Palette.ink, 1).strokeRoundedRect(x - w / 2, y - h / 2, w, h, 26);
    drawOrnament(card, x - 62, y + 6, 24, COLOR[XMAS_COLORS[0]]);
    // Two short bars: "is".
    card.fillStyle(Palette.ink, 1).fillRoundedRect(x - 28, y - 12, 30, 8, 4).fillRoundedRect(x - 28, y + 6, 30, 8, 4);
    this.noteBox = this.s.add.graphics();
    this.noteText = this.s.add.text(box.x, y, '?', numberStyle(60)).setOrigin(0.5);
    this.roundObjects.push(card, this.noteBox, this.noteText);
    this.setNote(null);
  }

  /** Show a number in the note's box, or the question mark (an empty, dashed box) for null. */
  private setNote(n: number | null, found = false): void {
    const g = this.noteBox;
    const text = this.noteText;
    if (!g || !text || !text.active) return;
    const { y, box } = NOTE;
    const half = box.size / 2;
    g.clear();
    if (found) {
      g.fillStyle(Palette.sun, 1).fillRoundedRect(box.x - half, y - half, box.size, box.size, 16);
      g.lineStyle(6, Palette.ink, 1).strokeRoundedRect(box.x - half, y - half, box.size, box.size, 16);
    } else {
      // A dashed outline: the box is still empty.
      g.fillStyle(Palette.ink, 1);
      for (let d = -half + 6; d <= half - 14; d += 20) {
        g.fillRoundedRect(box.x + d, y - half - 3, 10, 6, 3).fillRoundedRect(box.x + d, y + half - 3, 10, 6, 3);
        g.fillRoundedRect(box.x - half - 3, y + d, 6, 10, 3).fillRoundedRect(box.x + half - 3, y + d, 6, 10, 3);
      }
    }
    text.setText(n === null ? '?' : String(n));
    // Two digits (Hard counts to 10) are drawn smaller so they stay inside the box.
    text.setFontSize(n !== null && n >= 10 ? 44 : 60);
    text.setAlpha(n === null ? 0.55 : 1);
    markState('countNote', n === null ? '?' : `${n}${found ? ':found' : ''}`);
  }

  private clearNoteTimers(): void {
    this.noteTimers.forEach((t) => t.remove());
    this.noteTimers = [];
  }

  private answer(k: number, button: Phaser.GameObjects.Text): void {
    if (this.s.locked) return;
    const n = this.game.current?.n ?? 0;
    const out = this.game.answer(k);
    this.s.feedback(out, { say: line('christmas.count.hint'), show: () => this.countAlong(n) });
    if (out.verdict === 'wrong') this.s.shake(button);
    if (out.verdict !== 'right') return;
    this.s.tweens.add({ targets: button, scale: 1.3, duration: 160, yoyo: true });
    // The right card's number lands in the box above the tree.
    this.clearNoteTimers();
    this.setNote(n, true);
    if (this.noteText && !isCalm(this.s)) this.s.tweens.add({ targets: this.noteText, scale: n >= 10 ? 1.15 : 1.35, duration: 180, yoyo: true });
    if (out.done) {
      this.s.finish(line('christmas.count.done'));
      return;
    }
    this.s.praise();
    this.s.locked = true;
    this.s.time.delayedCall(900, () => {
      this.s.locked = false;
      this.showRound();
    });
  }

  /** "Let's count together": each ornament bounces as the guide says its number. */
  private countAlong(n: number): void {
    const ids = [line('christmas.count.hint')];
    for (let i = 1; i <= n; i++) ids.push(NUMBER[i]);
    this.s.sayChain(ids);
    this.clearNoteTimers();
    this.setNote(null); // a count that was cut short starts again from the question mark
    this.ornaments.forEach((g, i) => {
      this.s.tweens.add({ targets: g, y: g.y - 24, duration: 200, yoyo: true, delay: 1500 + i * 800 });
      // The box counts up with the guide: 1, 2, 3...
      this.noteTimers.push(this.s.time.delayedCall(1500 + i * 800, () => this.setNote(i + 1)));
    });
    const at = this.buttons.get(n);
    if (at) this.s.time.delayedCall(1500 + n * 800, () => this.s.glow(at.x, at.y, 80));
    // Then it asks again: the child still picks the card.
    this.noteTimers.push(this.s.time.delayedCall(1500 + n * 800 + 1400, () => this.setNote(null)));
  }
}
