import Phaser from 'phaser';
import { line } from '../../content';
import { HarvestGame, type Crop } from '../../core/activities/harvest';
import { HARVEST_MAT } from '../../core/layout';
import { Palette } from '../../core/palette';
import { Tex } from '../textures';
import type { ActivityScene, ActivityView } from './ActivityScene';
import { drawFruit, drawMat } from './shapes';
import { numberStyle, tapZone } from './common';
import { isCalm } from './numbers/kit';
import { NOTE_SIZE, QuestionNote } from './questionNote';
import { thereAndBack } from '../steady';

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

const ASK: Record<Crop, string> = {
  corn: line('kwanzaa.harvest.ask.corn'),
  fruit: line('kwanzaa.harvest.ask.fruit'),
};

const MAT = HARVEST_MAT.mat;
/** The "how many?" note sits above the number cards. */
const NOTE = HARVEST_MAT.note;
/** Spots on the mat, 4 across and 3 down (HARVEST_MAX_ITEMS). */
const SLOTS: readonly [number, number][] = [0, 1, 2].flatMap((row) => [0, 1, 2, 3].map((col) => [165 + col * 117, 400 + row * 125] as [number, number]));

/** Count the corn or the fruit on the mkeka mat and tap the number. */
export class HarvestView implements ActivityView {
  private readonly game: HarvestGame;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private asked: (Phaser.GameObjects.Image | Phaser.GameObjects.Graphics)[] = [];
  private buttons = new Map<number, { x: number; y: number }>();
  private note?: QuestionNote;

  constructor(private readonly s: ActivityScene) {
    this.game = new HarvestGame(s.mode, s.rng);
    drawMat(s.add.graphics(), MAT.x, MAT.y, MAT.w, MAT.h);
    this.showRound();
  }

  intro(): string[] {
    const r = this.game.current;
    return r ? [line('kwanzaa.harvest.intro'), ASK[r.ask]] : [line('kwanzaa.harvest.intro')];
  }

  private crop(kind: Crop, x: number, y: number, scale: number): Phaser.GameObjects.Image | Phaser.GameObjects.Graphics {
    if (kind === 'corn') return this.s.add.image(x, y, Tex.Corn).setScale(0.72 * scale);
    const g = this.s.add.graphics({ x, y });
    drawFruit(g, 0, 0, 34 * scale);
    return g;
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.buttons.clear();
    const r = this.game.current;
    if (!r) return;
    this.asked = [];
    r.items.forEach((kind, i) => {
      const [x, y] = SLOTS[i];
      const o = this.crop(kind, x, y, 1).setScale(0);
      const full = kind === 'corn' ? 0.72 : 1;
      this.s.tweens.add({ targets: o, scale: full, duration: 300, delay: i * 50, ease: 'Back.easeOut' });
      this.roundObjects.push(o);
      if (kind === r.ask) this.asked.push(o);
    });
    // "This many corn (or fruit) = ?": the picture of what to count, so no reading is needed.
    this.note?.destroy();
    this.note = new QuestionNote(this.s, NOTE, NOTE_SIZE.big, (x, y, size) => this.crop(r.ask, x, y, size / 96));

    const dots = this.game.showDots;
    r.choices.forEach((k, i) => {
      const { x, y } = HARVEST_MAT.cardAt(i, r.choices.length);
      this.buttons.set(k, { x, y });
      const h = dots ? HARVEST_MAT.card.dotsH : HARVEST_MAT.card.h;
      const g = this.s.add.graphics();
      const { w, top } = HARVEST_MAT.card;
      g.fillStyle(Palette.white, 1).fillRoundedRect(x - w / 2, y - top, w, h, 28);
      g.lineStyle(6, Palette.ink, 1).strokeRoundedRect(x - w / 2, y - top, w, h, 28);
      if (dots) for (let d = 0; d < k; d++) g.fillStyle(Palette.kwanzaaGreen, 1).fillCircle(x - 30 + (d % 3) * 30, y + 85 + Math.floor(d / 3) * 30, 11);
      const text = this.s.add.text(x, y, String(k), numberStyle(76)).setOrigin(0.5);
      const zone = tapZone(this.s, x, y - top + h / 2, w, h, () => this.answer(k, text)).setName(`number-${k}`);
      this.roundObjects.push(g, text, zone);
    });
    const at = this.buttons.get(r.n)!;
    this.s.setTarget(at.x, at.y);
  }

  private answer(k: number, button: Phaser.GameObjects.Text): void {
    if (this.s.locked) return;
    const n = this.game.current?.n ?? 0;
    const out = this.game.answer(k);
    this.s.feedback(out, { say: line('kwanzaa.harvest.hint'), show: () => this.countAlong(n) });
    if (out.verdict === 'wrong') this.s.shake(button);
    if (out.verdict !== 'right') return;
    thereAndBack(this.s, button, { scale: 1.3 }, { duration: 160 });
    // The right card's number lands in the note's box.
    this.note?.found(n, isCalm(this.s));
    if (out.done) {
      this.s.finish(line('kwanzaa.harvest.done'));
      return;
    }
    this.s.praise();
    this.s.locked = true;
    this.s.time.delayedCall(900, () => {
      this.s.locked = false;
      this.showRound();
      const r = this.game.current;
      // The new round is drawn; its question comes in a moment, and taps wait for it.
      this.s.listen(1000, 700);
      if (r) this.s.time.delayedCall(700, () => this.s.hear([ASK[r.ask]]));
    });
  }

  /** "Let's count together": each thing to count bounces as the guide says its number. */
  private countAlong(n: number): void {
    const ids = [line('kwanzaa.harvest.hint')];
    for (let i = 1; i <= n; i++) ids.push(NUMBER[i]);
    this.s.sayChain(ids);
    // The box counts up with the guide, then asks again.
    this.note?.countUp(n, 1500, 800);
    this.asked.forEach((o, i) => {
      thereAndBack(this.s, o, { y: (rest) => rest - 24 }, { duration: 200, delay: 1500 + i * 800 });
    });
    const at = this.buttons.get(n);
    if (at) this.s.time.delayedCall(1500 + n * 800, () => this.s.glow(at.x, at.y, 80));
  }
}
