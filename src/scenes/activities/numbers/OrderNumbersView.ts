import Phaser from 'phaser';
import { line } from '../../../content';
import { OrderNumbers } from '../../../core/activities/numbers/sense';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { numberStyle } from '../common';
import { addPicture, checkMark, Points, sayThenRun } from '../letters/kit';
import { isCalm, numberLine } from './kit';
import { BALL, ballAt, SEAL, slotAt, type Pt } from './layout';
import { pointerTravel } from '../../hiDpi';
import { thereAndBack } from '../../steady';

interface Ball {
  n: number;
  box: Phaser.GameObjects.Container;
  home: Pt;
}

/**
 * Small to big (MA-12): seals balance number balls on their noses. Put the
 * balls in the row along the bottom, smallest first (L3 biggest first). Tap a
 * ball to send it to the next place, or drag it down to the row. The seals
 * clap when the row is done.
 */
export class OrderNumbersView implements ActivityView {
  private readonly game: OrderNumbers;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private balls: Ball[] = [];
  private seals: Phaser.GameObjects.Image[] = [];

  constructor(private readonly s: ActivityScene) {
    this.game = new OrderNumbers(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.input.dragDistanceThreshold = 12;
    s.input.on(Phaser.Input.Events.DRAG, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container, x: number, y: number) => {
      if (this.s.locked) return;
      obj.setPosition(x, y).setDepth(20);
    });
    s.input.on(Phaser.Input.Events.DRAG_END, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container) => this.drop(obj));
    s.setInstruction(this.introLine());
    s.setQuestion(this.ask());
    this.showRound();
  }

  intro(): string[] {
    return [this.introLine()];
  }

  private get down(): boolean {
    return this.game.config.order === 'down';
  }

  /** Each round's question: "Put the numbers in order."; where the biggest comes first, the line that says so. */
  private ask(): string[] {
    return [this.down ? this.introLine() : this.s.shortAsk];
  }

  private introLine(): string {
    return this.down ? line('cove.order-numbers.intro.down') : line('cove.order-numbers.intro');
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    markState('balls', r.balls.join(','));
    const n = r.balls.length;
    // The empty places in the row: dashed rings on the sand.
    const row = this.s.add.graphics();
    row.fillStyle(Palette.earth, 1).fillRoundedRect(70, 590, 1040, 160, 30);
    r.sorted.forEach((_, i) => {
      const p = slotAt(i, n);
      row.lineStyle(5, Palette.cream, 1);
      for (let a = 0; a < 16; a += 2) row.beginPath().arc(p.x, p.y, BALL.width / 2, (a * Math.PI) / 8, ((a + 1) * Math.PI) / 8).strokePath();
    });
    this.roundObjects.push(row);
    this.seals = r.balls.map((_, i) => {
      const p = ballAt(i, n);
      return addPicture(this.s, Tex.Seal, p.x, p.y + SEAL.dy, SEAL.width, SEAL.height).setName(`seal-${i}`);
    });
    this.roundObjects.push(...this.seals);
    this.balls = r.balls.map((k, i) => {
      const home = ballAt(i, n);
      const g = this.s.add.graphics();
      const fill = [Palette.coral, Palette.sun, Palette.leaf, Palette.lilac, Palette.sky][i % 5];
      g.fillStyle(fill, 1).fillCircle(0, 0, BALL.width / 2);
      g.lineStyle(4, Palette.ink, 1).strokeCircle(0, 0, BALL.width / 2);
      g.fillStyle(Palette.white, 1).fillCircle(0, 0, 40);
      const num = this.s.add.text(0, 2, String(k), numberStyle(k >= 10 ? 46 : 54)).setOrigin(0.5);
      const box = this.s.add.container(home.x, home.y, [g, num]).setSize(BALL.width, BALL.height).setName(`ball-${k}`);
      box.setInteractive({ useHandCursor: true, draggable: true });
      const ball = { n: k, box, home };
      box.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (p: Phaser.Input.Pointer) => {
        if (pointerTravel(p) < 12) this.place(ball);
      });
      this.roundObjects.push(box);
      return ball;
    });
    this.points.set(this.game.points);
    this.updateTarget();
  }

  private drop(obj: Phaser.GameObjects.Container): void {
    const ball = this.balls.find((b) => b.box === obj);
    if (!ball || this.s.locked || this.game.isPlaced(ball.n)) return;
    // Anywhere on the row counts: the ball goes to the next place.
    if (obj.y > 560) this.place(ball);
    else this.goHome(ball);
  }

  private goHome(ball: Ball): void {
    this.s.tweens.add({ targets: ball.box, x: ball.home.x, y: ball.home.y, duration: 220, ease: 'Quad.easeOut', onComplete: () => ball.box.setDepth(0) });
  }

  private place(ball: Ball): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const slot = this.game.placed;
    const next = this.game.next;
    const out = this.game.place(ball.n);
    if (out.verdict === 'ignored') return;
    this.s.feedback(out, {
      // Every ball goes to the next place in the row: the answer is the ball.
      answer: ball.n,
      say: this.down ? line('cove.order-numbers.again.down') : line('cove.order-numbers.again'),
      show: () => {
        const right = this.balls.find((b) => b.n === next);
        if (right) this.s.glow(right.home.x, right.home.y, BALL.width / 2 + 10);
      },
    });
    if (out.verdict === 'wrong') {
      this.goHome(ball);
      this.s.time.delayedCall(240, () => this.s.shake(ball.box));
      return;
    }
    ball.box.disableInteractive();
    this.points.set(this.game.points);
    const p = slotAt(slot, r.sorted.length);
    this.s.tweens.add({ targets: ball.box, x: p.x, y: p.y, duration: 260, ease: 'Quad.easeOut', onComplete: () => ball.box.setDepth(5) });
    if (!out.roundDone) {
      this.s.say(numberLine(ball.n));
      this.updateTarget();
      return;
    }
    this.s.locked = true;
    this.s.clearTarget();
    this.s.time.delayedCall(350, () => {
      checkMark(this.s, 590, 500);
      this.clap();
      sayThenRun(this.s, r.sorted.map(numberLine), () => {
        if (out.done) {
          this.s.finish(line('cove.order-numbers.done'));
          return;
        }
        this.s.praise();
        this.s.time.delayedCall(900, () => {
          this.s.locked = false;
          this.showRound();
          // New number balls: the question is heard before a ball can be moved.
          this.s.hear(this.ask());
        });
      });
    });
  }

  /** The seals bob up and down. */
  private clap(): void {
    if (isCalm(this.s)) return;
    this.seals.forEach((seal, i) => thereAndBack(this.s, seal, { y: (rest) => rest - 24 }, { duration: 160, repeat: 2, delay: i * 60 }));
  }

  /** For the e2e tests: the ball that goes next (a tap sends it to the row). */
  private updateTarget(): void {
    const ball = this.balls.find((b) => b.n === this.game.next);
    if (ball) this.s.setTarget(ball.home.x, ball.home.y);
  }
}
