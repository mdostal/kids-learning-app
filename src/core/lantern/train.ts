/**
 * Tiny Train & Village Track Builder (PANT-2831, docs/plan/train-table.md): a grid of wooden
 * track pieces on the Meadow Overlook table. Each piece has open ends on some of its four sides;
 * two pieces join when their ends face each other. Placing a piece turns it to join its
 * neighbours, and turns a loose neighbour to join it, so a small child seldom has to turn anything.
 */
export const dirs = ['n', 'e', 's', 'w'] as const;
export type Dir = (typeof dirs)[number];
const back: Record<Dir, Dir> = { n: 's', e: 'w', s: 'n', w: 'e' };

/** Pieces a child lays from the rack. A cottage is scenery: it has no track. */
export const pieces = ['straight', 'curve', 'bridge', 'tunnel', 'chime', 'switch', 'cottage'] as const;
export type Piece = (typeof pieces)[number];
/** Fixed stops of the lessons: three stations and the bumper at the end of a dead-end line. */
export const stops = ['bakery', 'cabin', 'shore', 'buffer'] as const;
export type Stop = (typeof stops)[number];
export type Kind = Piece | Stop;
export type Ground = 'grass' | 'river' | 'hill';

export interface Tile {
  kind: Kind;
  /** Quarter turns clockwise. */
  rot: number;
  /** Part of the lesson's table: it cannot be moved. */
  fixed?: boolean;
  /** Which branch a switch sends the train down (0 straight on, 1 the side branch). */
  to?: 0 | 1;
}

export interface Board {
  cols: number;
  rows: number;
  tiles: (Tile | null)[];
  ground: Ground[];
  /** Squares whose piece the child turned by hand: the game leaves those the way she set them. */
  byHand?: ReadonlySet<number>;
}

/** The ends of each kind before turning. A switch lists its trunk first, then its two branches. */
const ends: Record<Kind, readonly Dir[]> = {
  straight: ['w', 'e'],
  bridge: ['w', 'e'],
  tunnel: ['w', 'e'],
  chime: ['w', 'e'],
  cabin: ['w', 'e'],
  curve: ['n', 'e'],
  switch: ['w', 'e', 'n'],
  bakery: ['e'],
  shore: ['w'],
  buffer: ['w'],
  cottage: [],
};

export function isTrack(kind: Kind): boolean {
  return ends[kind].length > 0;
}

/** How many ways round a piece has. A straight piece looks the same turned twice, so it has two. */
export function ways(kind: Kind): number {
  return ends[kind].length === 2 && kind !== 'curve' ? 2 : 4;
}

export function edges(tile: Tile): Dir[] {
  return ends[tile.kind].map((d) => dirs[(dirs.indexOf(d) + tile.rot) % 4]);
}

export function neighbour(board: Board, at: number, d: Dir): number | undefined {
  const x = (at % board.cols) + (d === 'e' ? 1 : d === 'w' ? -1 : 0);
  const y = Math.floor(at / board.cols) + (d === 's' ? 1 : d === 'n' ? -1 : 0);
  if (x < 0 || y < 0 || x >= board.cols || y >= board.rows) return undefined;
  return y * board.cols + x;
}

/** True when the piece at `at` has an end on side `d` and the piece there has an end facing it. */
export function joined(board: Board, at: number, d: Dir): boolean {
  const tile = board.tiles[at];
  if (!tile || !edges(tile).includes(d)) return false;
  const next = neighbour(board, at, d);
  const other = next === undefined ? null : board.tiles[next];
  return !!other && edges(other).includes(back[d]);
}

/** Track ends that lead nowhere. A station or bumper at the end of a line has no loose end. */
export function looseEnds(board: Board): number {
  let n = 0;
  board.tiles.forEach((tile, at) => {
    if (tile) for (const d of edges(tile)) if (!joined(board, at, d)) n++;
  });
  return n;
}

/**
 * A track piece that joins nothing, is not part of a lesson and was not turned by the child's own
 * hand: the game may turn it to join a newcomer.
 */
export function loose(board: Board, at: number): boolean {
  const tile = board.tiles[at];
  if (!tile || tile.fixed || board.byHand?.has(at) || !isTrack(tile.kind)) return false;
  return edges(tile).every((d) => !joined(board, at, d));
}

