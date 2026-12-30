import Phaser from 'phaser';
import { line } from '../../../content';
import { Patterns, type ShopBead } from '../../../core/activities/numbers/shop';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { checkMark, hearThenRun, Points, roundBox, sayThenRun } from '../letters/kit';
import { BEAD_CHOICE, BEAD_SIZE, BEAD_STRING_Y, beadAt, beadChoiceAt, beadTapWidth, type Pt } from './layout';
import { beadLine, drawBead, drawHole, isSoundBead, playBead } from './shop-kit';
import { pointerTravel } from '../../hiDpi';
import { notAnAnswer } from '../cueMarks';

interface Choice {
  bead: ShopBead;
  box: Phaser.GameObjects.Container;
  home: Pt;
}

/**
 * What comes next? (MA-15): a string of shop beads with one gap. Drag the
 * bead that belongs into the gap, or tap it. L3 ends with a clap and stomp
 * pattern: the beads are hands and feet, and each one plays its sound.
 */
export class PatternsView implements ActivityView {
  private readonly game: Patterns;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private choices: Choice[] = [];

  constructor(private readonly s: ActivityScene) {
    this.game = new Patterns(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.input.dragDistanceThreshold = 12;
    s.input.on(Phaser.Input.Events.DRAG, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container, x: number, y: number) => {
      if (this.s.locked) return;
      obj.setPosition(x, y).setDepth(20);
    });
    s.input.on(Phaser.Input.Events.DRAG_END, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container) => this.dragEnd(obj));
    s.setInstruction(line('cove.patterns.intro'));
    s.setQuestion([s.shortAsk]);
    this.showRound(false);
  }

  intro(): string[] {
    return this.game.current?.sound ? [line('cove.patterns.intro'), line('cove.patterns.listen')] : [line('cove.patterns.intro')];
  }

  private gapAt(): Pt {
    const r = this.game.current!;
    return beadAt(r.gap, r.beads.length);
  }

  private showRound(next: boolean): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    markState('pattern', r.beads.map((b, i) => (i === r.gap ? '_' : b)).join(','));
    const n = r.beads.length;
    // The string the beads hang on, then the beads, with a dashed gap.
    const g = this.s.add.graphics();
    const first = beadAt(0, n);
    const last = beadAt(n - 1, n);
    roundBox(g, 590, BEAD_STRING_Y, last.x - first.x + BEAD_SIZE + 60, BEAD_SIZE + 60, Palette.cream, Palette.ink, 30);
    g.lineStyle(6, Palette.earth, 1).lineBetween(first.x - BEAD_SIZE / 2 - 10, BEAD_STRING_Y, last.x + BEAD_SIZE / 2 + 10, BEAD_STRING_Y);
    r.beads.forEach((b, i) => {
      const at = beadAt(i, n);
      if (i === r.gap) drawHole(g, 'circle', at.x, at.y, BEAD_SIZE);
      else drawBead(g, b, at.x, at.y, BEAD_SIZE);
    });
    this.roundObjects.push(g);
    if (r.sound) {
      // Tap a bead on the string to hear it again.
      r.beads.forEach((b, i) => {
        if (i === r.gap) return;
        const at = beadAt(i, n);
        this.roundObjects.push(notAnAnswer(tapZone(this.s, at.x, at.y, beadTapWidth(n), BEAD_SIZE + 20, () => playBead(this.s, b)).setName(`bead-${i}`)));
      });
    }
    this.choices = r.choices.map((bead, i) => {
      const home = beadChoiceAt(i, r.choices.length);
      const bg = this.s.add.graphics();
      roundBox(bg, 0, 0, BEAD_CHOICE.width, BEAD_CHOICE.height, Palette.white, Palette.blue, 26);
      drawBead(bg, bead, 0, 0, 100);
      const box = this.s.add.container(home.x, home.y, [bg]).setSize(BEAD_CHOICE.width, BEAD_CHOICE.height).setName(`bead-choice-${bead}`);
      box.setInteractive({ useHandCursor: true, draggable: true });
      const c = { bead, box, home };
      box.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (p: Phaser.Input.Pointer) => {
        if (pointerTravel(p) < 12) this.pick(c);
      });
      this.roundObjects.push(box);
      return c;
    });
    this.points.set(this.game.points);
    const right = this.choices.find((c) => c.bead === this.game.answer)!;
    this.s.setTarget(right.home.x, right.home.y);
    if (r.sound) this.playString(next ? [line('cove.patterns.listen')] : []);
    // A new row: "Drag the bead that fits." is heard before a bead can be moved.
    else if (next) this.s.hear([this.s.shortAsk]);
  }

  /** Say the pattern, then play it bead by bead up to the gap. */
  private playString(first: string[]): void {
    const r = this.game.current;
    if (!r) return;
    const play = () =>
      r.beads.slice(0, r.gap).forEach((b, i) => {
        this.s.time.delayedCall(i * 420, () => {
          if (this.game.current === r) playBead(this.s, b);
        });
      });
    if (first.length) hearThenRun(this.s, first, play);
    else this.s.time.delayedCall(600, play);
  }

  private dragEnd(obj: Phaser.GameObjects.Container): void {
    const c = this.choices.find((k) => k.box === obj);
    if (!c || this.s.locked) return;
    const gap = this.gapAt();
    if (Math.abs(obj.x - gap.x) < 100 && Math.abs(obj.y - gap.y) < 110) this.pick(c);
    else this.goHome(c);
  }

  private goHome(c: Choice): void {
    this.s.tweens.add({ targets: c.box, x: c.home.x, y: c.home.y, duration: 220, ease: 'Quad.easeOut', onComplete: () => c.box.setDepth(0) });
  }

  private pick(c: Choice): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const answer = this.game.answer!;
    if (isSoundBead(c.bead)) playBead(this.s, c.bead);
    const out = this.game.pick(c.bead);
    if (out.verdict === 'ignored') return;
    const gap = beadAt(r.gap, r.beads.length);
    this.s.feedback(out, {
      // Every bead is put in the one gap: the answer is the bead.
      answer: this.choices.indexOf(c),
      say: line('cove.patterns.again'),
      show: () => {
        const right = this.choices.find((k) => k.bead === answer);
        if (right) this.s.glow(right.home.x, right.home.y, BEAD_CHOICE.width / 2);
        this.s.glow(gap.x, gap.y, BEAD_SIZE / 2 + 10);
      },
    });
    if (out.verdict === 'wrong') {
      this.goHome(c);
      this.s.time.delayedCall(240, () => this.s.shake(c.box));
      return;
    }
    this.s.locked = true;
    this.s.clearTarget();
    c.box.disableInteractive();
    this.points.set(this.game.points);
    // The bead flies into the gap and shrinks to fit the string.
    this.s.tweens.add({ targets: c.box, x: gap.x, y: gap.y, scale: BEAD_SIZE / 100, duration: 260, ease: 'Quad.easeOut' });
    this.s.time.delayedCall(320, () => {
      checkMark(this.s, gap.x, gap.y - 110);
      const said = isSoundBead(answer) ? [beadLine(answer as 'clap' | 'stomp')] : [];
      sayThenRun(this.s, said, () => {
        if (out.done) {
          this.s.finish(line('cove.patterns.done'));
          return;
        }
        this.s.praise();
        this.s.time.delayedCall(900, () => {
          this.s.locked = false;
          this.showRound(true);
        });
      });
    });
  }
}
