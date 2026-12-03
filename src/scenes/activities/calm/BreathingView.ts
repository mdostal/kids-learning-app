import Phaser from 'phaser';
import { line } from '../../../content';
import { BreathingBuddy } from '../../../core/activities/calm/breathing';
import { Palette } from '../../../core/palette';
import { BREATH } from '../../../core/tune';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { addPicture, Points } from '../letters/kit';
import { isCalm } from '../numbers/kit';
import { BALLOON, BALLOON_AT, NUBBIN_AT, breathDotAt } from './layout';

type Phase = 'wait' | 'in' | 'out' | 'done';

/**
 * Breathing buddy (CA-08): Nubbin holds a balloon. Tap it to start; then it
 * grows slowly while Nubbin says "breathe in" and shrinks for "and out"
 * (src/core/tune.ts BREATH). The grown-up picks 3, 5 or 10 breaths. Nothing
 * flashes and nothing can go wrong; one dot fills per breath.
 */
export class BreathingView implements ActivityView {
  private readonly game: BreathingBuddy;
  private readonly points: Points;
  private readonly balloon: Phaser.GameObjects.Container;
  private readonly string: Phaser.GameObjects.Graphics;
  private readonly dots: Phaser.GameObjects.Graphics;
  private phase: Phase = 'wait';
  private elapsed = 0;

  constructor(private readonly s: ActivityScene) {
    this.game = new BreathingBuddy(s.mode, s.svc.progress.child.breaths);
    this.points = new Points(s);
    s.setInstruction(line('calm.breathe.intro'));
    addPicture(s, Tex.Guide, NUBBIN_AT.x, NUBBIN_AT.y, 210, 255).setName('nubbin');
    this.string = s.add.graphics();
    const g = s.add.graphics();
    // Drawn at full size; the container scales it between small and big.
    g.fillStyle(Palette.skyHigh, 1).fillCircle(0, 0, BALLOON.big);
    g.lineStyle(10, Palette.ink, 1).strokeCircle(0, 0, BALLOON.big);
    g.fillStyle(Palette.white, 0.8).fillEllipse(-BALLOON.big * 0.4, -BALLOON.big * 0.4, BALLOON.big * 0.35, BALLOON.big * 0.22);
    g.fillStyle(Palette.skyHigh, 1).fillTriangle(-18, BALLOON.big - 4, 18, BALLOON.big - 4, 0, BALLOON.big + 22);
    g.lineStyle(8, Palette.ink, 1).strokeTriangle(-18, BALLOON.big + 2, 18, BALLOON.big + 2, 0, BALLOON.big + 22);
    this.balloon = s.add.container(BALLOON_AT.x, BALLOON_AT.y, [g]).setName('balloon');
    tapZone(s, BALLOON_AT.x, BALLOON_AT.y, BALLOON.big * 2, BALLOON.big * 2, () => this.begin());
    this.dots = s.add.graphics();
    this.setSize(BALLOON.small);
    this.drawDots();
    markState('breaths', String(this.game.count));
    markState('breath', 'wait');
    s.setTarget(BALLOON_AT.x, BALLOON_AT.y);
  }

  intro(): string[] {
    return [line('calm.breathe.intro')];
  }

  private setSize(r: number): void {
    this.balloon.setScale(r / BALLOON.big);
    // The string runs from the bottom of the balloon down to Nubbin's paw.
    const g = this.string.clear();
    g.lineStyle(5, Palette.ink, 1);
    g.lineBetween(BALLOON_AT.x, BALLOON_AT.y + r * (1 + 22 / BALLOON.big), NUBBIN_AT.x + 92, NUBBIN_AT.y + 25);
  }

  private drawDots(): void {
    const g = this.dots.clear();
    const n = this.game.count;
    for (let i = 0; i < n; i++) {
      const at = breathDotAt(i, n);
      g.fillStyle(i < this.game.points ? Palette.leaf : Palette.white, 1).fillCircle(at.x, at.y, 14);
      g.lineStyle(4, Palette.ink, 1).strokeCircle(at.x, at.y, 14);
    }
  }

  private begin(): void {
    if (this.s.locked || !this.game.start()) return;
    this.s.clearTarget();
    this.breatheIn();
  }

  private breatheIn(): void {
    this.phase = 'in';
    this.elapsed = 0;
    markState('breath', 'in');
    this.s.say(line('calm.breathe.in'));
  }

  update(deltaMs: number): void {
    if (this.phase !== 'in' && this.phase !== 'out') return;
    this.elapsed += deltaMs;
    const total = this.phase === 'in' ? BREATH.inMs : BREATH.outMs;
    const t = Math.min(1, this.elapsed / total);
    // Smooth start and stop (no jumps), even pace in the middle.
    const eased = (1 - Math.cos(Math.PI * t)) / 2;
    const k = this.phase === 'in' ? eased : 1 - eased;
    // Fewer animations: the same slow pace, but the balloon grows less.
    const [lo, hi] = isCalm(this.s) ? [BALLOON.small + 30, BALLOON.big - 40] : [BALLOON.small, BALLOON.big];
    this.setSize(lo + (hi - lo) * k);
    if (t < 1) return;
    if (this.phase === 'in') {
      this.phase = 'out';
      this.elapsed = 0;
      markState('breath', 'out');
      this.s.say(line('calm.breathe.out'));
      return;
    }
    const out = this.game.breathe();
    this.s.noteRound('first');
    this.points.set(this.game.points);
    this.drawDots();
    if (out.done) {
      this.phase = 'done';
      markState('breath', 'done');
      this.s.finish(line('calm.breathe.done'));
      return;
    }
    this.breatheIn();
  }
}
