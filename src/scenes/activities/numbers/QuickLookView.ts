import Phaser from 'phaser';
import { line } from '../../../content';
import { lookMs, QuickLook } from '../../../core/activities/numbers/sense';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { addPicture, checkMark, Points, sayThenRun } from '../letters/kit';
import { choiceRow, isCalm, numberLine, type ChoiceRow } from './kit';
import { QUICK_DOT_R, shellDot, TURTLE } from './layout';
import { BAR_NOTE, NOTE_SIZE, QuestionNote } from '../questionNote';
import { notAnAnswer } from '../cueMarks';

/**
 * Quick look (MA-03): dots show on the turtle's shell for a moment, then it
 * tucks them away. Tap how many there were. Tapping the turtle peeks again,
 * as often as the child likes; the look lasts 2 s, twice that in calm mode.
 */
export class QuickLookView implements ActivityView {
  private readonly game: QuickLook;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private turtle: Phaser.GameObjects.Image | null = null;
  private dots: Phaser.GameObjects.Graphics | null = null;
  private row: ChoiceRow | null = null;
  private hide: Phaser.Time.TimerEvent | null = null;
  private readonly note: QuestionNote;

  constructor(private readonly s: ActivityScene) {
    this.game = new QuickLook(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.setInstruction(line('cove.quick-look.intro'));
    s.setQuestion([s.shortAsk]);
    // "This many on the turtle = ?": the turtle, not a dot (one dot would read as the number one).
    this.note = new QuestionNote(s, BAR_NOTE, NOTE_SIZE.bar, (x, y, size) => addPicture(s, Tex.Turtle, x, y, size, size));
    this.showRound();
  }

  intro(): string[] {
    return [line('cove.quick-look.intro')];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    markState('dots', String(r.n));
    this.note.ask();
    this.turtle = addPicture(this.s, Tex.Turtle, TURTLE.x, TURTLE.y, TURTLE.width, TURTLE.height).setName('turtle');
    const g = this.s.add.graphics().setName('shell-dots');
    for (const d of r.dots) {
      const p = shellDot(d);
      g.fillStyle(Palette.cream, 1).fillCircle(p.x, p.y, QUICK_DOT_R);
      g.lineStyle(3, Palette.ink, 1).strokeCircle(p.x, p.y, QUICK_DOT_R);
    }
    this.dots = g;
    this.row = choiceRow(this.s, r.choices, this.game.look, (k) => this.answer(k));
    this.roundObjects.push(this.turtle, g, notAnAnswer(tapZone(this.s, TURTLE.x, TURTLE.y, TURTLE.width, TURTLE.height, () => this.peek()).setName('turtle-zone')), ...this.row.objects);
    this.points.set(this.game.points);
    this.show();
    this.s.setTarget(this.row.at(r.n).x, this.row.at(r.n).y);
  }

  /** The dots show, then the turtle tucks them away. */
  private show(): void {
    if (!this.dots || !this.turtle) return;
    this.hide?.remove();
    this.dots.setVisible(true).setAlpha(1);
    markState('shell', 'open');
    const dots = this.dots;
    this.hide = this.s.time.delayedCall(lookMs(isCalm(this.s)), () => {
      if (!dots.active) return;
      markState('shell', 'tucked');
      if (isCalm(this.s)) dots.setVisible(false);
      else this.s.tweens.add({ targets: dots, alpha: 0, duration: 300, onComplete: () => dots.setVisible(false) });
    });
  }

  private peek(): void {
    if (this.s.locked || !this.game.peek()) return;
    if (this.turtle) this.s.pop(this.turtle);
    this.s.say(line('cove.quick-look.peek'));
    this.show();
  }

  private answer(k: number): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r || !this.row) return;
    const row = this.row;
    const out = this.game.answer(k);
    this.s.feedback(out, {
      say: line('cove.quick-look.again'),
      show: () => {
        this.show();
        const at = row.at(r.n);
        this.s.glow(at.x, at.y, 90);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(row.button(k));
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    this.s.pop(row.button(k));
    this.note.found(r.n, isCalm(this.s));
    // The dots come back so the child sees the amount they named.
    this.show();
    checkMark(this.s, row.at(k).x, row.at(k).y);
    sayThenRun(this.s, [numberLine(r.n)], () => {
      if (out.done) {
        this.s.finish(line('cove.quick-look.done'));
        return;
      }
      this.s.praise();
      this.s.time.delayedCall(900, () => {
        this.s.locked = false;
        this.showRound();
        // New dots: "How many dots?" is heard before a number takes a tap.
        this.s.hear([this.s.shortAsk]);
      });
    });
  }
}
