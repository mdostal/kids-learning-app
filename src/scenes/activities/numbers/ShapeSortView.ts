import Phaser from 'phaser';
import { line } from '../../../content';
import { ShapeSort, type Bin } from '../../../core/activities/numbers/shop';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { numberStyle, tapZone } from '../common';
import { checkMark, Points, roundBox, sayThenRun } from '../letters/kit';
import { BLOCK, blockAt, HOLE, holeAt, type Pt } from './layout';
import { drawHole, shapeItem, shapeLine } from './shop-kit';
import { pointerTravel } from '../../hiDpi';

interface Block {
  i: number;
  box: Phaser.GameObjects.Container;
  home: Pt;
}

const SIDES_LINE: Record<number, string> = {
  3: line('cove.shape-sort.sides.3'),
  4: line('cove.shape-sort.sides.4'),
  0: line('cove.shape-sort.sides.0'),
};

/**
 * Shape sorting (MA-14): a sorter box with holes on top and blocks on the
 * floor. Drag a block into its hole, or tap a block and then a hole. L3 sorts
 * by sides instead: three sides, four sides, no corners.
 */
export class ShapeSortView implements ActivityView {
  private readonly game: ShapeSort;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private blocks: Block[] = [];
  private picked: Block | null = null;

  constructor(private readonly s: ActivityScene) {
    this.game = new ShapeSort(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.input.dragDistanceThreshold = 12;
    s.input.on(Phaser.Input.Events.DRAG, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container, x: number, y: number) => {
      if (this.s.locked) return;
      obj.setPosition(x, y).setDepth(20);
    });
    s.input.on(Phaser.Input.Events.DRAG_END, (_p: Phaser.Input.Pointer, obj: Phaser.GameObjects.Container) => this.dragEnd(obj));
    s.setInstruction(this.introLine());
    s.setQuestion([s.shortAsk]);
    this.showRound();
  }

  intro(): string[] {
    return [this.introLine()];
  }

  private introLine(): string {
    return this.game.config.bins === 'sides' ? line('cove.shape-sort.intro.sides') : line('cove.shape-sort.intro');
  }

