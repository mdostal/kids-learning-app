import Phaser from 'phaser';
import { line, lineGroup } from '../../../content';
import { SEATS, TenFrame } from '../../../core/activities/numbers/games';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { addPicture, checkMark, Points, roundBox, sayThenRun } from '../letters/kit';
import { choiceRow, drawNumber, isCalm, numberLine, type ChoiceRow } from './kit';
import { ASK_FLAG, BOAT, CHOICE, FILL_CHOICE_Y, HULL, SAIL, SEAT, seatPos } from './layout';

// "Put three friends in the boat." for 1 to 10 (the lines test reads this prefix).
const ASKS = new Set(lineGroup('cove.ten-frame.ask.'));
function askLine(n: number): string {
  const id = `cove.ten-frame.ask.${n}`;
  if (!ASKS.has(id)) throw new Error(`Unknown line id "${id}"`);
  return id;
}

/**
 * Ten-frame boats (MA-04): a boat with 10 seats in two rows of five. L1/L2:
 * tap seats to seat as many friends as the flag shows (they fill left to
 * right, top row first; tapping a friend sends the last one off), then tap
 * the sail. L3: some friends are aboard; tap how many more fill the boat.
 */
export class TenFrameView implements ActivityView {
  private readonly game: TenFrame;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private passengers: Phaser.GameObjects.Image[] = [];
  private boat: Phaser.GameObjects.Container | null = null;
  private sail: Phaser.GameObjects.Container | null = null;
  private row: ChoiceRow | null = null;