/**
 * The turn that joins the most neighbours. Ranked in order, each before the next: an end on the
 * `must` side; then real joins (an end that meets a piece's end as it lies); then ends that point at
 * a loose piece, which will be turned to meet it (settle); then the fewest ends off the table or
 * into a piece with no matching end. So one real join beats any number of loose neighbours, and a
 * piece laid at the end of a line carries the line on. A piece that would join nothing keeps the
 * turn it has (`prefer`: unturned when new), so a row begun at the table's edge lies as a line.
 */
export function fit(board: Board, at: number, kind: Kind, prefer = 0, must?: Dir): number {
  const base = { ...board, tiles: board.tiles.slice() };
  base.tiles[at] = null;
  let best = prefer,
    score = -Infinity;
  const n = ways(kind);
  for (let k = 0; k < n; k++) {
    const rot = (prefer + k) % n;
    const trial = { ...base, tiles: base.tiles.slice() };
    trial.tiles[at] = { kind, rot };
    let forced = 0,
      real = 0,
      meets = 0,
      dead = 0;
    for (const d of edges({ kind, rot })) {
      const next = neighbour(base, at, d);
      if (d === must) forced++;
      if (joined(trial, at, d)) real++;
      else if (next !== undefined && loose(base, next)) meets++;
      else if (next === undefined || base.tiles[next]) dead++;
    }
    // A piece has at most three ends, so each rank outweighs all below it.
    const s = forced * 1000 + real * 100 + meets * 10 - dead;
    if (real + meets && s > score) {
      score = s;
      best = rot;
    }
  }
  return best;
}

/**
 * After a piece is laid: each of its open ends that points at a loose piece turns that piece to
 * join it, and so on along the line. A piece that already joins something is never turned.
 */
export function settle(board: Board, at: number): void {
  const tile = board.tiles[at];
  if (!tile) return;
  for (const d of edges(tile)) {
    if (joined(board, at, d)) continue;
    const next = neighbour(board, at, d);
    if (next === undefined || !loose(board, next)) continue;
    const other = board.tiles[next]!;
    other.rot = fit(board, next, other.kind, other.rot, back[d]);
    // Each turn joins one more loose piece, so this ends.
    if (joined(board, at, d)) settle(board, next);
  }
}

/** Where a train entering a piece from side `from` leaves it. A stop at the end of a line ends the ride. */
export function exits(tile: Tile, from: Dir): Dir | undefined {
  const e = edges(tile);
  if (e.length < 2 || !e.includes(from)) return undefined;
  if (tile.kind !== 'switch') return e.find((d) => d !== from);
  // Into the trunk: down the set branch. From either branch: back out of the trunk.
  return from === e[0] ? e[1 + (tile.to ?? 0)] : e[0];
}

export interface Ride {
  /** The pieces the train passes, in order, starting where it set off. */
  path: number[];
  /** The train came back to where it started, heading the same way. */
  loop: boolean;
}

/** Run the train from `start`, leaving it on side `heading` (its first end if not given). */
export function ride(board: Board, start: number, heading?: Dir): Ride {
  const first = board.tiles[start];
  const path = [start];
  if (!first || !isTrack(first.kind)) return { path, loop: false };
  let at = start;
  let leave: Dir | undefined = heading ?? edges(first)[0];
  const seen = new Set<string>();
  while (leave && joined(board, at, leave)) {
    const next = neighbour(board, at, leave)!;
    const from = back[leave];
    const key = next + from;
    if (seen.has(key)) return { path, loop: true };
    seen.add(key);
    path.push(next);
    if (next === start) return { path, loop: true };
    at = next;
    leave = exits(board.tiles[at]!, from);
  }
  return { path, loop: false };
}

/**
 * The ride the engine button gives. A lesson's train leaves the Bakery. On any other table the
 * train goes where the track goes: round a closed loop when there is one (the longest), else from
 * one end of the longest run of track to its other end. Ties go to the first piece in reading
 * order. Undefined when there is no track at all.
 */
export function journey(board: Board): Ride | undefined {
  const bakery = board.tiles.findIndex((t) => t?.kind === 'bakery');
  if (bakery >= 0) return ride(board, bakery);
  // A closed loop comes back to its first square; a run that only ends in a loop ranks below it.
  const rank = (r: Ride) => (!r.loop ? 0 : r.path.length > 1 && r.path.at(-1) === r.path[0] ? 2 : 1);
  let best: Ride | undefined;
  board.tiles.forEach((tile, at) => {
    if (!tile || !isTrack(tile.kind)) return;
    for (const d of edges(tile)) {
      const r = ride(board, at, d);
      if (!best || rank(r) > rank(best) || (rank(r) === rank(best) && r.path.length > best.path.length)) best = r;
    }
  });
  return best;
}

