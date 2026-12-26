import Phaser from 'phaser';
import { line } from '../../../content';
import { Balance, weightOf } from '../../../core/activities/numbers/shop';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { numberStyle, tapZone } from '../common';
import { addPicture, checkMark, Points, roundBox, sayThenRun } from '../letters/kit';
import { balanceAskCard } from './askCard';
import { balanceAgainLine } from './hintLines';
import { choiceRow, isCalm, numberLine, type ChoiceRow } from './kit';
import { BALANCE_BEAM_Y, orderThingAt, PAN_THING, PANS, WEIGHT, WEIGHT_CHOICE_Y, type Pt } from './layout';

/** The pictures for the things to weigh (all already in the app). */
const THING_TEX: Record<string, (typeof Tex)[keyof typeof Tex]> = {
  pin: Tex.WordPin,
  pen: Tex.WordPen,
  hat: Tex.WordHat,
  cup: Tex.WordCup,
  duck: Tex.WordDuck,
  cake: Tex.WordCake,
  watermelon: Tex.WordWatermelon,
  pig: Tex.WordPig,
  dog: Tex.WordDog,
};

/** How far the heavier pan sinks. */
const TIP = 46;

/**
 * Heavier or lighter (MA-20): a balance, the same stand as make ten. L1 two
 * things on the pans; it tips, and the child taps the heavier (or lighter)
 * one. L2 three things on a table: tap them lightest to heaviest. L3 two
 * number weights on the left pan; tap the weight that makes it level.
 */
export class BalanceView implements ActivityView {
  private readonly game: Balance;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private left: Phaser.GameObjects.Container | null = null;
  private right: Phaser.GameObjects.Container | null = null;
  private beam: Phaser.GameObjects.Graphics | null = null;
  private row: ChoiceRow | null = null;
  private things: Phaser.GameObjects.Image[] = [];

  constructor(private readonly s: ActivityScene) {
    this.game = new Balance(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.setInstruction(line('cove.balance.intro'));
    // Nothing is being asked once the game closes.
    s.events.once(Phaser.Scenes.Events.SHUTDOWN, () => markState('askCard', 'none'));
    this.showRound(false);
  }

  intro(): string[] {
    return [line('cove.balance.intro'), ...this.asks()];
  }

  private asks(): string[] {
    const r = this.game.current;
    if (!r) return [];
    if (r.task === 'weights') return [numberLine(r.left[0]), numberLine(r.left[1]), line('cove.balance.ask.weights')];
    if (r.task === 'order') return [line('cove.balance.ask.order')];
    return [r.ask === 'heavier' ? line('cove.balance.ask.heavier') : line('cove.balance.ask.lighter')];
  }

  private showRound(ask: boolean): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.left = this.right = this.beam = this.row = null;
    this.things = [];
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    markState('balance', r.task === 'weights' ? r.left.join('+') : r.things.join(','));
    if (r.task === 'order') this.drawTable();
    else this.drawBalance();
    // Heavier or lighter: the pans look the same either way, so a card under the name plate shows which.
    // Its little balance is drawn one fixed way: tipped like the big one, its hand was over the answer.
    if (r.task === 'heavier') this.roundObjects.push(...balanceAskCard(this.s, r.ask));
    markState('askCard', r.task === 'heavier' ? r.ask : 'none');
    this.points.set(this.game.points);
    this.updateTarget();
    // The guide button says this round's own question again, after the game's opening line.
    this.s.setAsk(this.asks());
    if (ask) this.s.sayChain(this.asks());
  }

