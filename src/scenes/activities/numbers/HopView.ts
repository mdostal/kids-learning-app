import Phaser from 'phaser';
import { line } from '../../../content';
import { FlyAway, HopIn } from '../../../core/activities/numbers/games';
import type { HopOp } from '../../../core/activities/numbers/hop';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { addPicture, checkMark, Points, sayThenRun } from '../letters/kit';
import { choiceRow, isCalm, numberLine, type ChoiceRow } from './kit';
import { CHOICE, critterAt, OFFSTAGE } from './layout';
import { BAR_NOTE, NOTE_SIZE, QuestionNote } from '../questionNote';

const CRITTER = 80;

/** The words for each story: frogs hopping onto a log, or birds flying off a wire. */
const WORDS: Record<HopOp, { intro: string; story: string; ask: string; again: string; done: string }> = {
  add: {
    intro: line('cove.hop-in.intro'),
    story: line('cove.hop-in.story'),
    ask: line('cove.hop-in.ask'),
    again: line('cove.hop-in.again'),
    done: line('cove.hop-in.done'),
  },
  take: {
    intro: line('cove.fly-away.intro'),
    story: line('cove.fly-away.story'),
    ask: line('cove.fly-away.ask'),
    again: line('cove.fly-away.again'),
    done: line('cove.fly-away.done'),
  },
};

/** The count-along hint: one critter (and one number in the note) this often. */
const COUNT_STEP = 500;

/**
 * Hop in (MA-05) and fly away (MA-06), on the hop-counting engine
 * (src/core/activities/numbers/hop.ts). Nubbin tells a little story: some
 * frogs sit on the log (birds on the wire), then more hop on (some fly
 * away) one at a time while Nubbin counts the hops. Then the child taps how
 * many there are now. Calm makes the hops happen at once.
 */
export class HopView implements ActivityView {
  private readonly game: HopIn | FlyAway;
  private readonly words: (typeof WORDS)[HopOp];
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private critters: Phaser.GameObjects.Image[] = [];
  private row: ChoiceRow | null = null;
  private readonly note: QuestionNote;
  private bounces: Phaser.Time.TimerEvent[] = [];

  constructor(
    private readonly s: ActivityScene,
    private readonly op: HopOp,
  ) {
    this.game = op === 'add' ? new HopIn(s.mode, s.rng, s.level + 1) : new FlyAway(s.mode, s.rng, s.level + 1);
    this.words = WORDS[op];
    this.points = new Points(s);
    s.setAsk([this.words.ask], true);
    // "This many frogs (or birds) = ?"
    this.note = new QuestionNote(s, BAR_NOTE, NOTE_SIZE.bar, (x, y, size) => addPicture(s, op === 'add' ? Tex.Frog : Tex.Bird, x, y, size, size));
    this.showRound();
  }

  intro(): string[] {
    return [this.words.intro];
  }

  start(): void {
    this.s.locked = true;
    sayThenRun(this.s, [this.words.intro], () => this.tell());
  }

  /** The number of spots on the log or wire this round (the most there ever are). */
  private spots(): number {
    const st = this.game.current!.story;
    return Math.max(st.start, st.answer);
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.critters = [];
    const r = this.game.current;
    if (!r) return;
    const st = r.story;
    const total = this.spots();
    markState('check', 'none');
    markState('story', `${st.op}:${st.start}:${st.change}`);
    this.stopCount();
    this.note.ask();
    markState('critters', st.start);

    // One log (or wire) per row of ten.
    const g = this.s.add.graphics();
    const rows = Math.ceil(total / 10);
    for (let row = 0; row < rows; row++) {
      const y = critterAt(row * 10, total).y + CRITTER / 2 - 4;
      if (this.op === 'add') {
        g.fillStyle(Palette.wood, 1).fillRoundedRect(130, y - 4, 920, 34, 17);
        g.lineStyle(4, Palette.woodDark, 1).strokeRoundedRect(130, y - 4, 920, 34, 17);
      } else {
        g.fillStyle(Palette.woodDark, 1).fillRect(118, y - 40, 14, 120).fillRect(1048, y - 40, 14, 120);
        g.lineStyle(5, Palette.ink, 1).lineBetween(125, y, 1055, y);
      }
    }
    this.roundObjects.push(g);

    const tex = this.op === 'add' ? Tex.Frog : Tex.Bird;
    for (let i = 0; i < st.start; i++) {
      const at = critterAt(i, total);
      const img = addPicture(this.s, tex, at.x, at.y, CRITTER, CRITTER).setName(`critter-${i}`);
      this.critters.push(img);
      this.roundObjects.push(img);
    }

    this.row = choiceRow(this.s, r.choices, this.game.look, (k) => this.answer(k));
    this.roundObjects.push(...this.row.objects);
    this.points.set(this.game.points);
    this.s.clearTarget();
  }

