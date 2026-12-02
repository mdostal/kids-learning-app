/**
 * CA-03 Mazes (docs/plan/activities.md 5.6): draw a path with a finger from
 * Nubbin to a friend. Built on the Christmas maze engine (MazeGrid): the
 * view turns the finger into grid cells and hands each new cell here.
 *
 * - The next open cell beside the line's end: the line grows (a point).
 * - The cell the line just came from: the line shrinks back (fine, no hint).
 * - A wall, or a cell that is not beside the end: the line stops there
 *   gently (the hint ladder: first a spoken hint, then the next cell glows).
 * - Reaching the friend finishes the maze; the last maze earns the star.
 *
 * L1 and L2 mazes are drawn by hand in content/calm/levels.json; L3 mazes
 * are generated from the seed and always have exactly one path.
 */

import type { Mode } from '../../progress';
import { adjacent, MazeGrid, sameCell, type Cell } from '../maze';
import { Activity, IGNORED, randInt, shuffle, type Outcome, type Rng } from '../rules';
import { calmLevel } from './levels';

/**
 * A perfect maze (one path between any two squares, so exactly one path from
 * start to goal), by a seeded recursive backtracker. cols and rows are odd:
 * rooms sit on odd cells, walls between them. Start top left, goal bottom
 * right.
 */
export function generateMaze(rng: Rng, cols: number, rows: number): string[] {
  if (cols % 2 === 0 || rows % 2 === 0 || cols < 3 || rows < 3) throw new Error('Maze size must be odd and at least 3');
  const g: string[][] = Array.from({ length: rows }, () => Array<string>(cols).fill('#'));
  const stack: Cell[] = [{ col: 1, row: 1 }];
  g[1][1] = '.';
  while (stack.length) {
    const c = stack[stack.length - 1];
    const next = shuffle(rng, [
      { col: c.col + 2, row: c.row },
      { col: c.col - 2, row: c.row },
      { col: c.col, row: c.row + 2 },
      { col: c.col, row: c.row - 2 },
    ]).filter((n) => n.col > 0 && n.row > 0 && n.col < cols - 1 && n.row < rows - 1 && g[n.row][n.col] === '#');
    if (next.length === 0) {
      stack.pop();
      continue;
    }
    const n = next[randInt(rng, 0, next.length - 1)];
    g[(c.row + n.row) / 2][(c.col + n.col) / 2] = '.';
    g[n.row][n.col] = '.';
    stack.push(n);
  }
  g[1][1] = 'S';
  g[rows - 2][cols - 2] = 'G';
  return g.map((r) => r.join(''));
}

/** How many different simple paths lead from start to goal (stops counting at `cap`). */
export function countPaths(grid: MazeGrid, cap = 2): number {
  const seen = new Set<string>();
  const key = (c: Cell) => `${c.col},${c.row}`;
  let found = 0;
  const walk = (c: Cell): void => {
    if (found >= cap) return;
    if (sameCell(c, grid.goal)) {
      found++;
      return;
    }
    seen.add(key(c));
    for (const n of grid.neighbours(c)) if (!seen.has(key(n))) walk(n);
    seen.delete(key(c));
  };
  walk(grid.start);
  return found;
}

export class MazeTrace extends Activity {
  readonly config: ReturnType<typeof calmLevel<'mazes'>>;
  readonly mazes: MazeGrid[];
  round = 0;
  /** The finger's line in this maze, from the start to its end. */
  line: Cell[] = [];

  constructor(mode: Mode, rng: Rng, level?: number) {
    super(mode);
    const c = (this.config = calmLevel('mazes', mode, level));
    const gen = 'generate' in c ? c.generate : undefined;
    const drawn: readonly (readonly string[])[] = ('mazes' in c ? c.mazes : undefined) ?? [];
    this.mazes = Array.from({ length: c.rounds }, (_, i) => new MazeGrid(gen ? generateMaze(rng, gen.cols, gen.rows) : drawn[i % drawn.length]));
    this.line = [this.grid.start];
  }

  get grid(): MazeGrid {
    return this.mazes[Math.min(this.round, this.mazes.length - 1)];
  }

  get end(): Cell {
    return this.line[this.line.length - 1];
  }

  /** The next cell on the way to the friend (what "show me" lights up). */
  get nextStep(): Cell | undefined {
    return this.grid.path(this.end)[1];
  }

  /** The finger is over a cell. */
  enter(to: Cell): Outcome {
    if (this.done || this.atGoal || !this.grid.inside(to) || sameCell(to, this.end)) return IGNORED;
    const prev = this.line[this.line.length - 2];
    if (prev && sameCell(prev, to)) {
      this.line.pop();
      return IGNORED;
    }
    // Already on the line further back: the finger crossed its own line; nothing happens.
    if (this.line.some((c) => sameCell(c, to)) && this.grid.open(to)) return IGNORED;
    if (!adjacent(to, this.end) || !this.grid.open(to)) return this.wrong();
    this.line.push(to);
    if (!sameCell(to, this.grid.goal)) return this.right(true, false);
    const last = this.round === this.mazes.length - 1;
    return this.right(true, last);
  }

  /** After the friend is reached: on to the next maze. */
  nextMaze(): boolean {
    if (this.round >= this.mazes.length - 1) return false;
    this.round++;
    this.line = [this.grid.start];
    return true;
  }

  /** The line has reached the friend. */
  get atGoal(): boolean {
    return sameCell(this.end, this.grid.goal);
  }
}
