import Phaser from 'phaser';
import { line } from '../../content';
import { BEADS, PatternGame, type Bead } from '../../core/activities/pattern';
import { Palette } from '../../core/palette';
import type { ActivityScene, ActivityView } from './ActivityScene';
import { drawBead } from './shapes';
import { tapZone } from './common';

const NAME: Record<Bead, string> = {
  red: line('kwanzaa.pattern.red'),
  black: line('kwanzaa.pattern.black'),
  green: line('kwanzaa.pattern.green'),
};

const STRING_Y = 400;
const BEAD_R = 38;
const CHOICE_Y = 640;
const choiceX = (i: number) => 390 + i * 200;

/** Red, black and green bead patterns: tap the bead that fills the gap. */
export class PatternView implements ActivityView {
  private readonly game: PatternGame;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly choices: Phaser.GameObjects.Graphics[] = [];
  private beadsX: number[] = [];

  constructor(private readonly s: ActivityScene) {
    this.game = new PatternGame(s.mode, s.rng);
    BEADS.forEach((b, i) => {
      const g = s.add.graphics({ x: choiceX(i), y: CHOICE_Y });
      const plate = s.add.graphics();
      plate.fillStyle(Palette.white, 1).fillCircle(choiceX(i), CHOICE_Y, 72);
      plate.lineStyle(6, Palette.snowShade, 1).strokeCircle(choiceX(i), CHOICE_Y, 72);
      drawBead(g, 0, 0, 48, b);
      g.setDepth(1);
      this.choices.push(g);
      tapZone(s, choiceX(i), CHOICE_Y, 140, 140, () => this.pick(b, i)).setName(`bead-${b}`);
    });
    s.setQuestion([s.shortAsk]);
    this.showRound();
  }

  intro(): string[] {
    return [this.s.mode !== 'hard' ? line('kwanzaa.pattern.intro') : line('kwanzaa.pattern.intro-hard')];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    const r = this.game.current;
    if (!r) return;
    const step = Math.min(112, 900 / r.beads.length);
    const left = 590 - ((r.beads.length - 1) * step) / 2;
    this.beadsX = r.beads.map((_, i) => left + i * step);
    const cord = this.s.add.graphics();
    cord.lineStyle(6, Palette.woodDark, 1).lineBetween(left - 60, STRING_Y, left + (r.beads.length - 1) * step + 60, STRING_Y);
    this.roundObjects.push(cord);
    r.beads.forEach((b, i) => {
      const x = this.beadsX[i];
      const g = this.s.add.graphics({ x, y: STRING_Y });
      if (i === r.gap) {
        // The empty spot: a dashed ring that breathes.
        g.lineStyle(6, Palette.ink, 0.7);
        for (let a = 0; a < 12; a++) g.beginPath().arc(0, 0, BEAD_R + 4, (a * Math.PI) / 6, (a * Math.PI) / 6 + Math.PI / 10).strokePath();
        this.s.tweens.add({ targets: g, scale: 1.1, duration: 500, yoyo: true, repeat: -1 });
      } else {
        drawBead(g, 0, 0, BEAD_R, b);
        g.setScale(0);
        this.s.tweens.add({ targets: g, scale: 1, duration: 260, delay: i * 50, ease: 'Back.easeOut' });
      }
      this.roundObjects.push(g);
    });
    const at = BEADS.indexOf(this.game.answer!);
    this.s.setTarget(choiceX(at), CHOICE_Y);
  }

  private pick(b: Bead, i: number): void {
    if (this.s.locked) return;
    const r = this.game.current;
    const answer = this.game.answer;
    const out = this.game.pick(b);
    this.s.feedback(out, { say: line('kwanzaa.pattern.hint'), show: () => answer && r && this.sayAlong(r.beads.slice(0, r.gap), answer) });
    if (out.verdict === 'wrong') this.s.shake(this.choices[i]);
    if (out.verdict !== 'right' || !r) return;
    // The bead hops into the gap.
    const g = this.s.add.graphics({ x: choiceX(i), y: CHOICE_Y }).setDepth(2);
    drawBead(g, 0, 0, BEAD_R, b);
    this.roundObjects.push(g);
    this.s.tweens.add({ targets: g, x: this.beadsX[r.gap], y: STRING_Y, duration: 380, ease: 'Quad.easeOut' });
    this.s.locked = true;
    if (out.done) {
      this.s.time.delayedCall(400, () => this.s.finish(line('kwanzaa.pattern.done')));
      return;
    }
    this.s.praise();
    this.s.time.delayedCall(1100, () => {
      this.s.locked = false;
      this.showRound();
      // A new string of beads: "Which bead fits?" is heard before a bead takes a tap.
      this.s.hear([this.s.shortAsk]);
    });
  }

  /** "Say the colors with me": the guide names the beads up to the gap, then the right bead glows. */
  private sayAlong(before: Bead[], answer: Bead): void {
    const last = before.slice(-4);
    this.s.sayChain([line('kwanzaa.pattern.hint'), ...last.map((b) => NAME[b])]);
    const at = BEADS.indexOf(answer);
    this.s.time.delayedCall(1500 + last.length * 700, () => this.s.glow(choiceX(at), CHOICE_Y, 84));
  }
}
