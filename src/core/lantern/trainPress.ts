/**
 * The train table's rules for free play, with no screen (train table redo, story tt-03; design
 * discussion 3.2 and 3.3): what a press does by what is in her hand and what is on the square,
 * laying and rubbing along a finger's path, the Turn and Rubber tools, the marks of a hand turn,
 * Undo's list, and the click-together that GO uses when nothing can run.
 *
 * These stand beside today's rules in train.ts and use its fit unchanged. A press acts when the
 * finger lands; nothing here waits or counts time. Nothing here is saved but the pieces, in today's form.
 */
import { dirs, edges, emptyTable, fit, isTrack, joined, loose, neighbour, pieces, settle, ways, type Board, type Dir, type Kind, type Piece, type SavedPiece, type Tile } from './train';

/** The rack's special pieces. Plain track (a straight or a curve) is the one Track item. */
export const specials = ['switch', 'bridge', 'tunnel', 'chime', 'cottage'] as const;
export type Special = (typeof specials)[number];
/** What can be in her hand: Track, a special piece, or one of the two tools. */
export const hands = ['track', ...specials, 'turn', 'rubber'] as const;
export type Hand = (typeof hands)[number];

/** A piece's own answer to a press: a switch flips, a chime rings, a cottage's door opens and shuts, the rest wobble. */
export type Answer = 'flip' | 'ring' | 'door' | 'wobble';

/** What one step of Undo's list was. */
export type StepKind = 'press' | 'line' | 'rub' | 'turn' | 'flip' | 'sweep';
/** How many steps Undo keeps. */
export const UNDO_STEPS = 20;

/** One thing Undo can take back: each square it changed, as that square was before. */
export interface UndoStep {
  kind: StepKind;
  was: Map<number, { tile: Tile | null; byHand: boolean }>;
}

/** Her railway for one visit. Only the pieces are saved (tablePieces); the marks and the list are not. */
export interface FreeTable {
  /** The table. Its `byHand` is the set below, so today's fit leaves her hand turns alone. */
  board: Board;
  /** Squares whose piece she turned with the Turn tool. */
  byHand: Set<number>;
  /** Undo's list, newest last. */
  steps: UndoStep[];
}

/** Where the engine is, for the two rules that need it: a standing engine is a button, and the square under a moving one cannot be lifted. */
export interface Engine {
  at: number;
  moving: boolean;
}

/** What a change to the table did: the squares whose piece or mark changed, in reading order, and its Undo step. */
export interface Changed {
  changed: number[];
  /** Undefined when nothing changed. */
  step?: UndoStep;
}

export interface Pressed extends Changed {
  /**
   * What the press did:
   * - `go`: the standing engine was pressed; the train goes (the caller starts it).
   * - `laid`: `kind` was laid, in place of `over` if a piece lay there.
   * - `answer`: the piece gave its own `answer`; only a flip changes anything.
   * - `turned`: the Turn tool gave the piece a quarter turn.
   * - `lifted`: the Rubber lifted `kind`.
   * - `no-piece`: `tool` found an empty square; its picture blinks at her finger and the Track item hops.
   * - `off`: not a square of the table.
   */
  did: 'go' | 'laid' | 'answer' | 'turned' | 'lifted' | 'no-piece' | 'off';
  at: number;
  answer?: Answer;
  kind?: Kind;
  over?: Kind;
  tool?: 'turn' | 'rubber';
}

export interface Drawn extends Changed {
  /** The squares that got new track, in the order the finger reached them. */
  laid: number[];
}

export interface Rubbed extends Changed {
  /** The squares a piece was lifted from, in the order the finger reached them. */
  lifted: number[];
}

const back = (d: Dir): Dir => dirs[(dirs.indexOf(d) + 2) % 4];
const plain = (tile: Tile) => tile.kind === 'straight' || tile.kind === 'curve';
/** A lesson's piece, or a lesson's stop: never hers to change. */
const held = (tile: Tile) => !!tile.fixed || !(pieces as readonly Kind[]).includes(tile.kind);
const same = (a: Tile | null, b: Tile | null) => (a && b ? a.kind === b.kind && a.rot === b.rot && a.to === b.to : a === b);
const onTable = (board: Board, at: number) => Number.isInteger(at) && at >= 0 && at < board.tiles.length;

