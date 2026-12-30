import Phaser from 'phaser';
import { line } from '../../content';
import { PresentsGame, type Present } from '../../core/activities/presents';
import { Palette } from '../../core/palette';
import type { ActivityScene, ActivityView } from './ActivityScene';
import { COLOR, drawPresent } from './shapes';
import { tapZone } from './common';

const TARGET = { x: 590, y: 400, w: 160, h: 128 };
const CHOICE_Y = 660;

/** Find the present that matches the one on the table. */
export class PresentsView implements ActivityView {
  private readonly game: PresentsGame;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private choiceAt: { x: number; y: number }[] = [];

  constructor(private readonly s: ActivityScene) {
    this.game = new PresentsGame(s.mode, s.rng);
    // A little table under the present to match.
    const t = s.add.graphics();
    t.fillStyle(Palette.wood, 1).fillRoundedRect(430, 474, 320, 26, 10);
    t.lineStyle(5, Palette.ink, 1).strokeRoundedRect(430, 474, 320, 26, 10);
    t.fillStyle(Palette.woodDark, 1).fillRect(460, 500, 20, 60).fillRect(700, 500, 20, 60);
    s.setQuestion([s.shortAsk]);
    this.showRound();
  }

  intro(): string[] {
    return [this.s.mode !== 'hard' ? line('christmas.presents.intro') : line('christmas.presents.intro-hard')];
  }

  private draw(p: Present, x: number, y: number, w: number, h: number): Phaser.GameObjects.Graphics {
    const g = this.s.add.graphics({ x, y });
    drawPresent(g, 0, 0, w, h, COLOR[p.paper], COLOR[p.bow]);
    return g;
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    const r = this.game.current;
    if (!r) return;
    const target = this.draw(r.target, TARGET.x, TARGET.y, TARGET.w, TARGET.h);
    target.setScale(0);
    this.s.tweens.add({ targets: target, scale: 1, duration: 300, ease: 'Back.easeOut' });
    this.roundObjects.push(target);
    const gap = r.choices.length === 3 ? 260 : 220;
    this.choiceAt = r.choices.map((p, i) => {
      const x = 590 + (i - (r.choices.length - 1) / 2) * gap;
      const g = this.draw(p, x, CHOICE_Y, 130, 104);
      const zone = tapZone(this.s, x, CHOICE_Y - 10, 170, 170, () => this.pick(i, g)).setName(`present-${i}`);
      this.roundObjects.push(g, zone);
      return { x, y: CHOICE_Y };
    });
    const at = this.choiceAt[this.game.answerIndex];
    this.s.setTarget(at.x, at.y);
  }

  private pick(i: number, g: Phaser.GameObjects.Graphics): void {
    if (this.s.locked) return;
    const answer = this.choiceAt[this.game.answerIndex];
    const out = this.game.pick(i);
    const hint = this.game.lastMismatch === 'bow' ? line('christmas.presents.hint.bow') : line('christmas.presents.hint.paper');
    this.s.feedback(out, { say: hint, show: () => answer && this.s.glow(answer.x, answer.y - 10, 95) });
    if (out.verdict === 'wrong') this.s.shake(g);
    if (out.verdict !== 'right') return;
    // The twin hops up next to its match, then both slide off under the tree.
    this.s.locked = true;
    g.setDepth(5);
    this.s.tweens.add({ targets: g, x: TARGET.x + 10, y: TARGET.y + 10, scale: 1.15, duration: 420, ease: 'Quad.easeOut' });
    if (out.done) {
      this.s.locked = false;
      this.s.finish(line('christmas.presents.done'));
      return;
    }
    this.s.praise();
    this.s.time.delayedCall(1000, () => {
      this.s.locked = false;
      this.showRound();
      // A new present on the table: "Find the same present." is heard before one takes a tap.
      this.s.hear([this.s.shortAsk]);
    });
  }
}
