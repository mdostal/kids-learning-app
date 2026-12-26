import Phaser from 'phaser';
import { line } from '../../../content';
import { CountTap } from '../../../core/activities/numbers/games';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { numberStyle, tapZone } from '../common';
import { addPicture, checkMark, Points, sayThenRun } from '../letters/kit';
import { choiceRow, isCalm, numberLine, type ChoiceRow } from './kit';
import { CHOICE, CRAB, crabCell } from './layout';
import { BAR_NOTE, NOTE_SIZE, QuestionNote } from '../questionNote';
import { thereAndBack } from '../../steady';

/**
 * Count and tap (MA-01): crabs on the rocks. Tap each crab to count it (Nubbin
 * says the number and the crab keeps it on a little shell badge; a crab
 * counts only once), then tap how many.
 */
export class CountTapView implements ActivityView {
  private readonly game: CountTap;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private crabs: { img: Phaser.GameObjects.Image; at: { x: number; y: number } }[] = [];
  private row: ChoiceRow | null = null;
  private readonly note: QuestionNote;

  constructor(private readonly s: ActivityScene) {
    this.game = new CountTap(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.setInstruction(line('cove.count-tap.ask'));
    // "This many crabs = ?"
    this.note = new QuestionNote(s, BAR_NOTE, NOTE_SIZE.bar, (x, y, size) => addPicture(s, Tex.Crab, x, y, size, size));
    this.showRound();
  }

  intro(): string[] {
    return [line('cove.count-tap.intro')];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    const r = this.game.current;
    if (!r) return;
    markState('count', 0);
    markState('crabs', r.n);
    this.note.ask();
    const messy = this.game.config.messy;
    this.crabs = r.cells.map((cell, i) => {
      const at = crabCell(cell);
      // A messy group (L3): crabs scattered over the rocks and turned this way and that (spots stay 24 px apart).
      const img = addPicture(this.s, Tex.Crab, at.x, at.y, CRAB.width, CRAB.height).setName(`crab-${i}`);
      if (messy) img.setAngle((this.s.rng() - 0.5) * 30);
      const zone = tapZone(this.s, at.x, at.y, CRAB.width, CRAB.height, () => this.tapCrab(i));
      this.roundObjects.push(img, zone);
      return { img, at };
    });
    this.row = choiceRow(this.s, r.choices, this.game.answers, (k) => this.answer(k));
    this.roundObjects.push(...this.row.objects);
    this.points.set(this.game.points);
    this.updateTarget();
  }

  private tapCrab(i: number): void {
    if (this.s.locked) return;
    const crab = this.crabs[i];
    const k = this.game.countCrab(i);
    if (k === null) {
      // Already counted: it just wiggles its claws, no number.
      if (crab) this.s.pop(crab.img);
      return;
    }
    markState('count', k);
    // The note's box counts up with the taps.
    this.note.set(k);
    // The crab keeps its number on a little badge, so it is plain which ones are counted.
    const badge = this.s.add.graphics({ x: crab.at.x + 36, y: crab.at.y - 36 });
    badge.fillStyle(Palette.sun, 1).fillCircle(0, 0, 22);
    badge.lineStyle(4, Palette.ink, 1).strokeCircle(0, 0, 22);
    const num = this.s.add.text(crab.at.x + 36, crab.at.y - 36, String(k), numberStyle(26)).setOrigin(0.5);
    this.roundObjects.push(badge, num);
    if (!isCalm(this.s)) thereAndBack(this.s, crab.img, { y: crab.at.y - 16 }, { duration: 120 });
    const r = this.game.current!;
    // Asked only while the answer is still wanted: a quick child has answered before the number is said, and
    // this step's backup timer then spoke "How many crabs?" over the next round, or over the game's last words.
    if (k === r.n)
      sayThenRun(this.s, [numberLine(k)], () => {
        if (!this.s.locked && this.game.current === r) this.s.say(line('cove.count-tap.ask'));
      });
    else this.s.say(numberLine(k));
    this.updateTarget();
  }

  private answer(k: number): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r || !this.row) return;
    const row = this.row;
    const out = this.game.answer(k);
    this.s.feedback(out, {
      say: line('cove.count-tap.again'),
      show: () => {
        const at = row.at(r.n);
        this.s.glow(at.x, at.y, CHOICE.width / 2 + 16);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(row.button(k));
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    this.s.pop(row.button(k));
    this.note.found(r.n, isCalm(this.s));
    checkMark(this.s, row.at(k).x, row.at(k).y - 110);
    if (out.done) {
      sayThenRun(this.s, [numberLine(r.n)], () => this.s.finish(line('cove.count-tap.done')));
      return;
    }
    this.s.praise();
    this.s.time.delayedCall(1100, () =>
      sayThenRun(this.s, [numberLine(r.n)], () => {
        this.s.locked = false;
        this.showRound();
        this.s.say(line('cove.count-tap.intro'));
      }),
    );
  }

  /** For the e2e tests: the next crab to count, then the right number. */
  private updateTarget(): void {
    const r = this.game.current;
    if (!r || !this.row) return;
    const next = this.game.nextCrab;
    if (next !== null) this.s.setTarget(this.crabs[next].at.x, this.crabs[next].at.y);
    else this.s.setTarget(this.row.at(r.n).x, this.row.at(r.n).y);
  }
}