  private showRound(): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    this.picked = null;
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    const nb = r.bins.length;
    // The sorter box: a big wooden lid with one hole per bin.
    const box = this.s.add.graphics();
    const w = nb * 236 + 40;
    roundBox(box, 590, 400, w, 250, Palette.wood, Palette.ink, 34);
    r.bins.forEach((bin, k) => {
      const at = holeAt(k, nb);
      roundBox(box, at.x, at.y, HOLE.width - 10, HOLE.height - 10, Palette.woodDark, Palette.ink, 26);
      if (bin.shape !== undefined) drawHole(box, bin.shape, at.x, at.y, 120, Palette.cream);
    });
    this.roundObjects.push(box);
    r.bins.forEach((bin, k) => {
      const at = holeAt(k, nb);
      if (bin.sides !== undefined) this.roundObjects.push(...this.sidesLabel(bin, at));
      this.roundObjects.push(tapZone(this.s, at.x, at.y, HOLE.width, HOLE.height, () => this.tapHole(k)).setName(`hole-${k}`));
    });
    const n = r.blocks.length;
    this.blocks = r.blocks.map((it, i) => {
      const home = blockAt(i, n);
      const c = shapeItem(this.s, it, home.x, home.y, 104).setSize(BLOCK.width, BLOCK.height).setName(`block-${i}`);
      c.setInteractive({ useHandCursor: true, draggable: true });
      const block = { i, box: c, home };
      c.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, (p: Phaser.Input.Pointer) => {
        if (pointerTravel(p) < 12) this.pick(block);
      });
      this.roundObjects.push(c);
      return block;
    });
    this.points.set(this.game.points);
    this.updateTarget();
  }

  /** "3" with three little sticks, "4" with four, and a ring for no corners. */
  private sidesLabel(bin: Bin, at: Pt): Phaser.GameObjects.GameObject[] {
    const sides = bin.sides ?? 0;
    const g = this.s.add.graphics();
    g.lineStyle(8, Palette.cream, 1);
    if (sides === 0) g.strokeCircle(at.x, at.y + 38, 22);
    else for (let k = 0; k < sides; k++) g.lineBetween(at.x - (sides - 1) * 14 + k * 28, at.y + 22, at.x - (sides - 1) * 14 + k * 28, at.y + 56);
    const t = this.s.add.text(at.x, at.y - 28, String(sides), numberStyle(70)).setOrigin(0.5).setColor('#fff3d6');
    return [g, t];
  }

  private pick(block: Block): void {
    if (this.s.locked || this.game.sorted.has(block.i)) return;
    if (this.picked) this.lift(this.picked, false);
    if (this.picked === block) {
      this.picked = null;
    } else {
      this.picked = block;
      this.lift(block, true);
    }
    this.updateTarget();
  }

  private lift(block: Block, up: boolean): void {
    this.s.tweens.add({ targets: block.box, y: block.home.y - (up ? 30 : 0), scale: up ? 1.1 : 1, duration: 140 });
  }

  private tapHole(k: number): void {
    if (this.s.locked || !this.picked) return;
    this.drop(this.picked, k);
  }

  private dragEnd(obj: Phaser.GameObjects.Container): void {
    const block = this.blocks.find((b) => b.box === obj);
    if (!block || this.s.locked || this.game.sorted.has(block.i)) return;
    const r = this.game.current!;
    const k = r.bins.findIndex((_, j) => {
      const at = holeAt(j, r.bins.length);
      return Math.abs(obj.x - at.x) < HOLE.width / 2 + 20 && Math.abs(obj.y - at.y) < HOLE.height / 2 + 20;
    });
    if (k < 0) this.goHome(block);
    else this.drop(block, k);
  }

  private goHome(block: Block): void {
    if (this.picked === block) this.picked = null;
    this.s.tweens.add({ targets: block.box, x: block.home.x, y: block.home.y, scale: 1, duration: 220, ease: 'Quad.easeOut', onComplete: () => block.box.setDepth(0) });
    this.updateTarget();
  }

  private drop(block: Block, k: number): void {
    const r = this.game.current;
    if (!r) return;
    const right = this.game.binOf(block.i);
    const out = this.game.drop(block.i, k);
    if (out.verdict === 'ignored') return;
    const bin = r.bins[right];
    this.s.feedback(out, {
      // The answer is the block and the hole: another block in this hole is another answer.
      answer: `${block.i}>${k}`,
      say: bin.sides !== undefined ? [line('cove.shape-sort.again'), SIDES_LINE[bin.sides]] : [line('cove.shape-sort.again'), shapeLine(bin.shape)],
      show: () => {
        const at = holeAt(right, r.bins.length);
        this.s.glow(at.x, at.y, HOLE.width / 2);
      },
    });
    if (out.verdict === 'wrong') {
      this.goHome(block);
      this.s.time.delayedCall(240, () => this.s.shake(block.box));
      return;
    }
    this.picked = null;
    block.box.disableInteractive();
    this.points.set(this.game.points);
    const at = holeAt(k, r.bins.length);
    // The block drops into the hole and disappears inside the box.
    this.s.tweens.add({ targets: block.box, x: at.x, y: at.y, scale: 0.2, alpha: 0, duration: 320, ease: 'Quad.easeIn' });
    const said = bin.sides !== undefined ? SIDES_LINE[bin.sides] : shapeLine(r.blocks[block.i].shape);
    if (!out.roundDone) {
      this.s.say(said);
      this.updateTarget();
      return;
    }
    this.s.locked = true;
    this.s.clearTarget();
    this.s.time.delayedCall(360, () => {
      checkMark(this.s, 590, 400);
      sayThenRun(this.s, [said], () => {
        if (out.done) {
          this.s.finish(line('cove.shape-sort.done'));
          return;
        }
        this.s.praise();
        this.s.time.delayedCall(900, () => {
          this.s.locked = false;
          this.showRound();
          // New blocks and holes: "Find where each block goes." is heard before a block can be moved.
          this.s.hear([this.s.shortAsk]);
        });
      });
    });
  }

  /** For the e2e tests: the next block, or once one is picked up, its hole. */
  private updateTarget(): void {
    const r = this.game.current;
    if (!r) return;
    if (this.picked) {
      const at = holeAt(this.game.binOf(this.picked.i), r.bins.length);
      this.s.setTarget(at.x, at.y);
      return;
    }
    const next = this.game.next;
    if (next !== undefined) this.s.setTarget(this.blocks[next].home.x, this.blocks[next].home.y);
  }
}
