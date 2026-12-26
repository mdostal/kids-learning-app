import Phaser from 'phaser';
import { line } from '../../../content';
import { MatchAmount } from '../../../core/activities/numbers/games';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { numberStyle, tapZone } from '../common';
import { addPicture, checkMark, Points, sayThenRun } from '../letters/kit';
import { numberLine } from './kit';
import { BUCKET, bucketAt, FLAG, flagAt, BUCKET_SHELL, shellAt, type Pt } from './layout';

interface Flag {
  n: number;
  box: Phaser.GameObjects.Container;
  home: Pt;
}

/** A placed flag stands in its bucket, above the shells. */
const PLANTED_DY = -112;
const PLANTED_K = 0.8;

/**
 * Match the amount (MA-02): buckets of shells and numeral flags on the sand.
 * Drag each flag to the bucket with that many shells, or tap a flag (Nubbin
 * says its number) and then the bucket.
 */
export class MatchAmountView implements ActivityView {
  private readonly game: MatchAmount;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private flags: Flag[] = [];
  private buckets: Phaser.GameObjects.Image[] = [];
  private selected: Flag | null = null;

  constructor(private readonly s: ActivityScene) {
    this.game = new MatchAmount(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.input.dragDistanceThreshold = 12;
    s.input.on(Phaser.Input.Events.DRAG, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container, x: number, y: number) => {
      if (this.s.locked) return;
      obj.setPosition(x, y);
    });
    s.input.on(Phaser.Input.Events.DRAG_END, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container) => this.drop(obj));
    s.setQuestion([s.shortAsk]);
    this.showRound();
  }

  intro(): string[] {
    return [line('cove.match-amount.intro')];
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.selected = null;
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    markState('buckets', r.amounts.join(','));
    this.buckets = r.amounts.map((n, i) => {
      const at = bucketAt(i, r.amounts.length);
      const bucket = addPicture(this.s, Tex.Bucket, at.x, at.y, BUCKET.width, BUCKET.width).setName(`bucket-${i}`);
      this.roundObjects.push(bucket);
      for (let k = 0; k < n; k++) {
        const p = shellAt(at, k, n);
        this.roundObjects.push(addPicture(this.s, Tex.Shell, p.x, p.y, BUCKET_SHELL.width, BUCKET_SHELL.height));
      }
      this.roundObjects.push(tapZone(this.s, at.x, at.y, BUCKET.width, BUCKET.height, () => this.tapBucket(i)).setName(`bucket-zone-${i}`));
      return bucket;
    });
    this.flags = r.flags.map((n, i) => {
      const home = flagAt(i, r.flags.length);
      const g = this.s.add.graphics();
      // A little pennant on a pole; the numeral is the only text a child sees.
      g.lineStyle(8, Palette.woodDark, 1).lineBetween(-FLAG.width / 2 + 12, -FLAG.height / 2, -FLAG.width / 2 + 12, FLAG.height / 2);
      g.fillStyle(Palette.cream, 1).fillRoundedRect(-FLAG.width / 2 + 16, -FLAG.height / 2, FLAG.width - 16, FLAG.height - 18, 16);
      g.lineStyle(6, Palette.coral, 1).strokeRoundedRect(-FLAG.width / 2 + 16, -FLAG.height / 2, FLAG.width - 16, FLAG.height - 18, 16);
      const num = this.s.add.text(8, -9, String(n), numberStyle(62)).setOrigin(0.5);
      const box = this.s.add.container(home.x, home.y, [g, num]).setSize(FLAG.width, FLAG.height).setName(`flag-${n}`);
      box.setInteractive({ useHandCursor: true, draggable: true });
      const flag = { n, box, home };
      box.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.select(flag));
      this.roundObjects.push(box);
      return flag;
    });
    this.points.set(this.game.points);
    this.updateTarget();
  }

  private select(flag: Flag): void {
    if (this.s.locked || this.game.isPlaced(flag.n)) return;
    this.flags.forEach((f) => !this.game.isPlaced(f.n) && f.box.setScale(1).setDepth(0));
    this.selected = flag;
    flag.box.setScale(1.08).setDepth(10);
    this.s.say(numberLine(flag.n));
    this.updateTarget();
  }

  private tapBucket(i: number): void {
    if (this.s.locked) return;
    if (!this.selected) {
      this.s.pop(this.buckets[i]);
      return;
    }
    this.place(this.selected, i);
  }

  /** A dragged flag let go: on a bucket it is tried there; anywhere else it goes home (and stays picked). */
  private drop(obj: Phaser.GameObjects.Container): void {
    const flag = this.flags.find((f) => f.box === obj);
    const r = this.game.current;
    if (!flag || !r || this.s.locked || this.game.isPlaced(flag.n)) return;
    const i = r.amounts.findIndex((_, j) => {
      const at = bucketAt(j, r.amounts.length);
      return Math.abs(obj.x - at.x) < BUCKET.width / 2 + 20 && Math.abs(obj.y - at.y) < BUCKET.height / 2 + 40;
    });
    if (i < 0) {
      this.goHome(flag);
      return;
    }
    this.place(flag, i);
  }

  private goHome(flag: Flag): void {
    this.s.tweens.add({ targets: flag.box, x: flag.home.x, y: flag.home.y, duration: 220, ease: 'Quad.easeOut' });
  }

  private place(flag: Flag, bucket: number): void {
    const r = this.game.current;
    if (!r) return;
    const out = this.game.place(flag.n, bucket);
    if (out.verdict === 'ignored') {
      this.goHome(flag);
      return;
    }
    this.s.feedback(out, {
      // The answer is the flag and the bucket: another flag on this bucket is another answer.
      answer: `${flag.n}>${bucket}`,
      say: line('cove.match-amount.again'),
      show: () => {
        const at = bucketAt(r.amounts.indexOf(flag.n), r.amounts.length);
        this.s.glow(at.x, at.y, BUCKET.width / 2 + 20);
      },
    });
    if (out.verdict === 'wrong') {
      this.goHome(flag);
      this.s.time.delayedCall(240, () => this.s.shake(flag.box));
      return;
    }
    this.selected = null;
    this.points.set(this.game.points);
    const at = bucketAt(bucket, r.amounts.length);
    flag.box.disableInteractive().setDepth(5);
    this.s.tweens.add({ targets: flag.box, x: at.x, y: at.y + PLANTED_DY, scale: PLANTED_K, duration: 260, ease: 'Quad.easeOut' });
    if (!out.roundDone) {
      this.s.say(numberLine(flag.n));
      this.updateTarget();
      return;
    }
    this.s.locked = true;
    this.s.clearTarget();
    this.s.time.delayedCall(400, () => {
      checkMark(this.s, 590, 600);
      sayThenRun(this.s, [numberLine(flag.n)], () => {
        if (out.done) {
          this.s.finish(line('cove.match-amount.done'));
          return;
        }
        this.s.praise();
        // New buckets: after the cheer, "Match number and shells." is heard before a flag can be dragged.
        this.s.time.delayedCall(900, () => {
          this.s.locked = false;
          this.showRound();
          this.s.hear([this.s.shortAsk]);
        });
      });
    });
  }

  /** For the e2e tests: the next flag to pick up, then its bucket. */
  private updateTarget(): void {
    const r = this.game.current;
    if (!r) return;
    if (this.selected) {
      const at = bucketAt(this.game.bucketFor(this.selected.n), r.amounts.length);
      this.s.setTarget(at.x, at.y);
      return;
    }
    const next = this.flags.find((f) => !this.game.isPlaced(f.n));
    if (next) this.s.setTarget(next.home.x, next.home.y);
  }
}
