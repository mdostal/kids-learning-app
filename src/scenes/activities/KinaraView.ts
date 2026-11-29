import Phaser from 'phaser';
import { line } from '../../content';
import { CANDLES, KinaraGame } from '../../core/activities/kinara';
import { Palette } from '../../core/palette';
import type { ActivityScene, ActivityView } from './ActivityScene';
import { drawCandle, drawFlame, KWANZAA_COLOR } from './shapes';
import { tapZone } from './common';

/** What the guide says as each day's candle is lit: the principle and what it means. */
const DAY: Record<number, string> = {
  1: line('kwanzaa.kinara.day1'),
  2: line('kwanzaa.kinara.day2'),
  3: line('kwanzaa.kinara.day3'),
  4: line('kwanzaa.kinara.day4'),
  5: line('kwanzaa.kinara.day5'),
  6: line('kwanzaa.kinara.day6'),
  7: line('kwanzaa.kinara.day7'),
};

const CANDLE = { w: 54, h: 170, bottom: 560, gap: 105 };
const candleX = (i: number) => 590 + (i - 3) * CANDLE.gap;
/** Where a candle's flame sits (its wick top). */
const flameY = CANDLE.bottom - CANDLE.h - 10;

/** Light the kinara: one candle a day, black in the middle first, then left to right. */
export class KinaraView implements ActivityView {
  private readonly game: KinaraGame;
  private readonly flames: Phaser.GameObjects.Graphics[] = [];
  private readonly candles: Phaser.GameObjects.Graphics[] = [];
  private halo?: Phaser.GameObjects.Arc;
  private finished = false;

  constructor(private readonly s: ActivityScene) {
    this.game = new KinaraGame(s.mode);
    this.drawKinara();
    CANDLES.forEach((c, i) => {
      const x = candleX(i);
      const g = s.add.graphics();
      drawCandle(g, x, CANDLE.bottom, CANDLE.w, CANDLE.h, KWANZAA_COLOR[c]);
      this.candles.push(g);
      const f = s.add.graphics({ x, y: flameY });
      drawFlame(f, 0, 0, 30);
      f.setScale(0);
      this.flames.push(f);
      tapZone(s, x, CANDLE.bottom - CANDLE.h / 2 - 20, 92, CANDLE.h + 80, () => this.light(i)).setName(`candle-${i}`);
    });
    if (this.game.glowNext) {
      this.halo = s.add.circle(0, 0, 58).setStrokeStyle(8, Palette.sun, 0.9);
      s.tweens.add({ targets: this.halo, scale: 1.12, alpha: 0.5, duration: 600, yoyo: true, repeat: -1 });
    }
    this.markNext();
  }

  intro(): string[] {
    return [this.game.glowNext ? line('kwanzaa.kinara.intro') : line('kwanzaa.kinara.intro-hard')];
  }

  /** The wooden holder and stand. */
  private drawKinara(): void {
    const g = this.s.add.graphics();
    const left = candleX(0) - 70;
    const right = candleX(6) + 70;
    g.lineStyle(8, Palette.ink, 1);
    g.fillStyle(Palette.wood, 1);
    const stand = [
      { x: 540, y: 600 },
      { x: 640, y: 600 },
      { x: 690, y: 770 },
      { x: 490, y: 770 },
    ];
    g.fillPoints(stand, true).strokePoints(stand, true);
    g.fillRoundedRect(left, CANDLE.bottom, right - left, 48, 22).strokeRoundedRect(left, CANDLE.bottom, right - left, 48, 22);
    g.lineStyle(5, Palette.woodDark, 1).lineBetween(left + 30, CANDLE.bottom + 24, right - 30, CANDLE.bottom + 24);
  }

  /** Point at the next candle: the e2e target, and the soft glow in Easy. */
  private markNext(): void {
    const i = this.game.next;
    if (i === undefined) {
      this.halo?.setVisible(false);
      return;
    }
    this.s.setTarget(candleX(i), CANDLE.bottom - CANDLE.h / 2);
    this.halo?.setPosition(candleX(i), flameY - 26);
  }

  private light(i: number): void {
    if (this.s.locked) return;
    const out = this.game.light(i);
    const next = this.game.next;
    this.s.feedback(out, {
      say: line('kwanzaa.kinara.hint'),
      show: () => next !== undefined && this.s.glow(candleX(next), CANDLE.bottom - CANDLE.h / 2, 110),
    });
    if (out.verdict === 'wrong') this.s.shake(this.candles[i]);
    if (out.verdict !== 'right') return;
    this.s.tweens.add({ targets: this.flames[i], scale: 1, duration: 420, ease: 'Back.easeOut' });
    this.s.tweens.add({ targets: this.flames[i], angle: { from: -4, to: 4 }, duration: 500, yoyo: true, repeat: -1, delay: 420 });
    const day = this.game.day;
    this.markNext();
    if (out.done) {
      // Let the seventh day's line play, then the star.
      this.s.locked = true;
      const end = () => {
        if (this.finished) return;
        this.finished = true;
        this.s.finish(line('kwanzaa.kinara.done'));
      };
      this.s.sayChain([DAY[day]], end);
      this.s.time.delayedCall(8000, end);
      return;
    }
    this.s.say(DAY[day]);
    this.s.locked = true;
    this.s.time.delayedCall(700, () => (this.s.locked = false));
  }
}
