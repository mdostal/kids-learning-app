/**
 * The snowy maze. A sled sits at the start; little fir trees make the walls.
 * The child taps (or drags onto) the snowy square next to the sled to move it,
 * one step at a time, until it reaches the present.
 *
 * Easy: a small maze with one short dead end. Hard: a bigger maze with a
 * long dead end loop.
 */

import { contentOf, type Ladder, type Mode } from '../progress';
import { Activity, IGNORED, type Outcome } from './rules';

export interface Cell {
  col: number;
  row: number;
}

/** '#' fir tree (wall), '.' snow path, 'S' start, 'G' goal (the present). */
export const MAZES: Record<Ladder, readonly string[]> = {
  easy: [
    'S...##', //
    '###.##',
    '##...#',
    '####.G',
  ],
  hard: [
    'S.#.....', //
    '#.#.###.',
    '#...#...',
    '###.#.##',
    'G...#...',
  ],
};

export class MazeGrid {
  readonly cols: number;
  readonly rows: number;
  readonly start: Cell;
  readonly goal: Cell;

  constructor(readonly lines: readonly string[]) {
    this.rows = lines.length;
    this.cols = lines[0]?.length ?? 0;
    if (lines.some((l) => l.length !== this.cols)) throw new Error('Maze rows must all be the same length');
    this.start = this.find('S');
    this.goal = this.find('G');
  }

  private find(ch: string): Cell {
    for (let row = 0; row < this.rows; row++) {
      const col = this.lines[row].indexOf(ch);
      if (col >= 0) return { col, row };
    }
    throw new Error(`Maze has no "${ch}"`);
  }

  inside(c: Cell): boolean {
    return c.col >= 0 && c.row >= 0 && c.col < this.cols && c.row < this.rows;
  }

  open(c: Cell): boolean {
    return this.inside(c) && this.lines[c.row][c.col] !== '#';
  }

  neighbours(c: Cell): Cell[] {
    return [
      { col: c.col + 1, row: c.row },
      { col: c.col - 1, row: c.row },
      { col: c.col, row: c.row + 1 },
      { col: c.col, row: c.row - 1 },
    ].filter((n) => this.open(n));
  }

  /** Shortest path from `from` to the goal, both included (empty if there is none). */
  path(from: Cell): Cell[] {
    const key = (c: Cell) => `${c.col},${c.row}`;
    const prev = new Map<string, Cell | null>([[key(from), null]]);
    const queue: Cell[] = [from];
    while (queue.length) {
      const c = queue.shift()!;
      if (sameCell(c, this.goal)) {
        const out: Cell[] = [];
        for (let at: Cell | null = c; at; at = prev.get(key(at)) ?? null) out.unshift(at);
        return out;
      }
      for (const n of this.neighbours(c)) {
        if (prev.has(key(n))) continue;
        prev.set(key(n), c);
        queue.push(n);
      }
    }
    return [];
  }
}

export function sameCell(a: Cell, b: Cell): boolean {
  return a.col === b.col && a.row === b.row;
}

export function adjacent(a: Cell, b: Cell): boolean {
  return Math.abs(a.col - b.col) + Math.abs(a.row - b.row) === 1;
}

export class MazeGame extends Activity {
  readonly grid: MazeGrid;
  pos: Cell;
  /** Every cell the sled has been on (for the sled tracks in the snow). */
  readonly trail: Cell[];

  constructor(mode: Mode) {
    super(mode);
    this.grid = new MazeGrid(contentOf(MAZES, mode));
    this.pos = this.grid.start;
    this.trail = [this.pos];
  }

  /** The next square on the way to the present (what "show me" points at). */
  get nextStep(): Cell | undefined {
    return this.grid.path(this.pos)[1];
  }

  /**
   * The child tapped a square. Next to the sled and snowy: the sled slides
   * there (going back is fine too). A fir tree, or a square too far away:
   * a gentle hint. The sled's own square, or off the maze: nothing happens.
   */
  step(to: Cell): Outcome {
    if (this.done || !this.grid.inside(to) || sameCell(to, this.pos)) return IGNORED;
    if (!adjacent(to, this.pos) || !this.grid.open(to)) return this.wrong();
    this.pos = to;
    this.trail.push(to);
    const atGoal = sameCell(to, this.grid.goal);
    // Every good step earns a point; the hint ladder starts over after each one.
    return this.right(true, atGoal);
  }
}
