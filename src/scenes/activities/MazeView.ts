import Phaser from 'phaser';
import { line } from '../../content';
import { MazeGame, sameCell, type Cell } from '../../core/activities/maze';
import { Palette } from '../../core/palette';
import { Tex } from '../textures';
import type { ActivityScene, ActivityView } from './ActivityScene';
import { screenAt } from '../hiDpi';

const CENTER = { x: 590, y: 515 };

/** Slide the sled through the snowy maze to the present, one square at a time. */
export class MazeView implements ActivityView {
  private readonly game: MazeGame;
  private readonly cell: number;
  private readonly left: number;
  private readonly top: number;
  private readonly sled: Phaser.GameObjects.Image;
  private readonly tracks: Phaser.GameObjects.Graphics;
  private dragging = false;

  constructor(private readonly s: ActivityScene) {
    this.game = new MazeGame(s.mode);
    const { cols, rows } = this.game.grid;
    this.cell = Math.floor(Math.min(900 / cols, 520 / rows));
    this.left = CENTER.x - (cols * this.cell) / 2;
    this.top = CENTER.y - (rows * this.cell) / 2;

    const snow = s.add.graphics();
    snow.fillStyle(Palette.snow, 1).fillRoundedRect(this.left - 10, this.top - 10, cols * this.cell + 20, rows * this.cell + 20, 24);
    snow.lineStyle(6, Palette.ink, 1).strokeRoundedRect(this.left - 10, this.top - 10, cols * this.cell + 20, rows * this.cell + 20, 24);
    snow.lineStyle(2, Palette.snowShade, 1);
    for (let c = 1; c < cols; c++) snow.lineBetween(this.left + c * this.cell, this.top, this.left + c * this.cell, this.top + rows * this.cell);
    for (let r = 1; r < rows; r++) snow.lineBetween(this.left, this.top + r * this.cell, this.left + cols * this.cell, this.top + r * this.cell);
    this.tracks = s.add.graphics();

    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        if (this.game.grid.open({ col, row })) continue;
        const { x, y } = this.center({ col, row });
        s.add.image(x, y + this.cell * 0.45, Tex.FirTree).setOrigin(0.5, 1).setDisplaySize(this.cell * 0.72, this.cell * 0.94);
      }
    const goal = this.center(this.game.grid.goal);
    s.add.image(goal.x, goal.y, Tex.Present).setDisplaySize(this.cell * 0.7, this.cell * 0.68);
    const start = this.center(this.game.pos);
    this.sled = s.add.image(start.x, start.y, Tex.Sled).setDisplaySize(this.cell * 0.8, this.cell * 0.58).setDepth(5);

    // One touch area over the maze: tap a square, or drag the sled along.
    const zone = s.add
      .zone(this.left, this.top, cols * this.cell, rows * this.cell)
      .setOrigin(0)
      .setName('maze')
      .setInteractive({ useHandCursor: true });
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (p: Phaser.Input.Pointer) => {
      const pt = screenAt(p);
      const c = this.cellAt(pt.x, pt.y);
      this.dragging = sameCell(c, this.game.pos);
      if (!this.dragging) this.step(c);
    });
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_MOVE, (p: Phaser.Input.Pointer) => {
      if (!this.dragging || !p.isDown) return;
      const pt = screenAt(p);
      const c = this.cellAt(pt.x, pt.y);
      // Dragging only ever moves to an open neighbour; it never scolds.
      if (!sameCell(c, this.game.pos) && this.game.grid.open(c)) this.step(c);
    });
    zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_UP, () => (this.dragging = false));
    this.markTarget();
  }

  intro(): string[] {
    return [line('christmas.maze.intro')];
  }

  private center(c: Cell): { x: number; y: number } {
    return { x: this.left + (c.col + 0.5) * this.cell, y: this.top + (c.row + 0.5) * this.cell };
  }

  private cellAt(x: number, y: number): Cell {
    return { col: Math.floor((x - this.left) / this.cell), row: Math.floor((y - this.top) / this.cell) };
  }

  private markTarget(): void {
    const next = this.game.nextStep;
    if (!next) return;
    const at = this.center(next);
    this.s.setTarget(at.x, at.y);
  }

  private step(c: Cell): void {
    if (this.s.locked) return;
    const from = this.center(this.game.pos);
    const next = this.game.nextStep;
    const out = this.game.step(c);
    this.s.feedback(out, {
      say: line('christmas.maze.hint'),
      show: () => {
        if (!next) return;
        const at = this.center(next);
        this.s.glow(at.x, at.y, this.cell * 0.45);
      },
    });
    if (out.verdict === 'wrong') {
      this.dragging = false;
      this.s.shake(this.sled);
      return;
    }
    if (out.verdict !== 'right') return;
    const to = this.center(this.game.pos);
    this.tracks.lineStyle(6, Palette.snowShade, 1).lineBetween(from.x, from.y + 8, to.x, to.y + 8);
    this.sled.setFlipX(to.x < from.x);
    this.s.tweens.add({ targets: this.sled, x: to.x, y: to.y, duration: 180 });
    this.markTarget();
    if (out.done) this.s.finish(line('christmas.maze.done'));
  }
}