// Lessons --------------------------------------------------------------------

interface Gap {
  at: number;
  kind: Piece;
}
interface Step {
  /** The spoken cue (a key under train.). */
  cue: string;
  gaps: Gap[];
  /** The switch that must be set, and to which branch. */
  flip?: { at: number; to: 0 | 1 };
}
interface Level {
  cols: number;
  rows: number;
  ground: Partial<Record<number, Ground>>;
  tiles: Record<number, Tile>;
  steps: Step[];
}

const w = 6;
const xy = (x: number, y: number) => y * w + x;

/**
 * Light: a loop round the table with four gaps, taught one at a time: a straight, the curve where
 * the track turns right, the bridge over the river and the tunnel through the hill.
 */
const LIGHT: Level = {
  cols: w,
  rows: 4,
  ground: { [xy(3, 1)]: 'river', [xy(3, 2)]: 'river', [xy(3, 3)]: 'river', [xy(0, 1)]: 'hill' },
  tiles: {
    [xy(0, 0)]: { kind: 'curve', rot: 1 },
    [xy(1, 0)]: { kind: 'straight', rot: 0 },
    [xy(3, 0)]: { kind: 'straight', rot: 0 },
    [xy(4, 0)]: { kind: 'straight', rot: 0 },
    [xy(5, 1)]: { kind: 'straight', rot: 1 },
    [xy(5, 2)]: { kind: 'curve', rot: 3 },
    [xy(4, 2)]: { kind: 'straight', rot: 0 },
    [xy(2, 2)]: { kind: 'chime', rot: 0 },
    [xy(1, 2)]: { kind: 'straight', rot: 0 },
    [xy(0, 2)]: { kind: 'curve', rot: 0 },
    [xy(1, 3)]: { kind: 'cottage', rot: 0 },
    [xy(4, 3)]: { kind: 'cottage', rot: 0 },
  },
  steps: [
    { cue: 'straight', gaps: [{ at: xy(2, 0), kind: 'straight' }] },
    { cue: 'curve', gaps: [{ at: xy(5, 0), kind: 'curve' }] },
    { cue: 'bridge', gaps: [{ at: xy(3, 2), kind: 'bridge' }] },
    { cue: 'tunnel', gaps: [{ at: xy(0, 1), kind: 'tunnel' }] },
  ],
};

/**
 * Deeper: Bakery to the Reading Cabin, then set the switch to turn left (not on to the bumper)
 * and lay the last curve to Shell Shore.
 */
const DEEPER: Level = {
  cols: w,
  rows: 4,
  ground: { [xy(2, 2)]: 'river', [xy(2, 3)]: 'river', [xy(5, 3)]: 'hill' },
  tiles: {
    [xy(0, 1)]: { kind: 'bakery', rot: 0 },
    [xy(3, 1)]: { kind: 'cabin', rot: 0 },
    [xy(4, 1)]: { kind: 'switch', rot: 0, to: 0 },
    [xy(5, 1)]: { kind: 'buffer', rot: 0 },
    [xy(5, 0)]: { kind: 'shore', rot: 0 },
    [xy(0, 3)]: { kind: 'cottage', rot: 0 },
    [xy(3, 3)]: { kind: 'cottage', rot: 0 },
  },
  steps: [
    {
      cue: 'cabin',
      gaps: [
        { at: xy(1, 1), kind: 'straight' },
        { at: xy(2, 1), kind: 'straight' },
      ],
    },
    { cue: 'switch', gaps: [], flip: { at: xy(4, 1), to: 1 } },
    { cue: 'shore', gaps: [{ at: xy(4, 0), kind: 'curve' }] },
  ],
};

export const LEVELS = [LIGHT, DEEPER] as const;

function lay(level: Level): Board {
  const n = level.cols * level.rows;
  return {
    cols: level.cols,
    rows: level.rows,
    ground: Array.from({ length: n }, (_, i) => level.ground[i] ?? 'grass'),
    tiles: Array.from({ length: n }, (_, i) => (level.tiles[i] ? { ...level.tiles[i], fixed: true } : null)),
  };
}

