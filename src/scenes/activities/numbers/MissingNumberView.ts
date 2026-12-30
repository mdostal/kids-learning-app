import Phaser from 'phaser';
import { line } from '../../../content';
import { MissingNumber } from '../../../core/activities/numbers/sense';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { numberStyle, tapZone } from '../common';
import { addPicture, checkMark, Points, roundBox, sayThenRun } from '../letters/kit';
import { numberLine } from './kit';
import { BUOY, buoyAt, RUN_PLANK, runPlankAt, type Pt } from './layout';
import { pointerTravel } from '../../hiDpi';

interface Buoy {
  n: number;
  box: Phaser.GameObjects.Container;
  home: Pt;
  placed: boolean;
}

/**
 * Missing numbers (MA-09): a row of numbered planks with gaps. Drag the right
 * buoy into a gap, or tap a buoy and it floats to the first empty gap. L3
 * counts back (10, 9, _, 7). The hint counts along the pier up to the gap.
 */
export class MissingNumberView implements ActivityView {
  private readonly game: MissingNumber;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private buoys: Buoy[] = [];
  private gaps = new Map<number, Phaser.GameObjects.Container>();

  constructor(private readonly s: ActivityScene) {
    this.game = new MissingNumber(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.input.dragDistanceThreshold = 12;
    s.input.on(Phaser.Input.Events.DRAG, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container, x: number, y: number) => {
      if (this.s.locked) return;
      obj.setPosition(x, y).setDepth(20);
    });
    s.input.on(Phaser.Input.Events.DRAG_END, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container) => this.drop(obj));
    s.setInstruction(line('cove.missing-number.intro'));
    s.setQuestion([s.shortAsk]);
    this.showRound();
  }

  intro(): string[] {
    return [line('cove.missing-number.intro')];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.gaps.clear();
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    markState('run', r.run.map((n, i) => (r.gaps.includes(i) ? '_' : String(n))).join(','));
    const water = this.s.add.graphics();
    water.fillStyle(Palette.portal, 1).fillRoundedRect(70, 560, 1040, 220, 30);
    water.lineStyle(4, Palette.blue, 1);
    for (let x = 120; x < 1080; x += 140) water.lineBetween(x, 760, x + 50, 760);
    this.roundObjects.push(water);
    r.run.forEach((n, i) => {
      const p = runPlankAt(i, r.run.length);
      const g = this.s.add.graphics();
      g.fillStyle(Palette.woodDark, 1).fillRect(-12, RUN_PLANK.height / 2 - 6, 24, 70);
      const gap = r.gaps.includes(i);
      // A gap is a plank with an empty dashed hole where the buoy goes.
      roundBox(g, 0, 0, RUN_PLANK.width, RUN_PLANK.height, gap ? Palette.earth : Palette.wood, Palette.ink, 16);
      const parts: Phaser.GameObjects.GameObject[] = [g];
      if (gap) {
        g.lineStyle(5, Palette.cream, 1);
        for (let a = 0; a < 16; a += 2) g.beginPath().arc(0, 0, 44, (a * Math.PI) / 8, ((a + 1) * Math.PI) / 8).strokePath();
      } else {
        g.fillStyle(Palette.cream, 1).fillRoundedRect(-46, -46, 92, 92, 18);
        parts.push(this.s.add.text(0, 2, String(n), numberStyle(58)).setOrigin(0.5));
      }
      const plank = this.s.add.container(p.x, p.y, parts).setName(gap ? `gap-${i}` : `run-plank-${n}`);
      this.roundObjects.push(plank);
      if (gap) {
        this.gaps.set(i, plank);
        this.roundObjects.push(tapZone(this.s, p.x, p.y, RUN_PLANK.width, RUN_PLANK.height, () => this.tapGap(i)).setName(`gap-zone-${i}`));
      }
    });
    this.buoys = r.buoys.map((n, i) => {
      const home = buoyAt(i, r.buoys.length);
      const img = addPicture(this.s, Tex.Buoy, 0, 0, BUOY.width, BUOY.height);
      const num = this.s.add.text(0, 2, String(n), numberStyle(48)).setOrigin(0.5);
      const box = this.s.add.container(home.x, home.y, [img, num]).setSize(BUOY.width, BUOY.height).setName(`buoy-${n}`);
      box.setInteractive({ useHandCursor: true, draggable: true });
      const buoy = { n, box, home, placed: false };
      box.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (p: Phaser.Input.Pointer) => {
        if (pointerTravel(p) < 12) this.tapBuoy(buoy);
      });
      this.roundObjects.push(box);
      return buoy;
    });
    this.points.set(this.game.points);
    this.updateTarget();
  }

  /** A tapped buoy says its number and floats to the first empty gap. */
  private tapBuoy(buoy: Buoy): void {
    if (this.s.locked || buoy.placed) return;
    const gap = this.game.nextGap;
    if (gap < 0) return;
    this.place(buoy, gap);
  }

  private tapGap(i: number): void {
    if (this.s.locked) return;
    const g = this.gaps.get(i);
    if (g && !this.game.isFilled(i)) this.s.pop(g);
  }

  private drop(obj: Phaser.GameObjects.Container): void {
    const buoy = this.buoys.find((b) => b.box === obj);
    const r = this.game.current;
    if (!buoy || buoy.placed || !r || this.s.locked) return;
    const gap = r.gaps.find((g) => {
      const p = runPlankAt(g, r.run.length);
      return !this.game.isFilled(g) && Math.abs(obj.x - p.x) < RUN_PLANK.width / 2 + 20 && Math.abs(obj.y - p.y) < RUN_PLANK.height / 2 + 30;
    });
    if (gap === undefined) this.goHome(buoy);
    else this.place(buoy, gap);
  }

  private goHome(buoy: Buoy): void {
    this.s.tweens.add({ targets: buoy.box, x: buoy.home.x, y: buoy.home.y, duration: 220, ease: 'Quad.easeOut', onComplete: () => buoy.box.setDepth(0) });
  }

  private place(buoy: Buoy, gap: number): void {
    const r = this.game.current;
    if (!r) return;
    const out = this.game.place(buoy.n, gap);
    if (out.verdict === 'ignored') {
      this.goHome(buoy);
      return;
    }
    const back = this.game.config.order === 'down';
    this.s.feedback(out, {
      answer: `${buoy.n}>${gap}`,
      // Count along the pier up to the gap: "Count along the pier. Four, five, six..."
      say: [back ? line('cove.missing-number.again.back') : line('cove.missing-number.again'), ...r.run.slice(0, gap).map(numberLine)],
      show: () => {
        const right = this.buoys.find((b) => b.n === r.run[gap]);
        if (right) this.s.glow(right.home.x, right.home.y, BUOY.width / 2 + 10);
      },
    });
    if (out.verdict === 'wrong') {
      this.goHome(buoy);
      this.s.time.delayedCall(240, () => this.s.shake(buoy.box));
      return;
    }
    buoy.placed = true;
    buoy.box.disableInteractive();
    this.points.set(this.game.points);
    const p = runPlankAt(gap, r.run.length);
    this.s.tweens.add({ targets: buoy.box, x: p.x, y: p.y, duration: 260, ease: 'Quad.easeOut', onComplete: () => buoy.box.setDepth(5) });
    if (!out.roundDone) {
      this.s.say(numberLine(buoy.n));
      this.updateTarget();
      return;
    }
    this.s.locked = true;
    this.s.clearTarget();
    this.s.time.delayedCall(350, () => {
      checkMark(this.s, 590, 250 + 20);
      // The whole run, read out with the missing numbers back in place.
      sayThenRun(this.s, r.run.map(numberLine), () => {
        if (out.done) {
          this.s.finish(line('cove.missing-number.done'));
          return;
        }
        this.s.praise();
        this.s.time.delayedCall(900, () => {
          this.s.locked = false;
          this.showRound();
          // A new pier: "Which number is missing?" is heard before a buoy can be moved.
          this.s.hear([this.s.shortAsk]);
        });
      });
    });
  }

  /** For the e2e tests: the buoy for the first empty gap (a tap floats it there). */
  private updateTarget(): void {
    const r = this.game.current;
    const gap = this.game.nextGap;
    if (!r || gap < 0) return;
    const right = this.buoys.find((b) => !b.placed && b.n === r.run[gap]);
    if (right) this.s.setTarget(right.home.x, right.home.y);
  }
}