/** Open her railway from its saved pieces. The marks of hand turns and Undo's list start empty every visit. */
export function openTable(saved: readonly SavedPiece[] = []): FreeTable {
  const byHand = new Set<number>();
  const board: Board = { ...emptyTable(), byHand };
  for (const p of saved) {
    if (!onTable(board, p.at)) continue;
    const tile: Tile = { kind: p.kind, rot: p.rot };
    if (p.kind === 'switch') tile.to = p.to ?? 0;
    board.tiles[p.at] = tile;
  }
  return { board, byHand, steps: [] };
}

/** The table's pieces in today's save form, in reading order: kind and turn, and the way a switch is set. */
export function tablePieces(table: FreeTable): SavedPiece[] {
  const saved: SavedPiece[] = [];
  table.board.tiles.forEach((tile, at) => {
    if (!tile || held(tile)) return;
    const p: SavedPiece = { at, kind: tile.kind as Piece, rot: tile.rot };
    if (tile.kind === 'switch') p.to = tile.to ?? 0;
    saved.push(p);
  });
  return saved;
}

// Undo's list ------------------------------------------------------------------

/** Add a step. Past 20, the oldest step goes, but never the last sweep. */
function remember(table: FreeTable, step: UndoStep): void {
  table.steps.push(step);
  while (table.steps.length > UNDO_STEPS) {
    const kept = table.steps.map((s) => s.kind).lastIndexOf('sweep');
    table.steps.splice(kept === 0 ? 1 : 0, 1);
  }
}

/**
 * Do `work` on the table and write down what it changed as one Undo step. Work that changes nothing
 * makes no step. With `into` (a step still on the list) the change joins that step, so a finger's
 * landing and its whole slide are one step.
 */
function change(table: FreeTable, kind: StepKind, into: UndoStep | undefined, work: () => void): Changed {
  const { board, byHand } = table;
  const tiles = board.tiles.map((t) => t && { ...t });
  const marks = new Set(byHand);
  work();
  const changed: number[] = [];
  board.tiles.forEach((tile, at) => {
    if (!same(tiles[at], tile) || marks.has(at) !== byHand.has(at)) changed.push(at);
  });
  if (!changed.length) return { changed };
  const index = into ? table.steps.indexOf(into) : -1;
  let step = index < 0 ? undefined : into;
  if (step) step.kind = kind;
  else {
    step = { kind, was: new Map() };
    remember(table, step);
  }
  // Two fingers can draw at once. A square a newer step already wrote down belongs to that step:
  // Undo takes the newer step back first, and this one must not then put the square forward again.
  const newer = index < 0 ? [] : table.steps.slice(index + 1);
  for (const at of changed) {
    if (step.was.has(at) || newer.some((s) => s.was.has(at))) continue;
    step.was.set(at, { tile: tiles[at], byHand: marks.has(at) });
  }
  return { changed, step };
}

/**
 * Take back the last thing done. Each square the step changed goes back to what it was, with its
 * hand-turn mark. For a sweep that is every square the old table had a piece on, so a piece laid
 * since the sweep stays only where the old table had an empty square (first aid's rule).
 * Undefined when there is nothing to take back.
 */
export function undo(table: FreeTable): { kind: StepKind; changed: number[] } | undefined {
  const step = table.steps.pop();
  if (!step) return undefined;
  for (const [at, was] of step.was) {
    table.board.tiles[at] = was.tile && { ...was.tile };
    if (was.byHand) table.byHand.add(at);
    else table.byHand.delete(at);
  }
  return { kind: step.kind, changed: [...step.was.keys()].sort((a, b) => a - b) };
}

/** New table: every piece off, and the marks with them. One step, and the one step Undo never lets go of. */
export function sweep(table: FreeTable): Changed {
  return change(table, 'sweep', undefined, () => {
    table.board.tiles.forEach((tile, at) => {
      if (!tile || held(tile)) return;
      table.board.tiles[at] = null;
      table.byHand.delete(at);
    });
  });
}

// The shape of track -------------------------------------------------------------

