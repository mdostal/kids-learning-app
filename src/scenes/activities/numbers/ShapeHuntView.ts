import Phaser from 'phaser';
import { line } from '../../../content';
import { ShapeHunt } from '../../../core/activities/numbers/shop';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { tapZone } from '../common';
import { checkMark, Points, roundBox, sayThenRun } from '../letters/kit';
import { SHAPE_SIGN, SHELF_ITEM, SHELF_Y, shelfAt } from './layout';
import { drawHole, shapeHintLine, shapeItem, shapeLine } from './shop-kit';

/**
 * Find the shape (MA-13): Nubbin names a shape, and its outline hangs on the
 * shop sign; tap the thing on the shelf with that shape. From L3 the things
 * are turned and stretched, and a turned square is still a square.
 */
export class ShapeHuntView implements ActivityView {
  private readonly game: ShapeHunt;
  private readonly points: Points;
  private readonly roundObjects: Phaser.GameObjects.GameObject[] = [];
  private items: Phaser.GameObjects.Container[] = [];

  constructor(private readonly s: ActivityScene) {
    this.game = new ShapeHunt(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.setInstruction(line('cove.shape-hunt.intro'));
    this.showRound(false);
  }

  intro(): string[] {
    const r = this.game.current;
    return r ? [line('cove.shape-hunt.intro'), line('cove.shape-hunt.ask'), shapeLine(r.target)] : [line('cove.shape-hunt.intro')];
  }

  private showRound(ask: boolean): void {
    this.roundObjects.forEach((o) => o.destroy());
    this.roundObjects.length = 0;
    const r = this.game.current;
    if (!r) return;
    markState('check', 'none');
    markState('shape', r.target);
    // The shelf: a long wooden board with the things standing on it.
    const shelf = this.s.add.graphics();
    shelf.fillStyle(Palette.cream, 1).fillRoundedRect(90, 400, 1000, 260, 30);
    shelf.fillStyle(Palette.wood, 1).fillRoundedRect(80, SHELF_Y + 100, 1020, 34, 12);
    shelf.lineStyle(5, Palette.ink, 1).strokeRoundedRect(80, SHELF_Y + 100, 1020, 34, 12);
    // The sign shows the shape's outline, so a child can match it while learning its name.
    roundBox(shelf, SHAPE_SIGN.x, SHAPE_SIGN.y, SHAPE_SIGN.width, SHAPE_SIGN.height, Palette.white, Palette.ink, 20);
    drawHole(shelf, r.target, SHAPE_SIGN.x, SHAPE_SIGN.y, 86);
    this.roundObjects.push(shelf);
    const n = r.items.length;
    this.items = r.items.map((it, i) => {
      const at = shelfAt(i, n);
      const c = shapeItem(this.s, it, at.x, at.y, 140).setName(`shelf-${i}`);
      this.roundObjects.push(c, tapZone(this.s, at.x, at.y, SHELF_ITEM.width, SHELF_ITEM.height, () => this.tap(i)).setName(`shelf-zone-${i}`));
      return c;
    });
    this.points.set(this.game.points);
    const right = shelfAt(this.game.answer, n);
    this.s.setTarget(right.x, right.y);
    // The guide button says this round's own question again, after the game's opening line.
    this.s.setAsk([line('cove.shape-hunt.ask'), shapeLine(r.target)]);
    if (ask) this.s.sayChain([line('cove.shape-hunt.ask'), shapeLine(r.target)]);
  }

  private tap(i: number): void {
    if (this.s.locked) return;
    const r = this.game.current;
    if (!r) return;
    const answer = this.game.answer;
    const out = this.game.tap(i);
    this.s.feedback(out, {
      say: [line('cove.shape-hunt.again'), shapeHintLine(r.target)],
      show: () => {
        const at = shelfAt(answer, r.items.length);
        this.s.glow(at.x, at.y, SHELF_ITEM.width / 2);
      },
    });
    if (out.verdict === 'wrong') this.s.shake(this.items[i]);
    if (out.verdict !== 'right') return;
    this.points.set(this.game.points);
    this.s.locked = true;
    this.s.clearTarget();
    this.s.pop(this.items[i]);
    const at = shelfAt(i, r.items.length);
    checkMark(this.s, at.x, at.y - 110);
    sayThenRun(this.s, [shapeLine(r.target)], () => {
      if (out.done) {
        this.s.finish(line('cove.shape-hunt.done'));
        return;
      }
      this.s.praise();
      this.s.time.delayedCall(900, () => {
        this.s.locked = false;
        this.showRound(true);
      });
    });
  }
}