export const FREE_COLS = 8;
export const FREE_ROWS = 5;
const FREE_GROUND: Partial<Record<number, Ground>> = { 3: 'river', 11: 'river', 19: 'river', 27: 'river', 35: 'river', 32: 'hill', 33: 'hill' };

export function emptyTable(): Board {
  const n = FREE_COLS * FREE_ROWS;
  return {
    cols: FREE_COLS,
    rows: FREE_ROWS,
    ground: Array.from({ length: n }, (_, i) => FREE_GROUND[i] ?? 'grass'),
    tiles: Array.from({ length: n }, () => null),
  };
}

// Saving ---------------------------------------------------------------------

/** One laid piece of the free table, as saved. */
export interface SavedPiece {
  at: number;
  kind: Piece;
  rot: number;
  to?: 0 | 1;
}
export interface TrainSave {
  /** Guided goals finished: 0, 1 (the loop) or 2 (the loop and the three stops). */
  done: number;
  table: SavedPiece[];
}

export function parseTrain(v: unknown): TrainSave | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const o = v as Record<string, unknown>;
  const done = o.done === 1 || o.done === 2 ? o.done : 0;
  const table: SavedPiece[] = [];
  const taken = new Set<number>();
  if (Array.isArray(o.table)) {
    for (const p of o.table.slice(0, FREE_COLS * FREE_ROWS)) {
      if (!p || typeof p !== 'object') continue;
      const { at, kind, rot, to } = p as Record<string, unknown>;
      if (!Number.isInteger(at) || (at as number) < 0 || (at as number) >= FREE_COLS * FREE_ROWS || taken.has(at as number)) continue;
      if (!pieces.includes(kind as Piece) || !Number.isInteger(rot) || (rot as number) < 0 || (rot as number) > 3) continue;
      taken.add(at as number);
      const piece: SavedPiece = { at: at as number, kind: kind as Piece, rot: rot as number };
      if (kind === 'switch') piece.to = to === 1 ? 1 : 0;
      table.push(piece);
    }
  }
  if (!done && !table.length) return undefined;
  return { done, table };
}

// The game -------------------------------------------------------------------

export type Placed = 'laid' | 'turned' | 'wrong';

export class TrainTable {
  free: boolean;
  done: number;
  level: number;
  step = 0;
  private guided: Board;
  private sandbox: Board;
  /** Squares of the free table whose piece she turned herself. Not saved. */
  private byHand = new Set<number>();

  constructor(save?: TrainSave) {
    this.done = save?.done ?? 0;
    this.level = this.done % 2;
    this.guided = lay(LEVELS[this.level]);
    this.sandbox = { ...emptyTable(), byHand: this.byHand };
    for (const p of save?.table ?? []) {
      const tile: Tile = { kind: p.kind, rot: p.rot };
      if (p.kind === 'switch') tile.to = p.to ?? 0;
      this.sandbox.tiles[p.at] = tile;
    }
    // A child who has built a railway comes back to it, lessons finished or not.
    this.free = this.done >= 2 || this.sandbox.tiles.some(Boolean);
  }

  get board(): Board {
    return this.free ? this.sandbox : this.guided;
  }

  /** The lesson step being taught, if any. */
  get lesson(): Step | undefined {
    return this.free ? undefined : LEVELS[this.level].steps[this.step];
  }

  /** The next gap or switch the lesson is waiting for. */
  get goal(): { at: number; kind: Piece | 'flip' } | undefined {
    const step = this.lesson;
    if (!step) return undefined;
    const gap = step.gaps.find((g) => !this.guided.tiles[g.at]);
    if (gap) return gap;
    return step.flip ? { at: step.flip.at, kind: 'flip' } : undefined;
  }

  save(): TrainSave {
    const table: SavedPiece[] = [];
    this.sandbox.tiles.forEach((t, at) => {
      if (!t || t.fixed) return;
      const piece: SavedPiece = { at, kind: t.kind as Piece, rot: t.rot };
      if (t.kind === 'switch') piece.to = t.to ?? 0;
      table.push(piece);
    });
    return { done: this.done, table };
  }