/** As first aid's fit counts them: ends that meet an end as the pieces lie, and ends that point at a loose piece. */
function meetings(board: Board, at: number, tile: Tile): { real: number; meets: number } {
  const base = { ...board, tiles: board.tiles.slice() };
  base.tiles[at] = null;
  const trial = { ...base, tiles: base.tiles.slice() };
  trial.tiles[at] = tile;
  let real = 0,
    meets = 0;
  for (const d of edges(tile)) {
    const next = neighbour(base, at, d);
    if (joined(trial, at, d)) real++;
    else if (next !== undefined && loose(base, next)) meets++;
  }
  return { real, meets };
}

/**
 * The game gives track its shape. Each shape is turned by first aid's fit, unchanged; the curve is
 * taken only when it joins more than the straight does (real joins first, then loose neighbours).
 * So a tapped row is a line, and track laid in a corner between two pieces is a curve.
 */
function trackFor(board: Board, at: number): Tile {
  const straight: Tile = { kind: 'straight', rot: fit(board, at, 'straight') };
  const curve: Tile = { kind: 'curve', rot: fit(board, at, 'curve') };
  const worth = (tile: Tile) => {
    const m = meetings(board, at, tile);
    return m.real * 10 + m.meets;
  };
  return worth(curve) > worth(straight) ? curve : straight;
}

/**
 * Track for a square of a drawn line, with an end on each `want` side (one or two sides, along the
 * finger's path). A second end the path does not ask for goes to a track end that already faces
 * the square, else straight on.
 */
function along(board: Board, at: number, want: readonly Dir[]): Tile {
  let best: Tile | undefined;
  let top = -1;
  for (const kind of ['straight', 'curve'] as const) {
    for (let rot = 0; rot < ways(kind); rot++) {
      const tile: Tile = { kind, rot };
      const ends = edges(tile);
      if (!want.every((d) => ends.includes(d))) continue;
      const { real } = meetings(board, at, tile);
      if (real > top) {
        top = real;
        best = tile;
      }
    }
  }
  return best ?? trackFor(board, at);
}

/** Lay a piece on a square as a press does: fitted to its neighbours, and loose neighbours turn to meet it. */
function put(table: FreeTable, at: number, kind: Special | undefined): void {
  const { board } = table;
  const old = board.tiles[at];
  let tile: Tile;
  if (!kind) tile = trackFor(board, at);
  else {
    // A piece that would join nothing lies the way the track it replaces lay.
    const prefer = old && isTrack(old.kind) ? old.rot % ways(kind) : 0;
    tile = { kind, rot: isTrack(kind) ? fit(board, at, kind, prefer) : 0 };
    if (kind === 'switch') tile.to = 0;
  }
  // A new piece on the square: the turn she gave the old one goes with it.
  table.byHand.delete(at);
  board.tiles[at] = tile;
  settle(board, at);
}

// A press ------------------------------------------------------------------------

function ownAnswer(kind: Kind): Answer {
  return kind === 'switch' ? 'flip' : kind === 'chime' ? 'ring' : kind === 'cottage' ? 'door' : 'wobble';
}

/**
 * What a press on a square does (design 3.2). It depends on what is in her hand and what is on the
 * square, and on nothing else:
 *
 * | On the square   | Track           | A special piece                                  | Turn                        | Rubber   |
 * | nothing         | lays track      | lays the piece                                   | no-piece                    | no-piece |
 * | plain track     | wobble          | takes its place (a cottage: wobble)              | a quarter turn              | lifts it |
 * | a special piece | its own answer  | same kind: its own answer; another: takes its place | a quarter turn (cottage: its own answer) | lifts it |
 * | engine standing | go              | go                                               | go                          | go       |
 *
 * `engine` says where the engine is. A standing engine's square is the engine. A moving engine is
 * not a button: the press acts on the square, but the Rubber cannot lift the piece under it.
 */