  /** The stand, the beam and two pans; things or weights in the pans. */
  private drawBalance(): void {
    const r = this.game.current!;
    const stand = this.s.add.graphics();
    stand.fillStyle(Palette.wood, 1).fillRoundedRect(575, BALANCE_BEAM_Y, 30, 320, 8);
    stand.lineStyle(5, Palette.ink, 1).strokeRoundedRect(575, BALANCE_BEAM_Y, 30, 320, 8);
    stand.fillStyle(Palette.woodDark, 1).fillRoundedRect(490, BALANCE_BEAM_Y + 310, 200, 26, 10);
    stand.lineStyle(5, Palette.ink, 1).strokeRoundedRect(490, BALANCE_BEAM_Y + 310, 200, 26, 10);
    this.beam = this.s.add.graphics();
    this.roundObjects.push(stand, this.beam);
    const leftParts = this.pan(PANS.left);
    const rightParts = this.pan(PANS.right);
    if (r.task === 'heavier') {
      r.things.forEach((t, i) => {
        const at = i === 0 ? PANS.left : PANS.right;
        const img = addPicture(this.s, THING_TEX[t], at.x, at.y - 70, PAN_THING.width - 30, PAN_THING.height - 30).setName(`thing-${t}`);
        this.things.push(img);
        (i === 0 ? leftParts : rightParts).push(img);
      });
    } else {
      leftParts.push(this.weight(r.left[0], PANS.left.x - 62, PANS.left.y - 60), this.weight(r.left[1], PANS.left.x + 62, PANS.left.y - 60));
    }
    this.left = this.s.add.container(0, 0, leftParts);
    this.right = this.s.add.container(0, 0, rightParts);
    this.roundObjects.push(this.left, this.right);
    if (r.task === 'heavier') {
      [PANS.left, PANS.right].forEach((at, i) => {
        this.roundObjects.push(tapZone(this.s, at.x, at.y - 60 + this.tilt()[i], PAN_THING.width, PAN_THING.height, () => this.tap(i)).setName(`pan-${i}`));
      });
    } else {
      this.row = choiceRow(this.s, r.choices, 'numerals', (k) => this.weigh(k), WEIGHT_CHOICE_Y);
      this.roundObjects.push(...this.row.objects);
    }
    this.lean(this.tilt(), false);
  }

  /** How far each pan sits below level: [left, right]. */
  private tilt(): [number, number] {
    const r = this.game.current!;
    if (r.task === 'weights') return [TIP, -TIP];
    const d = Math.sign(weightOf(r.things[0]) - weightOf(r.things[1])) * TIP;
    return [d, -d];
  }

  /** A pan hanging from strings: a shallow bowl. */
  private pan(at: Pt): Phaser.GameObjects.GameObject[] {
    const g = this.s.add.graphics();
    g.lineStyle(3, Palette.ink, 1).lineBetween(at.x, BALANCE_BEAM_Y + 10, at.x - 110, at.y);
    g.lineBetween(at.x, BALANCE_BEAM_Y + 10, at.x + 110, at.y);
    g.fillStyle(Palette.silver, 1).fillRoundedRect(at.x - 130, at.y - 6, 260, 34, 16);
    g.lineStyle(5, Palette.ink, 1).strokeRoundedRect(at.x - 130, at.y - 6, 260, 34, 16);
    return [g];
  }

  /** A number weight: a little iron block with a handle and its number. */
  private weight(n: number, x: number, y: number): Phaser.GameObjects.Container {
    const g = this.s.add.graphics();
    g.lineStyle(10, Palette.ink, 1).strokeCircle(0, -WEIGHT.height / 2 + 4, 16);
    g.fillStyle(Palette.night, 1).fillPoints(
      [new Phaser.Math.Vector2(-WEIGHT.width / 2 + 14, -WEIGHT.height / 2 + 14), new Phaser.Math.Vector2(WEIGHT.width / 2 - 14, -WEIGHT.height / 2 + 14), new Phaser.Math.Vector2(WEIGHT.width / 2, WEIGHT.height / 2), new Phaser.Math.Vector2(-WEIGHT.width / 2, WEIGHT.height / 2)],
      true,
    );
    const t = this.s.add.text(0, 8, String(n), numberStyle(48)).setOrigin(0.5).setColor('#ffffff');
    return this.s.add.container(x, y, [g, t]).setName(`weight-${n}`);
  }

  private lean([ly, ry]: [number, number], animate = true): void {
    markState('lean', String(Math.sign(ly)));
    const draw = () => {
      if (!this.beam || !this.left || !this.right) return;
      this.beam.clear();
      this.beam.lineStyle(14, Palette.ink, 1).lineBetween(PANS.left.x, BALANCE_BEAM_Y + this.left.y, PANS.right.x, BALANCE_BEAM_Y + this.right.y);
      this.beam.lineStyle(8, Palette.gold, 1).lineBetween(PANS.left.x, BALANCE_BEAM_Y + this.left.y, PANS.right.x, BALANCE_BEAM_Y + this.right.y);
      this.beam.fillStyle(Palette.sun, 1).fillCircle(590, BALANCE_BEAM_Y, 14);
      this.beam.lineStyle(4, Palette.ink, 1).strokeCircle(590, BALANCE_BEAM_Y, 14);
    };
    if (!this.left || !this.right) return;
    if (!animate || isCalm(this.s)) {
      this.left.setY(ly);
      this.right.setY(ry);
      draw();
      return;
    }
    this.s.tweens.add({ targets: this.left, y: ly, duration: 400, ease: 'Sine.easeInOut', onUpdate: draw });
    this.s.tweens.add({ targets: this.right, y: ry, duration: 400, ease: 'Sine.easeInOut', onUpdate: draw });
  }