  constructor(private readonly s: ActivityScene) {
    this.game = new TenFrame(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.setAsk([this.askNow()], true);
    this.showRound();
  }

  intro(): string[] {
    return [line('cove.ten-frame.intro'), this.askNow()];
  }

  private askNow(): string {
    const r = this.game.current;
    if (!r || r.task === 'fill') return line('cove.ten-frame.fill');
    return askLine(r.answer);
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.passengers = [];
    this.row = null;
    this.sail = null;
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    markState('seated', this.game.seated);

    // The boat: a hull with ten seats (each seat also has a dark edge, so seats read without color).
    const g = this.s.add.graphics();
    roundBox(g, 0, 0, HULL.width, HULL.height, Palette.wood, Palette.woodDark, 60);
    for (let i = 0; i < SEATS; i++) {
      const p = seatPos(i);
      roundBox(g, p.x - BOAT.x, p.y - BOAT.y, SEAT.width, SEAT.height, Palette.cream, Palette.woodDark, 18);
    }
    this.boat = this.s.add.container(BOAT.x, BOAT.y, [g]).setName('boat');
    this.roundObjects.push(this.boat);
    for (let i = 0; i < SEATS; i++) {
      const p = seatPos(i);
      this.roundObjects.push(tapZone(this.s, p.x, p.y, SEAT.width, SEAT.height, () => this.tapSeat(i)).setName(`seat-${i}`));
    }
    for (let i = 0; i < this.game.seated; i++) this.addPassenger(i, false);

    if (r.task === 'make') {
      // The flag says what to seat and how many: a friend, then the numeral with its dots.
      const fg = this.s.add.graphics();
      roundBox(fg, 0, 0, ASK_FLAG.width, ASK_FLAG.height, Palette.white, Palette.coral, 22);
      const friend = addPicture(this.s, Tex.Passenger, 0, ASK_FLAG.friend.y, ASK_FLAG.friend.size, ASK_FLAG.friend.size);
      const number = this.s.add.container(0, ASK_FLAG.number.y, drawNumber(this.s, r.answer, 'both', ASK_FLAG.width, ASK_FLAG.number.height));
      const flag = this.s.add.container(ASK_FLAG.x, ASK_FLAG.y, [fg, friend, number]).setName('ask-flag');
      this.roundObjects.push(flag);
      // The sail: tap it to go.
      const sg = this.s.add.graphics();
      sg.lineStyle(10, Palette.woodDark, 1).lineBetween(-50, -SAIL.height / 2, -50, SAIL.height / 2);
      sg.fillStyle(Palette.white, 1).fillTriangle(-42, -SAIL.height / 2 + 6, -42, SAIL.height / 2 - 30, SAIL.width / 2, SAIL.height / 2 - 30);
      sg.lineStyle(5, Palette.blue, 1).strokeTriangle(-42, -SAIL.height / 2 + 6, -42, SAIL.height / 2 - 30, SAIL.width / 2, SAIL.height / 2 - 30);
      this.sail = this.s.add.container(SAIL.x, SAIL.y, [sg]).setName('sail');
      this.roundObjects.push(this.sail, tapZone(this.s, SAIL.x, SAIL.y, SAIL.width, SAIL.height, () => this.go()).setName('sail-zone'));
    } else {
      this.row = choiceRow(this.s, r.choices, 'both', (k) => this.answer(k), FILL_CHOICE_Y);
      this.roundObjects.push(...this.row.objects);
    }
    this.points.set(this.game.points);
    this.updateTarget();
  }

  private addPassenger(seat: number, hop: boolean): void {
    const p = seatPos(seat);
    const img = addPicture(this.s, Tex.Passenger, p.x, p.y, 96, 96).setName(`passenger-${seat}`);
    this.passengers[seat] = img;
    this.roundObjects.push(img);
    if (hop && !isCalm(this.s)) {
      img.setY(p.y - 40);
      this.s.tweens.add({ targets: img, y: p.y, duration: 200, ease: 'Bounce.easeOut' });
    }
  }

  /** An empty seat seats the next friend; a friend's seat sends the last one off. */
  private tapSeat(i: number): void {
    const r = this.game.current;
    if (this.s.locked || !r || r.task !== 'make') return;
    if (i < this.game.seated) {
      const left = this.game.unseat();
      if (left === null) return;
      this.passengers[left]?.destroy();
    } else {
      const seat = this.game.seat();
      if (seat === null) return;
      this.addPassenger(seat, true);
    }
    markState('seated', this.game.seated);
    if (this.game.seated > 0) this.s.say(numberLine(this.game.seated));
    this.updateTarget();
  }

  private go(): void {
    const r = this.game.current;
    if (this.s.locked || !r) return;
    if (this.game.seated === 0) {
      if (this.sail) this.s.pop(this.sail);
      this.s.say(this.askNow());
      return;
    }
    const seated = this.game.seated;
    const out = this.game.go();
    this.s.feedback(out, {
      // Every try is a tap on the sail: the answer is how many sit in the boat.
      answer: `go:${seated}`,
      say: line('cove.ten-frame.again'),
      show: () => {
        const p = seatPos(r.answer - 1);
        this.s.glow(p.x, p.y, SEAT.width / 2 + 14);
      },
    });
    if (out.verdict === 'wrong' && this.sail) this.s.shake(this.sail);
    if (out.verdict === 'right') this.sailAway(r.answer, out.done);
  }

  private answer(k: number): void {
    const r = this.game.current;
    if (this.s.locked || !r || !this.row) return;
    const row = this.row;
    const out = this.game.answer(k);
    this.s.feedback(out, {
      say: line('cove.ten-frame.again'),
      show: () => {
        const at = row.at(r.answer);
        this.s.glow(at.x, at.y, CHOICE.width / 2 + 16);
        // The empty seats are the answer: they glow too.
        const p = seatPos(r.n);
        this.s.glow(p.x, p.y, SEAT.width / 2 + 8);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(row.button(k));
    if (out.verdict !== 'right') return;
    this.s.pop(row.button(k));
    // Fill the boat up with the friends who were missing.
    for (let i = r.n; i < SEATS; i++) this.addPassenger(i, true);
    this.sailAway(r.answer, out.done);
  }

  /** Right: a check, Nubbin says the number, and the boat sails off; then the next boat or the star. */
  private sailAway(n: number, done: boolean): void {
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    checkMark(this.s, BOAT.x, BOAT.y - 230);
    if (!isCalm(this.s)) {
      const moving = [this.boat, this.sail, ...this.passengers].filter((o): o is Phaser.GameObjects.Image | Phaser.GameObjects.Container => !!o);
      this.s.time.delayedCall(700, () => this.s.tweens.add({ targets: moving, x: '+=900', duration: 1400, ease: 'Sine.easeIn' }));
    }
    sayThenRun(this.s, [numberLine(n)], () => {
      if (done) {
        this.s.finish(line('cove.ten-frame.done'));
        return;
      }
      this.s.praise();
      this.s.time.delayedCall(1100, () => {
        this.s.locked = false;
        this.showRound();
        // "Put five friends in the boat.": heard before a friend takes a tap.
        this.s.setAsk([this.askNow()], true);
        this.s.hear([this.askNow()]);
      });
    });
  }

  /** For the e2e tests: the next seat to fill (or the last friend to send off), then the sail; or the right number. */
  private updateTarget(): void {
    const r = this.game.current;
    if (!r) return;
    if (r.task === 'fill') {
      if (this.row) this.s.setTarget(this.row.at(r.answer).x, this.row.at(r.answer).y);
      return;
    }
    const seated = this.game.seated;
    if (seated < r.answer) this.s.setTarget(seatPos(seated).x, seatPos(seated).y);
    else if (seated > r.answer) this.s.setTarget(seatPos(seated - 1).x, seatPos(seated - 1).y);
    else this.s.setTarget(SAIL.x, SAIL.y);
  }
}