export function press(table: FreeTable, hand: Hand, at: number, engine?: Engine): Pressed {
  const { board, byHand } = table;
  if (!onTable(board, at)) return { did: 'off', at, changed: [] };
  if (engine && !engine.moving && engine.at === at) return { did: 'go', at, changed: [] };
  const here = board.tiles[at];
  const wobble = (): Pressed => ({ did: 'answer', answer: 'wobble', at, changed: [] });

  if (!here) {
    if (hand === 'turn' || hand === 'rubber') return { did: 'no-piece', at, tool: hand, changed: [] };
    const kind = hand === 'track' ? undefined : hand;
    const done = change(table, 'press', undefined, () => put(table, at, kind));
    return { did: 'laid', at, kind: board.tiles[at]!.kind, ...done };
  }
  if (held(here)) return wobble();

  if (hand === 'rubber') {
    if (engine?.moving && engine.at === at) return wobble();
    const done = change(table, 'press', undefined, () => {
      board.tiles[at] = null;
      byHand.delete(at);
    });
    return { did: 'lifted', at, kind: here.kind, ...done };
  }

  const answer = (): Pressed => {
    const own = ownAnswer(here.kind);
    if (own !== 'flip') return { did: 'answer', answer: own, at, changed: [] };
    const done = change(table, 'flip', undefined, () => {
      here.to = here.to ? 0 : 1;
    });
    return { did: 'answer', answer: own, at, ...done };
  };

  if (hand === 'turn') {
    if (!isTrack(here.kind)) return answer();
    // Her own turn: the neighbours stay, and the game leaves this piece as she set it.
    const done = change(table, 'turn', undefined, () => {
      here.rot = (here.rot + 1) % ways(here.kind);
      byHand.add(at);
    });
    return { did: 'turned', at, ...done };
  }

  // Track never takes a piece's place, and neither does the piece that already lies there.
  if (hand === 'track' || hand === here.kind) return answer();
  // A cottage would cut her line.
  if (hand === 'cottage' && plain(here)) return wobble();
  const done = change(table, 'press', undefined, () => put(table, at, hand));
  return { did: 'laid', at, kind: hand, over: here.kind, ...done };
}

// A finger's path ----------------------------------------------------------------

/**
 * Finger-drawing with Track in her hand: track on each empty square of the path, joined along the
 * path. `squares` is every square the finger has been in, in order, the landing square first.
 *
 * - A square that holds something is passed over and not changed. If its piece has an end facing
 *   the line, the line joins it; if it is loose, it turns to meet the line as the fit turns it.
 * - Loose pieces beside the path are not turned: the line follows the finger.
 * - The line's last piece points straight on, unless a track end already faces it from the side.
 *
 * The screen lays as the finger moves: call again with the longer path and the step of the last
 * call (or of the landing press) as `into`. The line then re-shapes its own last pieces to follow
 * the finger round a corner, and the landing and the whole slide are one Undo step.
 */
export function layPath(table: FreeTable, squares: readonly number[], into?: UndoStep): Drawn {
  const { board, byHand } = table;
  const carried = into && table.steps.includes(into) ? into : undefined;
  const laid: number[] = [];
  /** Plain track this line laid itself, which it may still re-shape. */
  const mine = (at: number) => {
    const tile = board.tiles[at];
    return !!tile && plain(tile) && !held(tile) && !byHand.has(at) && (laid.includes(at) || carried?.was.get(at)?.tile === null);
  };

  // The sides of each square that the path leaves or enters by, in the order the finger made them.
  const links = new Map<number, Dir[]>();
  const link = (a: number, b: number) => {
    const d = dirs.find((side) => neighbour(board, a, side) === b);
    if (!d) return;
    const list = links.get(a) ?? [];
    if (!list.includes(d)) list.push(d);
    links.set(a, list);
  };
  for (let i = 1; i < squares.length; i++) {
    const a = squares[i - 1], b = squares[i];
    if (!onTable(board, a) || !onTable(board, b)) continue;
    link(a, b);
    link(b, a);
  }
  /** True when the square on side `d` has, or will be given, an end that faces back. */
  const faces = (at: number, d: Dir) => {
    const next = neighbour(board, at, d)!;
    const there = board.tiles[next];
    if (!there || mine(next)) return (links.get(next) ?? []).slice(0, 2).includes(back(d));
    return edges(there).includes(back(d)) || loose(board, next);
  };

  const done = change(table, 'line', carried, () => {
    for (const at of squares) {
      if (!onTable(board, at)) continue;
      const here = board.tiles[at];
      if (here && !mine(at)) continue;
      const want = (links.get(at) ?? []).filter((d) => faces(at, d)).slice(0, 2);
      if (!here || !want.every((d) => edges(here).includes(d))) {
        if (!here) laid.push(at);
        board.tiles[at] = along(board, at, want);
      }
      // Alone on its path (a single square, or a jump): it is laid as a press lays it.
      if (!want.length) settle(board, at);
      // A loose piece lying on the path turns to meet the line, and so on along it.
      for (const d of want) {
        const next = neighbour(board, at, d)!;
        if (joined(board, at, d) || mine(next) || !loose(board, next)) continue;
        const other = board.tiles[next]!;
        other.rot = fit(board, next, other.kind, other.rot, back(d));
        if (joined(board, at, d)) settle(board, next);
      }
    }
  });
  return { ...done, laid };
}