  /** L2: three things on a table. */
  private drawTable(): void {
    const r = this.game.current!;
    const g = this.s.add.graphics();
    roundBox(g, 590, orderThingAt(0).y + 110, 980, 36, Palette.wood, Palette.ink, 12);
    this.roundObjects.push(g);
    r.things.forEach((t, i) => {
      const at = orderThingAt(i);
      const img = addPicture(this.s, THING_TEX[t], at.x, at.y, PAN_THING.width, PAN_THING.height).setName(`thing-${t}`);
      this.things.push(img);
      this.roundObjects.push(img, tapZone(this.s, at.x, at.y, PAN_THING.width + 20, PAN_THING.height + 20, () => this.tap(i)).setName(`thing-zone-${i}`));
    });
  }

  /** Where thing i is now (pans move with the beam). */
  private thingAt(i: number): Pt {
    const r = this.game.current!;
    if (r.task === 'order') return orderThingAt(i);
    const pan = i === 0 ? PANS.left : PANS.right;
    return { x: pan.x, y: pan.y - 70 + this.tilt()[i] };
  }

  private tap(i: number): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const answer = this.game.answer;
    // Where the thing is now: a right tap moves the game on to the next round.
    const at = this.thingAt(i);
    const out = this.game.tap(i);
    if (out.verdict === 'ignored') return;
    this.s.feedback(out, {
      say: balanceAgainLine(r),
      show: () => {
        const at = this.thingAt(answer);
        this.s.glow(at.x, at.y, PAN_THING.width / 2);
      },
    });
    if (out.verdict === 'wrong') {
      this.s.shake(this.things[i]);
      return;
    }
    this.points.set(this.game.points);
    this.s.pop(this.things[i]);
    if (r.task === 'order') {
      const place = this.game.placed === 0 ? r.things.length : this.game.placed;
      const badge = this.s.add.graphics();
      badge.fillStyle(Palette.white, 1).fillCircle(at.x, at.y + 150, 30).lineStyle(5, Palette.sunDark, 1).strokeCircle(at.x, at.y + 150, 30);
      this.roundObjects.push(badge, this.s.add.text(at.x, at.y + 150, String(place), numberStyle(40)).setOrigin(0.5));
      if (!out.roundDone) {
        this.s.say(numberLine(place));
        this.updateTarget();
        return;
      }
    }
    this.endRound(out.done, at.x, at.y - 120);
  }

  private weigh(k: number): void {
    if (this.s.locked || !this.row) return;
    const r = this.game.current;
    if (!r) return;
    const row = this.row;
    const answer = this.game.answer;
    const out = this.game.weigh(k);
    this.s.feedback(out, {
      say: balanceAgainLine(r),
      show: () => {
        const at = row.at(answer);
        this.s.glow(at.x, at.y, 90);
      },
    });
    if (out.verdict === 'wrong') {
      this.s.shake(row.button(k));
      // The balance wobbles: not level yet.
      if (this.left && this.right && !isCalm(this.s)) {
        const d = k > answer ? -TIP * 2 : TIP / 2;
        this.lean([TIP - d / 2, -TIP + d / 2]);
        this.s.time.delayedCall(450, () => this.lean([TIP, -TIP]));
      }
      return;
    }
    this.points.set(this.game.points);
    // The weight goes on the empty pan and the balance comes level.
    const w = this.weight(k, row.at(k).x, row.at(k).y);
    this.roundObjects.push(w);
    this.s.tweens.add({
      targets: w,
      x: PANS.right.x,
      y: PANS.right.y - 60 - TIP,
      duration: 300,
      ease: 'Quad.easeOut',
      onComplete: () => {
        if (!this.right || !w.active) return;
        w.setPosition(PANS.right.x, PANS.right.y - 60);
        this.right.add(w);
        this.lean([0, 0]);
      },
    });
    this.endRound(out.done, 590, BALANCE_BEAM_Y - 70, [numberLine(k)]);
  }

  private endRound(done: boolean, x: number, y: number, said: string[] = []): void {
    this.s.locked = true;
    this.s.clearTarget();
    this.s.time.delayedCall(350, () => {
      checkMark(this.s, x, y);
      sayThenRun(this.s, said, () => {
        if (done) {
          this.s.finish(line('cove.balance.done'));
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

  /** For the e2e tests: the thing to tap, or the weight that balances. */
  private updateTarget(): void {
    const r = this.game.current;
    if (!r) return;
    const at = r.task === 'weights' ? this.row!.at(this.game.answer) : this.thingAt(this.game.answer);
    this.s.setTarget(at.x, at.y);
  }
}
