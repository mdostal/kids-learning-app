import Phaser from 'phaser';
import { line } from '../../../content';
import { AbcTrain } from '../../../core/activities/letters/abc-train';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { drawLetter } from './draw';
import { nameLine, Points, roundBox, sayThenRun } from './kit';
import { CAR, carAt, engineAt, LOOSE_R, looseAt } from './layout';

const CAR_COLORS = [Palette.blue, Palette.berry, Palette.sun, Palette.leaf, Palette.lilac, Palette.coral];

interface Loose {
  letter: string;
  box: Phaser.GameObjects.Container;
  home: { x: number; y: number };
}

/**
 * ABC train (SP-05): capital letters ride the train cars and some cars are
 * empty. Drag each loose letter to its car (or tap the letter, then the car);
 * a full train toots and says its letters in order.
 */
export class AbcTrainView implements ActivityView {
  private readonly game: AbcTrain;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private train: Phaser.GameObjects.Container | null = null;
  private loose: Loose[] = [];
  private selected: Loose | null = null;

  constructor(private readonly s: ActivityScene) {
    this.game = new AbcTrain(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    const track = s.add.graphics();
    const y = carAt(0, 1).y + CAR.height / 2 + 34;
    track.fillStyle(Palette.woodDark, 1);
    for (let x = 70; x < 1120; x += 46) track.fillRect(x, y - 4, 22, 14);
    track.lineStyle(6, Palette.ink, 1).lineBetween(60, y, 1120, y);
    s.input.dragDistanceThreshold = 12;
    s.input.on(Phaser.Input.Events.DRAG, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container, x: number, y2: number) => {
      if (!this.s.locked) obj.setPosition(x, y2);
    });
    s.input.on(Phaser.Input.Events.DRAG_END, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container) => this.drop(obj));
    this.showRound();
  }

  intro(): string[] {
    return [this.game.config.shuffled ? line('letters.train.intro-shuffle') : line('letters.train.intro'), ...this.hint()];
  }

  /** "What comes after B?" for the first empty car (or "Which letter comes first?"). */
  private hint(): string[] {
    const r = this.game.current;
    const gap = this.game.nextGap;
    if (!r || gap === undefined) return [];
    if (gap > 0) return [line('letters.train.after'), nameLine(r.run[gap - 1])];
    if (r.gaps.includes(1) && !r.filled.has(1)) return [line('letters.train.first')];
    return [line('letters.train.before'), nameLine(r.run[1])];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.selected = null;
    const r = this.game.current;
    if (!r) return;
    const n = r.run.length;
    markState('run', r.run.join(''));
    const parts: Phaser.GameObjects.GameObject[] = [];
    const e = engineAt(n);
    parts.push(this.s.add.image(e.x, e.y, Tex.Train).setScale(1.1));
    r.run.forEach((letter, i) => {
      const at = carAt(i, n);
      const g = this.s.add.graphics({ x: at.x, y: at.y }).setName(`car-${i}`);
      roundBox(g, 0, 0, CAR.width, CAR.height, CAR_COLORS[i % CAR_COLORS.length], Palette.ink, 16);
      g.fillStyle(Palette.cream, 1).fillRoundedRect(-CAR.width / 2 + 14, -CAR.height / 2 + 12, CAR.width - 28, CAR.height - 24, 12);
      g.fillStyle(Palette.ink, 1).fillCircle(-30, CAR.height / 2 + 6, 14).fillCircle(30, CAR.height / 2 + 6, 14);
      g.fillStyle(Palette.sun, 1).fillCircle(-30, CAR.height / 2 + 6, 7).fillCircle(30, CAR.height / 2 + 6, 7);
      if (!r.gaps.includes(i)) drawLetter(g, letter, 0, 0, 0.95);
      parts.push(g);
      // Tapping a car places the picked letter there.
      const zone = this.s.add.zone(at.x, at.y, CAR.width + 16, CAR.height + 30).setInteractive({ useHandCursor: true });
      zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => {
        if (this.selected) this.place(this.selected, i);
      });
      this.roundObjects.push(zone);
    });
    this.train = this.s.add.container(0, 0, parts);
    this.roundObjects.push(this.train);
    this.loose = r.loose.map((letter, i) => {
      const home = looseAt(i, r.loose.length);
      const g = this.s.add.graphics();
      g.fillStyle(Palette.white, 1).fillCircle(0, 0, LOOSE_R);
      g.lineStyle(6, Palette.ink, 1).strokeCircle(0, 0, LOOSE_R);
      drawLetter(g, letter, 0, 0, 0.95);
      const box = this.s.add.container(home.x, home.y, [g]).setSize(LOOSE_R * 2 + 16, LOOSE_R * 2 + 16).setName(`loose-${letter}`);
      box.setInteractive({ useHandCursor: true, draggable: true });
      const item = { letter, box, home };
      box.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.select(item));
      this.roundObjects.push(box);
      return item;
    });
    this.points.set(this.game.points);
    this.updateTarget();
  }

  private select(item: Loose): void {
    if (this.s.locked) return;
    this.loose.forEach((l) => l.box.setScale(1).setDepth(0));
    this.selected = item;
    item.box.setScale(1.12).setDepth(10);
    this.s.say(nameLine(item.letter));
    this.updateTarget();
  }

  private drop(obj: Phaser.GameObjects.Container): void {
    const item = this.loose.find((l) => l.box === obj);
    const r = this.game.current;
    if (!item || !r || this.s.locked) return;
    const n = r.run.length;
    const car = r.run.findIndex((_, i) => {
      const at = carAt(i, n);
      return Math.abs(obj.x - at.x) < CAR.width / 2 + 20 && Math.abs(obj.y - at.y) < CAR.height / 2 + 50;
    });
    if (car < 0 || !r.gaps.includes(car) || r.filled.has(car)) {
      this.goHome(item);
      return;
    }
    this.place(item, car);
  }

  private goHome(item: Loose): void {
    this.s.tweens.add({ targets: item.box, x: item.home.x, y: item.home.y, duration: 220, ease: 'Quad.easeOut' });
  }

  private place(item: Loose, car: number): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const gap = this.game.nextGap;
    const out = this.game.place(item.letter, car);
    this.s.feedback(out, {
      // The answer is the letter and the car: another letter on this car is another answer.
      answer: `${item.letter}>${car}`,
      say: this.hint(),
      show: () => {
        const want = gap === undefined ? undefined : this.loose.find((l) => l.letter === r.run[gap]);
        if (want) this.s.glow(want.home.x, want.home.y, LOOSE_R + 20);
      },
    });
    if (out.verdict === 'ignored') {
      this.goHome(item);
      return;
    }
    if (out.verdict === 'wrong') {
      this.goHome(item);
      this.s.time.delayedCall(240, () => this.s.shake(item.box));
      return;
    }
    this.selected = null;
    this.points.set(this.game.points);
    const to = carAt(car, r.run.length);
    item.box.disableInteractive().setScale(1).setDepth(0);
    this.s.tweens.add({ targets: item.box, x: to.x, y: to.y, scale: 0.92, duration: 240, ease: 'Quad.easeOut' });
    if (!out.roundDone) {
      this.s.say(nameLine(item.letter));
      this.updateTarget();
      return;
    }
    // All aboard: the train toots, says its letters, and rolls away.
    this.s.locked = true;
    this.s.clearTarget();
    const run = r.run;
    this.s.time.delayedCall(300, () => {
      this.train?.add(this.loose.map((l) => l.box));
      sayThenRun(this.s, [line('letters.train.toot'), ...run.map(nameLine)], () => {
        this.s.tweens.add({
          targets: this.train,
          x: 1300,
          duration: 900,
          ease: 'Quad.easeIn',
          onComplete: () => {
            if (out.done) {
              this.s.finish(line('letters.train.done'));
              return;
            }
            this.s.praise();
            this.s.locked = false;
            this.showRound();
            this.s.hear(this.hint());
          },
        });
      });
    });
  }

  /** For the e2e tests: the letter for the first empty car, then that car once a letter is picked. */
  private updateTarget(): void {
    const r = this.game.current;
    const gap = this.game.nextGap;
    if (!r || gap === undefined) return;
    if (this.selected) {
      const at = carAt(this.selected.letter === r.run[gap] ? gap : r.run.indexOf(this.selected.letter), r.run.length);
      this.s.setTarget(at.x, at.y);
      return;
    }
    const want = this.loose.find((l) => l.letter === r.run[gap]);
    if (want) this.s.setTarget(want.home.x, want.home.y);
  }
}