/**
 * A finger that slides from corner to corner enters a square that shares no side with the one it
 * left, and two such pieces cannot join. This gives the path with the square at the corner put in
 * between: the one that carries on the way the finger was going, or the one beside it in its row
 * when there is no way yet. It reads only the path, so a longer path keeps the corners it had.
 * The screen chooses whether to use it before layPath; layPath itself lays only the squares it is given.
 */
export function withCorners(board: Board, squares: readonly number[]): number[] {
  const out: number[] = [];
  const col = (at: number) => at % board.cols;
  const line = (at: number) => Math.floor(at / board.cols);
  for (const at of squares) {
    const last = out.at(-1);
    if (last !== undefined && onTable(board, last) && onTable(board, at) && Math.abs(col(last) - col(at)) === 1 && Math.abs(line(last) - line(at)) === 1) {
      const before = out.at(-2);
      const goingUpOrDown = before !== undefined && onTable(board, before) && col(before) === col(last) && Math.abs(line(before) - line(last)) === 1;
      out.push(goingUpOrDown ? line(at) * board.cols + col(last) : line(last) * board.cols + col(at));
    }
    out.push(at);
  }
  return out;
}

/**
 * The same slide with the Rubber in her hand: each piece on the path is lifted, and its mark with
 * it. The square under a moving engine is passed over. One Undo step; pass the step of the last
 * call (or of the landing press) as `into` while the finger is still down.
 */
export function rubPath(table: FreeTable, squares: readonly number[], into?: UndoStep, engine?: Engine): Rubbed {
  const { board, byHand } = table;
  const carried = into && table.steps.includes(into) ? into : undefined;
  const lifted: number[] = [];
  const done = change(table, 'rub', carried, () => {
    for (const at of squares) {
      if (!onTable(board, at)) continue;
      const here = board.tiles[at];
      if (!here || held(here) || (engine?.moving && engine.at === at)) continue;
      board.tiles[at] = null;
      byHand.delete(at);
      lifted.push(at);
    }
  });
  return { ...done, lifted };
}

// GO, when nothing can run ---------------------------------------------------------

/**
 * When no track on the table is two squares long (no two pieces join) and there are two or more
 * pieces, the loose pieces click together: in reading order each turns to meet a neighbour, as the
 * fit turns it, and a loose neighbour turns to meet it in turn. A piece is turned, never swapped,
 * and a piece she turned by hand is not changed. This is what makes a table of unjoined pieces
 * from an older build run. Returns the squares it turned; none when it did nothing.
 *
 * It is the game's doing, not hers, so it is not a step of Undo's list.
 */
export function clickTogether(table: FreeTable): number[] {
  const { board } = table;
  const any = board.tiles.some((tile, at) => !!tile && edges(tile).some((d) => joined(board, at, d)));
  if (any || board.tiles.filter(Boolean).length < 2) return [];
  const before = board.tiles.map((t) => t && { ...t });
  board.tiles.forEach((tile, at) => {
    if (!tile || !loose(board, at)) return;
    tile.rot = fit(board, at, tile.kind, tile.rot);
    settle(board, at);
  });
  const turned: number[] = [];
  board.tiles.forEach((tile, at) => {
    if (!same(before[at], tile)) turned.push(at);
  });
  return turned;
}