  /** Lay a piece, or turn the one already there when it is the same piece. */
  place(kind: Piece, at: number): Placed {
    const board = this.board;
    const here = board.tiles[at];
    if (here === undefined || here?.fixed) return 'wrong';
    if (!this.free) {
      const gap = this.lesson?.gaps.find((g) => g.at === at);
      if (!gap || here || gap.kind !== kind || this.goal?.kind === 'flip') return 'wrong';
      const rot = fit(board, at, kind);
      const tile = { kind, rot, fixed: true };
      board.tiles[at] = tile;
      // Every end joins track, or faces another gap of this step still to be filled.
      const open = (d: Dir) => {
        const next = neighbour(board, at, d);
        return next !== undefined && !board.tiles[next] && this.lesson!.gaps.some((g) => g.at === next);
      };
      if (edges(tile).some((d) => !joined(board, at, d) && !open(d))) {
        board.tiles[at] = null;
        return 'wrong';
      }
      this.advance();
      return 'laid';
    }
    if (here && here.kind === kind) {
      this.turn(at);
      return 'turned';
    }
    // A new piece on the square: the turn she gave the old one goes with it.
    this.byHand.delete(at);
    const tile: Tile = { kind, rot: isTrack(kind) ? fit(board, at, kind) : 0 };
    if (kind === 'switch') tile.to = 0;
    board.tiles[at] = tile;
    settle(board, at);
    return 'laid';
  }

  /**
   * Turn a piece on the free table a quarter turn. This turn is the child's own: its neighbours
   * stay as they are, and the game does not turn the piece again for as long as it lies there.
   */
  turn(at: number): boolean {
    const here = this.free ? this.sandbox.tiles[at] : null;
    if (!here) return false;
    here.rot = (here.rot + 1) % ways(here.kind);
    this.byHand.add(at);
    return true;
  }

  /** Flip a switch. Returns false when there is no switch there. */
  flip(at: number): boolean {
    const tile = this.board.tiles[at];
    if (tile?.kind !== 'switch') return false;
    // In a lesson the switch only moves while the lesson asks for it, so a finished route stays set.
    if (!this.free && this.lesson?.flip?.at !== at) return false;
    tile.to = tile.to ? 0 : 1;
    this.advance();
    return true;
  }

  /** Lift a piece off the free table. */
  lift(at: number): boolean {
    if (!this.free || !this.sandbox.tiles[at]) return false;
    this.sandbox.tiles[at] = null;
    this.byHand.delete(at);
    return true;
  }

  /** Sweep the free table. Returns what was on it, so restore() can bring it back. */
  clear(): (Tile | null)[] {
    const was = this.sandbox.tiles.map((t) => t && { ...t });
    if (this.free) {
      this.sandbox.tiles.fill(null);
      this.byHand.clear();
    }
    return was;
  }

  /**
   * Put back a table that clear() swept: every piece where it was, turned and set as it was. A
   * piece laid since the sweep stays only where the old table had an empty square.
   */
  restore(tiles: readonly (Tile | null)[]): void {
    if (tiles.length !== this.sandbox.tiles.length) return;
    tiles.forEach((t, at) => {
      if (!t) return;
      this.sandbox.tiles[at] = { ...t };
      this.byHand.delete(at);
    });
  }

  /** True when the current level was just finished (the caller runs the train, then calls next()). */
  get finished(): boolean {
    return !this.free && this.step >= LEVELS[this.level].steps.length;
  }

  /** After a finished level: count the goal, then the next level, or free play after both. */
  next(): void {
    if (!this.finished) return;
    this.done = Math.max(this.done, this.level + 1);
    if (this.level + 1 < LEVELS.length) this.startLevel(this.level + 1);
    else {
      this.free = true;
      this.startLevel(0);
    }
  }

  /** Switch between the lessons and free play. Nothing laid in either is lost. */
  toggle(): void {
    this.free = !this.free;
    if (!this.free && this.finished) this.startLevel(this.done % 2);
  }

  private startLevel(level: number): void {
    this.level = level;
    this.step = 0;
    this.guided = lay(LEVELS[level]);
  }

  private advance(): void {
    for (let step = this.lesson; step; step = this.lesson) {
      const flipped = !step.flip || this.guided.tiles[step.flip.at]?.to === step.flip.to;
      if (!step.gaps.every((g) => this.guided.tiles[g.at]) || !flipped) return;
      this.step++;
    }
  }
}
