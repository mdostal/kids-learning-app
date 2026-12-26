import Phaser from 'phaser';
import { line } from '../../../content';
import { MazeTrace } from '../../../core/activities/calm/trace';
import { sameCell, type Cell } from '../../../core/activities/maze';
import { Palette } from '../../../core/palette';
import { markState } from '../../../services';
import { STICKER_TEX } from '../../stickers';
import { Tex } from '../../textures';
import type { ActivityScene, ActivityView } from '../ActivityScene';
import { addPicture, Points, sayThenRun } from '../letters/kit';
import { cellAt, cellCenter, mazeOrigin, type Pt } from './layout';
import { screenAt } from '../../hiDpi';

/** The biggest square that fits the maze in the panel. */
const MAX_W = 1000;
const MAX_H = 520;
const FRIENDS = ['frog', 'bird', 'crab'] as const;

/**
 * Mazes (CA-03): draw a line with a finger from Nubbin to a friend. The
 * finger's path becomes grid cells; each new cell goes to the rules, which
 * grow the line, shrink it back, or stop it gently at a wall.
 */
export class MazeTraceView implements ActivityView {
  private readonly game: MazeTrace;
  private readonly points: Points;
  private readonly board: Phaser.GameObjects.Graphics;
  private readonly trail: Phaser.GameObjects.Graphics;
  private zone!: Phaser.GameObjects.Zone;
  private things: Phaser.GameObjects.GameObject[] = [];
  private cell = 0;
  private origin: Pt = { x: 0, y: 0 };
  private dragging = false;
  private last: Pt | null = null;

  constructor(private readonly s: ActivityScene) {
    // The panel's level counts from 0, the level table's rows from 1.
    this.game = new MazeTrace(s.mode, s.rng, s.level + 1);
    this.points = new Points(s);
    s.setInstruction(line('calm.mazes.intro'));
    this.board = s.add.graphics();
    this.trail = s.add.graphics().setDepth(5);
    s.input.on(Phaser.Input.Events.POINTER_MOVE, (p: Phaser.Input.Pointer) => this.move(p));
    s.input.on(Phaser.Input.Events.POINTER_UP, () => this.stopDrag());
    this.build();
  }

  intro(): string[] {
    return [line('calm.mazes.intro')];
  }

  private build(): void {
    const s = this.s;
    for (const t of this.things) t.destroy();
    this.things = [];
    const grid = this.game.grid;
    const { cols, rows } = grid;
    this.cell = Math.floor(Math.min(MAX_W / cols, MAX_H / rows));
    this.origin = mazeOrigin(cols, rows, this.cell);
    const { x: left, y: top } = this.origin;
    const w = cols * this.cell;
    const h = rows * this.cell;

    const b = this.board.clear();
    b.fillStyle(Palette.grassLight, 1).fillRoundedRect(left - 10, top - 10, w + 20, h + 20, 20);
    b.lineStyle(6, Palette.ink, 1).strokeRoundedRect(left - 10, top - 10, w + 20, h + 20, 20);
    // Walls: soft hedges, rounded so the maze looks friendly.
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        if (grid.open({ col, row })) continue;
        const x = left + col * this.cell;
        const y = top + row * this.cell;
        b.fillStyle(Palette.leafDark, 1).fillRoundedRect(x + 2, y + 2, this.cell - 4, this.cell - 4, this.cell * 0.25);
      }

    const start = this.at(grid.start);
    const goal = this.at(grid.goal);
    const size = this.cell * 0.9;
    const friend = FRIENDS[this.game.round % FRIENDS.length];
    this.things.push(
      addPicture(s, Tex.Guide, start.x, start.y, size, size).setDepth(6),
      addPicture(s, STICKER_TEX[friend], goal.x, goal.y, size, size).setDepth(6),
    );

    this.zone = s.add.zone(left, top, w, h).setOrigin(0).setName('maze').setInteractive();
    this.zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => this.down(p));
    this.things.push(this.zone);
    markState('maze', `${this.game.round}:${cols}x${rows}`);
    this.drawTrail();
    this.markTarget();
  }

  private at(c: Cell): Pt {
    return cellCenter(c, this.origin, this.cell);
  }

  private drawTrail(): void {
    const t = this.trail.clear();
    const pts = this.game.line.map((c) => this.at(c));
    const w = Math.max(12, this.cell * 0.32);
    t.lineStyle(w, Palette.coral, 1).fillStyle(Palette.coral, 1);
    for (let i = 0; i < pts.length; i++) {
      if (i > 0) t.lineBetween(pts[i - 1].x, pts[i - 1].y, pts[i].x, pts[i].y);
      t.fillCircle(pts[i].x, pts[i].y, w / 2);
    }
    // The line's end: a bigger dot to grab.
    const end = pts[pts.length - 1];
    t.fillStyle(Palette.white, 1).fillCircle(end.x, end.y, w * 0.45);
    t.lineStyle(4, Palette.ink, 1).strokeCircle(end.x, end.y, w * 0.45);
    markState('line', String(this.game.line.length));
  }

  private markTarget(): void {
    const next = this.game.nextStep;
    if (!next) return this.s.clearTarget();
    const at = this.at(next);
    this.s.setTarget(at.x, at.y);
  }

  private down(p: Phaser.Input.Pointer): void {
    if (this.s.locked) return;
    const pt = screenAt(p);
    const c = cellAt(pt, this.origin, this.cell);
    this.last = { x: pt.x, y: pt.y };
    if (sameCell(c, this.game.end)) {
      this.dragging = true;
      return;
    }
    // A tap right beside the end also grows the line, and starts a drag from there.
    this.dragging = this.enter(c);
  }

  private move(p: Phaser.Input.Pointer): void {
    if (!this.dragging || !p.isDown || this.s.locked || !this.last) return;
    // Walk from the last sample to this one in small steps, so a fast finger never skips a cell.
    const pt = screenAt(p);
    const from = this.last;
    const dist = Math.hypot(pt.x - from.x, pt.y - from.y);
    const steps = Math.max(1, Math.ceil(dist / (this.cell / 4)));
    for (let k = 1; k <= steps; k++) {
      const q = { x: from.x + ((pt.x - from.x) * k) / steps, y: from.y + ((pt.y - from.y) * k) / steps };
      const c = cellAt(q, this.origin, this.cell);
      if (sameCell(c, this.game.end)) continue;
      if (!this.enter(c)) {
        this.stopDrag();
        return;
      }
      if (!this.dragging) return;
    }
    this.last = { x: pt.x, y: pt.y };
  }

  private stopDrag(): void {
    this.dragging = false;
    this.last = null;
  }

  /** Hand one cell to the rules. Returns false when the line stopped (a wall, or the friend reached). */
  private enter(c: Cell): boolean {
    const next = this.game.nextStep;
    const out = this.game.enter(c);
    this.s.feedback(out, {
      say: line('calm.mazes.hint'),
      show: () => {
        if (!next) return;
        const at = this.at(next);
        this.s.glow(at.x, at.y, this.cell * 0.5);
      },
    });
    this.drawTrail();
    this.markTarget();
    if (out.verdict === 'wrong') return false;
    if (out.verdict === 'right') this.points.set(this.game.points);
    if (!this.game.atGoal) return true;
    this.stopDrag();
    this.s.locked = true;
    this.s.clearTarget();
    if (out.done) {
      this.s.finish(line('calm.mazes.done'));
      return false;
    }
    sayThenRun(this.s, [line('calm.mazes.next')], () => {
      this.game.nextMaze();
      this.s.locked = false;
      this.build();
    });
    return false;
  }
}