  /** The story: how many to start with, then each hop (or flight) counted, then the question. */
  private tell(): void {
    const r = this.game.current;
    if (!r) return;
    this.s.locked = true;
    this.s.clearTarget();
    const st = r.story;
    sayThenRun(this.s, [this.words.story, numberLine(st.start)], () => this.hop(1));
  }

  private hop(j: number): void {
    const r = this.game.current;
    if (!r) return;
    const st = r.story;
    if (j > st.change) {
      this.s.locked = false;
      // The story is told: "How many frogs are on the log now?" is heard before a number takes a tap.
      this.s.hear([this.words.ask]);
      this.updateTarget();
      return;
    }
    const calm = isCalm(this.s);
    const total = this.spots();
    if (st.op === 'add') {
      const i = st.start + j - 1;
      const at = critterAt(i, total);
      const img = addPicture(this.s, Tex.Frog, calm ? at.x : OFFSTAGE.x, calm ? at.y : OFFSTAGE.y, CRITTER, CRITTER).setName(`critter-${i}`);
      this.critters.push(img);
      this.roundObjects.push(img);
      if (!calm) {
        this.s.tweens.add({ targets: img, x: at.x, duration: 600, ease: 'Sine.easeInOut' });
        // The hop in lands on a new spot, so it is two moves one way (up, then down to its place), not a move there and back.
        this.s.tweens.add({ targets: img, y: at.y - 120, duration: 300, ease: 'Sine.easeOut', onComplete: () => img.scene && this.s.tweens.add({ targets: img, y: at.y, duration: 300, ease: 'Sine.easeIn' }) });
      }
    } else {
      // The last bird on the wire flies away.
      const img = this.critters[st.start - j];
      if (img) {
        if (calm) img.setVisible(false);
        else this.s.tweens.add({ targets: img, x: OFFSTAGE.x, y: OFFSTAGE.y - 260, alpha: 0, duration: 800, ease: 'Sine.easeIn' });
      }
    }
    markState('critters', st.op === 'add' ? st.start + j : st.start - j);
    // Nubbin counts the hops: one, two, three.
    sayThenRun(this.s, [numberLine(j)], () => this.hop(j + 1));
  }

  private answer(k: number): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r || !this.row) return;
    const row = this.row;
    const out = this.game.answer(k);
    this.s.feedback(out, {
      say: this.words.again,
      show: () => {
        const at = row.at(r.story.answer);
        this.s.glow(at.x, at.y, CHOICE.width / 2 + 16);
        // Count along: each one still there gives a little bounce in turn, and the note's box counts up with them,
        // slowly enough to follow.
        const here = this.op === 'add' ? this.critters : this.critters.slice(0, r.story.answer);
        this.stopCount();
        this.bounces = here.map((img, i) => this.s.time.delayedCall(i * COUNT_STEP, () => img.active && this.s.pop(img)));
        this.note.countUp(r.story.answer, 0, COUNT_STEP);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(row.button(k));
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    this.s.pop(row.button(k));
    this.stopCount();
    this.note.found(r.story.answer, isCalm(this.s));
    checkMark(this.s, row.at(k).x, row.at(k).y - 110);
    if (out.done) {
      sayThenRun(this.s, [numberLine(r.story.answer)], () => this.s.finish(this.words.done));
      return;
    }
    sayThenRun(this.s, [numberLine(r.story.answer)], () => {
      this.s.praise();
      this.s.time.delayedCall(1100, () => {
        this.showRound();
        this.tell();
      });
    });
  }

  /** Stop a count-along's bounces (the round is over, or a new count begins). */
  private stopCount(): void {
    this.bounces.forEach((t) => t.remove());
    this.bounces = [];
  }

  /** For the e2e tests: the right number, once the story is told. */
  private updateTarget(): void {
    const r = this.game.current;
    if (!r || !this.row) return;
    const at = this.row.at(r.story.answer);
    this.s.setTarget(at.x, at.y);
  }
}
