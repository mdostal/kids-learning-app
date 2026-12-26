/**
 * The train table's rules for free play, with no screen (train table redo, story tt-03; design
 * discussion 3.2, 3.3 and the rulings of section 11): what a press does by what is in her hand and
 * what is on the square, laying and rubbing along a finger's path, the Turn and Rubber tools, the
 * marks of a hand turn, Undo's list, and the click-together that GO uses when nothing can run.
 *
 * These stand beside today's rules in train.ts, which today's screen still uses and which are not
 * changed. A press acts when the finger lands; nothing here waits or counts time. Nothing here is
 * saved but the pieces, in today's form.
 *
 * Words used below. A real join: two ends that meet as the pieces lie. A loose piece: track that
 * joins nothing; it may be turned to meet a newcomer. An end: plain track with exactly one real
 * join, not turned by hand; it may bend (take another plain shape that keeps its join) to meet a
 * newcomer. A piece with two joins, a special piece that joins something and a piece she turned
 * by hand are never changed by the game.
 *
 * For the screen (story tt-05):
 * - A finger lands: call press(), and keep the step it returns for that finger.
 * - The finger enters another square: `path = walkable(board, [square], path)`, then
 *   `layPath(table, path, step, engine)` with Track in hand (rubPath with the Rubber), and keep the
 *   step it returns. Give the whole path so far each time: only the new squares are done, so it is
 *   cheap (a path of 40 squares takes well under a millisecond).
 * - The finger lifts: endPath() with the whole path (endRub with the Rubber), then drop the path
 *   and the step. A finished line or rub is never drawn or rubbed into again.
 * - After Undo or New table while a finger is down, start that finger's path afresh at the square
 *   it is on, with no step. A path given again without its step is laid again from its first square.
 * - After a press that answers `did: 'go'`, that finger draws nothing: it pressed the engine.
 * - While the train moves, pass the ride's square as `engine` on every call, undo() too.
 * - Draw only from `changes`: every square that changed, its piece before and after, and how.
 *   Squares in `skipped` wobble.
 * - clickTogether() answers `clicked` (draw its changes), `runs` (a train can run: go), and
 *   `too-few` or `none-meet` (GO shakes its head).
 * - A drawn line lays track on the standing engine's square if that square is empty. That is fine.
 *
 * The square under a moving engine. Given `engine`, press, layPath, endPath, rubPath, endRub and
 * undo never lay on it, lift, turn, bend or replace its piece. One change is allowed there: a
 * press may flip a switch under the engine, and Undo may take that flip back, because a flip
 * changes no rail the engine is on (the ride's canChange() says the same, and a test holds the
 * two together). Two calls take no engine and may change that square: sweep (New table ends the
 * ride; ending it is the screen's job) and clickTogether (GO calls it only when no train can run).
 */
import { dirs, edges, emptyTable, isTrack, joined, loose, neighbour, pieces, ways, type Board, type Dir, type Kind, type Piece, type SavedPiece, type Tile } from './train';

/** The rack's special pieces. Plain track (a straight or a curve) is the one Track item. */
export const specials = ['switch', 'bridge', 'tunnel', 'chime', 'cottage'] as const;
export type Special = (typeof specials)[number];
/** What can be in her hand: Track, a special piece, or one of the two tools. */
export const hands = ['track', ...specials, 'turn', 'rubber'] as const;
export type Hand = (typeof hands)[number];

/** A piece's own answer to a press: a switch flips, a chime rings, a cottage's door opens and shuts, the rest wobble. */
export type Answer = 'flip' | 'ring' | 'door' | 'wobble';

/** What one step of Undo's list was. A `click` is GO's click-together. */
export type StepKind = 'press' | 'line' | 'rub' | 'turn' | 'flip' | 'sweep' | 'click';
/** How many steps Undo keeps. */
export const UNDO_STEPS = 20;

/** One thing Undo can take back: each square it changed, as that square was before. */
export interface UndoStep {
  kind: StepKind;
  was: Map<number, { tile: Tile | null; byHand: boolean }>;
  /**
   * The rules' own notes on a drawn line, from the landing press on: the path laid so far; the
   * line's last piece while it may still follow the finger (`tip`, never the landing piece) and
   * the side of it the finger came in by (`came`); and `done` once the finger has lifted.
   */
  line?: { path: number[]; tip?: number; came?: Dir; done?: boolean };
  /** The rules' own notes on a rubbed line, from the landing lift on: `done` once the finger has lifted. */
  rub?: { done?: boolean };
}

/** Her railway for one visit. Only the pieces are saved (tablePieces); the marks and the list are not. */
export interface FreeTable {
  /** The table. Its `byHand` is the set below. */
  board: Board;
  /** Squares whose piece she turned with the Turn tool. The game leaves those as she set them. */
  byHand: Set<number>;
  /** Undo's list, newest last. */
  steps: UndoStep[];
}

/** Where the engine is. A standing engine's square is a button; the square under a moving one is never changed. */
export interface Engine {
  at: number;
  moving: boolean;
}

/**
 * How one square changed:
 * - `laid`: a piece on an empty square.
 * - `lifted`: the piece is gone.
 * - `turned`: the same piece another way round.
 * - `bent`: plain track that changed between a straight and a curve.
 * - `flipped`: a switch set the other way.
 * - `replaced`: another kind of piece in its place.
 */
export type How = 'laid' | 'lifted' | 'turned' | 'bent' | 'flipped' | 'replaced';

/** One square that changed: what lay there before and after (copies, safe to keep), and how. */
export interface Change {
  at: number;
  before: Tile | null;
  after: Tile | null;
  how: How;
}

/** What a change to the table did: every square that changed, in reading order, and its Undo step. */
export interface Changed {
  changes: Change[];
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
  /** The squares that got new track in this call, in the order the finger reached them. */
  laid: number[];
  /** True from endPath when it closed a line's step. False from layPath, and from endPath when there was no line to close. */
  ended: boolean;
}

export interface Rubbed extends Changed {
  /** The squares a piece was lifted from, in the order the finger reached them. */
  lifted: number[];
  /** Squares whose piece stayed: under the moving engine (it wobbles), or a lesson's piece. */
  skipped: { at: number; why: 'engine' | 'held' }[];
  /** True from endRub when it closed a rubbed line's step. False from rubPath, and from endRub when there was none to close. */
  ended: boolean;
}

/** What Undo did. `refused`: the step would have changed the square under the moving engine, so nothing changed and the step is still on the list (Undo wobbles). */
export interface Undone {
  kind: StepKind;
  changes: Change[];
  refused: boolean;
}

export interface Clicked extends Changed {
  /** The squares whose piece was turned or bent. */
  turned: number[];
  /**
   * - `clicked`: pieces turned to meet.
   * - `runs`: nothing to do, a track is already two squares long.
   * - `too-few`: fewer than two pieces on the table.
   * - `none-meet`: two or more pieces, but none beside another it can meet.
   */
  why: 'clicked' | 'runs' | 'too-few' | 'none-meet';
}

/** What the rules read on every call. `stuck` is the square under a moving engine, or -1. */
interface Rules {
  board: Board;
  byHand: Set<number>;
  stuck: number;
}

const back = (d: Dir): Dir => dirs[(dirs.indexOf(d) + 2) % 4];
const plain = (tile: Tile) => tile.kind === 'straight' || tile.kind === 'curve';
/** A lesson's piece, or a lesson's stop: never hers to change. */
const held = (tile: Tile) => !!tile.fixed || !(pieces as readonly Kind[]).includes(tile.kind);
const same = (a: Tile | null, b: Tile | null) => (a && b ? a.kind === b.kind && a.rot === b.rot && a.to === b.to : a === b);
const onTable = (board: Board, at: number) => Number.isInteger(at) && at >= 0 && at < board.tiles.length;
const rulesOf = (table: FreeTable, engine?: Engine): Rules => ({ board: table.board, byHand: table.byHand, stuck: engine?.moving ? engine.at : -1 });
/** The side of square `from` that square `to` lies on, when they share a side. */
const sideOf = (board: Board, from: number, to: number) => dirs.find((d) => neighbour(board, from, d) === to);
/**
 * A loose piece of hers: track that joins nothing, was not turned by her hand and is no part of a
 * lesson. Today's loose() takes a lesson's stop that has lost its `fixed` mark for hers; here a
 * stop is never hers, marked or not, so the two rules below (what may turn, what may be lifted)
 * always agree.
 */
const free = (board: Board, at: number) => loose(board, at) && !held(board.tiles[at]!);
/** The sides on which the piece meets another piece's end. */
const joins = (board: Board, at: number) => edges(board.tiles[at]!).filter((d) => joined(board, at, d));

/** The plain piece with ends on sides `a` and `b`. */
function plainWith(a: Dir, b: Dir): Tile {
  if (a === back(b)) return { kind: 'straight', rot: a === 'e' || a === 'w' ? 0 : 1 };
  for (let rot = 0; rot < 4; rot++) {
    const ends = edges({ kind: 'curve', rot });
    if (ends.includes(a) && ends.includes(b)) return { kind: 'curve', rot };
  }
  return { kind: 'straight', rot: 0 };
}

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

function howOf(before: Tile | null, after: Tile | null): How {
  if (!before) return 'laid';
  if (!after) return 'lifted';
  if (before.kind !== after.kind) return plain(before) && plain(after) ? 'bent' : 'replaced';
  return before.rot !== after.rot ? 'turned' : 'flipped';
}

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
 * makes no step. With `into` (a step on the list that the caller has checked) the change joins
 * that step, so a finger's landing and its whole slide are one step.
 */
function change(table: FreeTable, kind: StepKind, into: UndoStep | undefined, work: () => void): Changed {
  const { board, byHand } = table;
  const tiles = board.tiles.map((t) => t && { ...t });
  const marks = new Set(byHand);
  work();
  const changes: Change[] = [];
  const touched: number[] = [];
  board.tiles.forEach((tile, at) => {
    const differs = !same(tiles[at], tile);
    if (differs) changes.push({ at, before: tiles[at], after: tile && { ...tile }, how: howOf(tiles[at], tile) });
    if (differs || marks.has(at) !== byHand.has(at)) touched.push(at);
  });
  if (!touched.length) return { changes };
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
  for (const at of touched) {
    if (step.was.has(at) || newer.some((s) => s.was.has(at))) continue;
    step.was.set(at, { tile: tiles[at], byHand: marks.has(at) });
  }
  return { changes, step };
}

/**
 * Take back the last thing done. Each square the step changed goes back to what it was, with its
 * hand-turn mark. For a sweep that is every square the old table had a piece on, so a piece laid
 * since the sweep stays only where the old table had an empty square (first aid's rule).
 * Undefined when there is nothing to take back.
 *
 * While the train moves, give `engine` (ruling R21). A step that would change the square under
 * the moving engine is refused whole: nothing changes, the step stays on the list and the answer
 * says `refused`, so the screen can wobble Undo. Taking back a flip there is not refused.
 */
export function undo(table: FreeTable, engine?: Engine): Undone | undefined {
  const step = table.steps.at(-1);
  if (!step) return undefined;
  if (engine?.moving) {
    const was = step.was.get(engine.at);
    const now = table.board.tiles[engine.at] ?? null;
    if (was && !same(now, was.tile) && howOf(now, was.tile) !== 'flipped') return { kind: step.kind, changes: [], refused: true };
  }
  table.steps.pop();
  const changes: Change[] = [];
  for (const at of [...step.was.keys()].sort((a, b) => a - b)) {
    const was = step.was.get(at)!;
    const now = table.board.tiles[at];
    if (!same(now, was.tile)) changes.push({ at, before: now && { ...now }, after: was.tile && { ...was.tile }, how: howOf(now, was.tile) });
    table.board.tiles[at] = was.tile && { ...was.tile };
    if (was.byHand) table.byHand.add(at);
    else table.byHand.delete(at);
  }
  return { kind: step.kind, changes, refused: false };
}

/**
 * New table: every piece off, and the marks with them. One step, and the one step Undo never lets
 * go of. It takes no engine and is never refused: New table ends the ride and sends the engine
 * home, and that is the screen's to do.
 */
export function sweep(table: FreeTable): Changed {
  return change(table, 'sweep', undefined, () => {
    table.board.tiles.forEach((tile, at) => {
      if (!tile || held(tile)) return;
      table.board.tiles[at] = null;
      table.byHand.delete(at);
    });
  });
}

// How a piece meets its neighbours ------------------------------------------------

/** True when the piece on `at` is an end that may bend to put an end on `side`. `board` may be a trial copy of the table. */
function canBend(r: Rules, board: Board, at: number, side: Dir): boolean {
  const tile = board.tiles[at];
  if (!tile || !plain(tile) || held(tile) || r.byHand.has(at) || at === r.stuck) return false;
  return !edges(tile).includes(side) && joins(board, at).length === 1;
}

/**
 * What a piece laid on `at` would meet, end by end: an end that already faces the square (`real`),
 * an end that could bend to face it (`bend`), a loose piece that could turn to face it (`meets`),
 * or the table's edge or a piece that cannot answer (`dead`). The square is counted as empty.
 */
function measure(r: Rules, at: number, tile: Tile) {
  const base = { ...r.board, tiles: r.board.tiles.slice() };
  base.tiles[at] = null;
  const trial = { ...base, tiles: base.tiles.slice() };
  trial.tiles[at] = tile;
  let real = 0, bend = 0, meets = 0, dead = 0;
  for (const d of edges(tile)) {
    const next = neighbour(base, at, d);
    if (joined(trial, at, d)) real++;
    else if (next !== undefined && canBend(r, base, next, back(d))) bend++;
    else if (next !== undefined && next !== r.stuck && free(base, next)) meets++;
    else if (next === undefined || base.tiles[next]) dead++;
  }
  return { real, bend, meets, dead };
}

/**
 * The turn of a piece that joins the most, ranked as first aid's fit ranks it with one rank added
 * (ruling R2): real joins first, then ends that can bend, then loose neighbours, then the fewest
 * dead ends. A piece that would join nothing keeps the turn it has (`prefer`). With `must`, only
 * turns that have an end on that side are looked at, and the best of them is taken.
 */
function turnFor(r: Rules, at: number, kind: Kind, prefer = 0, must?: Dir): number {
  let best = prefer, top = -Infinity;
  const n = ways(kind);
  for (let k = 0; k < n; k++) {
    const rot = (prefer + k) % n;
    const tile: Tile = { kind, rot };
    if (must && !edges(tile).includes(must)) continue;
    const m = measure(r, at, tile);
    const score = m.real * 1000 + m.bend * 100 + m.meets * 10 - m.dead;
    if ((must || m.real + m.bend + m.meets) && score > top) {
      top = score;
      best = rot;
    }
  }
  return best;
}

/**
 * The game gives track its shape: a straight or a curve, each turned by the ranking above. The
 * curve is taken only when it joins more than the straight does. So a tapped row is a line, and
 * track laid in a corner between two pieces is a curve.
 */
function trackFor(r: Rules, at: number): Tile {
  const straight: Tile = { kind: 'straight', rot: turnFor(r, at, 'straight') };
  const curve: Tile = { kind: 'curve', rot: turnFor(r, at, 'curve') };
  const worth = (tile: Tile) => {
    const m = measure(r, at, tile);
    return m.real * 100 + m.bend * 10 + m.meets;
  };
  return worth(curve) > worth(straight) ? curve : straight;
}

/**
 * After a piece is laid or turned: each of its open ends that points at an end bends that end to
 * join it, and each that points at a loose piece turns that piece to join it, and so on along the
 * line. A piece with two joins, a special piece that joins something and a hand-turned piece stay.
 */
function meet(r: Rules, at: number): void {
  const { board } = r;
  const tile = board.tiles[at];
  if (!tile) return;
  for (const d of edges(tile)) {
    if (joined(board, at, d)) continue;
    const next = neighbour(board, at, d);
    if (next === undefined || next === r.stuck) continue;
    if (canBend(r, board, next, back(d))) {
      board.tiles[next] = plainWith(joins(board, next)[0], back(d));
      continue;
    }
    if (!free(board, next)) continue;
    const other = board.tiles[next]!;
    other.rot = turnFor(r, next, other.kind, other.rot, back(d));
    // Each turn joins one more loose piece, so this ends.
    if (joined(board, at, d)) meet(r, next);
  }
}

/** Lay a piece on a square as a press does: fitted to its neighbours, which bend or turn to meet it. */
function put(table: FreeTable, r: Rules, at: number, kind: Special | undefined): void {
  const { board } = r;
  const old = board.tiles[at];
  let tile: Tile;
  if (!kind) tile = trackFor(r, at);
  else {
    // A piece that would join nothing lies the way the track it replaces lay.
    const prefer = old && isTrack(old.kind) ? old.rot % ways(kind) : 0;
    tile = { kind, rot: isTrack(kind) ? turnFor(r, at, kind, prefer) : 0 };
    if (kind === 'switch') tile.to = 0;
  }
  // A new piece on the square: the turn she gave the old one goes with it.
  table.byHand.delete(at);
  board.tiles[at] = tile;
  meet(r, at);
}

// A press ------------------------------------------------------------------------

function ownAnswer(kind: Kind): Answer {
  return kind === 'switch' ? 'flip' : kind === 'chime' ? 'ring' : kind === 'cottage' ? 'door' : 'wobble';
}

/**
 * What a press on a square does (design 3.2, with rulings R3 and R11). It depends on what is in
 * her hand and what is on the square, and on nothing else:
 *
 * | On the square   | Track          | A special piece                                      | Turn           | Rubber   |
 * | nothing         | lays track     | lays the piece                                       | no-piece       | no-piece |
 * | plain track     | wobble         | takes its place (a cottage: wobble)                  | a quarter turn | lifts it |
 * | a special piece | its own answer | same kind: its own answer; another: takes its place  | a quarter turn | lifts it |
 * | engine standing | go             | go                                                   | go             | go       |
 *
 * A cottage is laid only on an empty square: on any piece with track on it the piece wobbles and
 * nothing changes, and on a cottage the door answers. The Turn tool on a cottage is the door too.
 *
 * `engine` says where the engine is. A standing engine's square is the engine. A moving engine is
 * not a button: the press acts on the square, but nothing lays on, lifts, turns or replaces the
 * piece under it; whatever would have gives a wobble. A switch under it may still be flipped
 * (ruling R22): a flip changes no rail the engine is on, and the ride's canChange() allows it.
 */
export function press(table: FreeTable, hand: Hand, at: number, engine?: Engine): Pressed {
  const { board, byHand } = table;
  if (!onTable(board, at)) return { did: 'off', at, changes: [] };
  if (engine && !engine.moving && engine.at === at) return { did: 'go', at, changes: [] };
  const r = rulesOf(table, engine);
  const stuck = at === r.stuck;
  const here = board.tiles[at];
  const wobble = (): Pressed => ({ did: 'answer', answer: 'wobble', at, changes: [] });

  if (!here) {
    if (hand === 'turn' || hand === 'rubber') return { did: 'no-piece', at, tool: hand, changes: [] };
    if (stuck) return wobble();
    const kind = hand === 'track' ? undefined : hand;
    const done = change(table, 'press', undefined, () => put(table, r, at, kind));
    // Track laid by a landing finger is the first piece of the line that finger may go on to draw.
    if (!kind && done.step) done.step.line = { path: [at] };
    return { did: 'laid', at, kind: board.tiles[at]!.kind, ...done };
  }
  if (held(here)) return wobble();

  if (hand === 'rubber') {
    if (stuck) return wobble();
    const done = change(table, 'press', undefined, () => {
      board.tiles[at] = null;
      byHand.delete(at);
    });
    // A lift by a landing finger is the first of the line that finger may go on to rub.
    if (done.step) done.step.rub = {};
    return { did: 'lifted', at, kind: here.kind, ...done };
  }

  const answer = (): Pressed => {
    const own = ownAnswer(here.kind);
    if (own !== 'flip') return { did: 'answer', answer: own, at, changes: [] };
    // Under a moving engine too: a flip changes no rail the engine is on.
    const done = change(table, 'flip', undefined, () => {
      here.to = here.to ? 0 : 1;
    });
    return { did: 'answer', answer: own, at, ...done };
  };

  if (hand === 'turn') {
    if (!isTrack(here.kind)) return answer();
    if (stuck) return wobble();
    // Her own turn: the neighbours stay, and the game leaves this piece as she set it.
    const done = change(table, 'turn', undefined, () => {
      here.rot = (here.rot + 1) % ways(here.kind);
      byHand.add(at);
    });
    return { did: 'turned', at, ...done };
  }

  // A cottage would cut her line, and a bridge is part of her line too.
  if (hand === 'cottage') return here.kind === 'cottage' ? answer() : wobble();
  // Track never takes a piece's place, and neither does the piece that already lies there.
  if (hand === 'track' || hand === here.kind) return answer();
  if (stuck) return wobble();
  const done = change(table, 'press', undefined, () => put(table, r, at, hand));
  return { did: 'laid', at, kind: hand, over: here.kind, ...done };
}

// A finger's path ----------------------------------------------------------------

/**
 * Make a list of squares from a finger into a path that can be walked: each square shares a side
 * with the one before. A slide from corner to corner gets the corner square between. Of the two
 * corners it takes the one whose track already runs that way, else the empty one, else the one
 * that carries on the way the finger was going (along the row when there is no way yet). A jump
 * of two or more squares is filled with a plain stepped line. Squares off the table and a square
 * given twice running are dropped.
 *
 * `path` is the walkable path so far. While a finger is down, keep the result and pass it back
 * with each new square (`path = walkable(board, [square], path)`), so the corners already chosen
 * stay as they were chosen whatever is laid since. That is the way to use it. Given the finger's
 * whole list again after each square, a plain slant keeps its corners (the line laid there is
 * track that already runs that way), but a scribble that crosses itself may not, and then the
 * line gets a stray piece at the corner that changed.
 * layPath lays only the squares it is given; it does not call this.
 */
export function walkable(board: Board, squares: readonly number[], path: readonly number[] = []): number[] {
  const out = path.slice();
  const col = (at: number) => at % board.cols;
  const line = (at: number) => Math.floor(at / board.cols);
  for (const to of squares) {
    if (!onTable(board, to)) continue;
    const from = out.at(-1);
    if (from === undefined || !onTable(board, from)) {
      out.push(to);
      continue;
    }
    const across = Math.abs(col(to) - col(from)), down = Math.abs(line(to) - line(from));
    const stepX = Math.sign(col(to) - col(from)), stepY = Math.sign(line(to) - line(from)) * board.cols;
    for (let xs = 0, ys = 0; xs < across || ys < down; ) {
      const at = out.at(-1)!;
      // The side that is further behind goes next, so the steps are spread evenly.
      const lag = xs === across ? 1 : ys === down ? -1 : (2 * xs + 1) * down - (2 * ys + 1) * across;
      let sideways = lag < 0;
      if (lag === 0) {
        // A corner: sideways then up or down, or the other way about.
        const alongX: Dir = stepX > 0 ? 'e' : 'w', alongY: Dir = stepY > 0 ? 's' : 'n';
        const rank = (corner: number, from: Dir, to: Dir) => {
          const tile = board.tiles[corner];
          if (!tile) return 1;
          return edges(tile).includes(from) && edges(tile).includes(to) ? 2 : 0;
        };
        const rankX = rank(at + stepX, back(alongX), alongY), rankY = rank(at + stepY, back(alongY), alongX);
        const before = out.at(-2);
        const goingUpOrDown = before !== undefined && Math.abs(before - at) === board.cols;
        sideways = rankX !== rankY ? rankX > rankY : !goingUpOrDown;
      }
      if (sideways) xs++;
      else ys++;
      out.push(at + (sideways ? stepX : stepY));
    }
  }
  return out;
}

/**
 * What a drawn line may do to a piece that already lies on its path, to give it an end on `side`
 * (ruling R15): loose plain track is re-shaped to carry the line (it is still her piece); an end
 * bends, keeping its join; a loose special piece is turned. A piece with two joins, a hand-turned
 * piece and a cottage stay, and the line breaks there. (The caller keeps the square under a
 * moving engine out of this.)
 */
function carry(r: Rules, at: number, side: Dir): 'reshaped' | 'bent' | 'turned' | undefined {
  const { board } = r;
  const tile = board.tiles[at]!;
  const how = canCarry(r, at);
  if (how === 'reshaped') board.tiles[at] = plainWith(side, back(side));
  if (how === 'bent') board.tiles[at] = plainWith(joins(board, at)[0], side);
  if (how === 'turned') tile.rot = turnFor(r, at, tile.kind, tile.rot, side);
  return how;
}

/** Which of the three a line may do to the piece on `at`, if any. */
function canCarry(r: Rules, at: number): 'reshaped' | 'bent' | 'turned' | undefined {
  const tile = r.board.tiles[at];
  if (!tile || held(tile) || !isTrack(tile.kind) || r.byHand.has(at)) return undefined;
  const count = joins(r.board, at).length;
  if (plain(tile)) return count === 0 ? 'reshaped' : count === 1 ? 'bent' : undefined;
  return count === 0 ? 'turned' : undefined;
}

/** The finger reaches square `i` of the path. Only pieces on the path change. */
function arrive(table: FreeTable, r: Rules, line: NonNullable<UndoStep['line']>, squares: readonly number[], i: number, laid: number[]): void {
  const { board } = r;
  const at = squares[i];
  if (!onTable(board, at)) return;
  const prev = i > 0 ? squares[i - 1] : undefined;
  if (prev === at) return;
  const d = prev !== undefined && onTable(board, prev) ? sideOf(board, prev, at) : undefined;
  const { tip, came } = line;
  line.tip = line.came = undefined;

  if (!d) {
    // The first square, or the square after a jump: a landing piece, laid as a press lays it.
    if (board.tiles[at] || at === r.stuck) return;
    put(table, r, at, undefined);
    laid.push(at);
    return;
  }

  // The square the finger leaves gets an end toward the square it enters, if it may have one.
  const left = board.tiles[prev!];
  if (left && !edges(left).includes(d) && prev !== r.stuck) {
    if (tip === prev && came && plain(left) && !held(left) && !r.byHand.has(prev!)) {
      // A piece in the middle of the line follows the finger: in by the side it came, out by the side it goes.
      board.tiles[prev!] = plainWith(came, d);
    } else {
      // A piece that lay there before, and the line's landing piece (ruling R19), are changed only as
      // any piece on the path may be: with fewer than two joins, by a shape that keeps the join it
      // has, and only when the square ahead can take the line. With two joins it stays.
      const ahead = board.tiles[at];
      if (at !== r.stuck && (!ahead || edges(ahead).includes(back(d)) || canCarry(r, at))) carry(r, prev!, d);
    }
  }
  const linked = !!board.tiles[prev!] && edges(board.tiles[prev!]!).includes(d);

  if (at === r.stuck) return;
  const here = board.tiles[at];
  if (!here) {
    // New track lies along the finger's way, whether or not the square behind could join it.
    board.tiles[at] = plainWith(back(d), d);
    laid.push(at);
    line.tip = at;
    line.came = back(d);
    return;
  }
  if (!linked || edges(here).includes(back(d))) return;
  if (carry(r, at, back(d)) === 'reshaped') {
    line.tip = at;
    line.came = back(d);
  }
}

/**
 * The finger lifts (ruling R20). The line's last piece may only take a shape that keeps its end
 * toward the square the finger came from. Its other end goes to a real join, an end that bends or
 * a loose piece that turns, in that order; if no such shape meets more than the piece does as it
 * lies, it is unchanged. A landing piece is not settled: it was laid as a press lays it.
 */
function settleTip(r: Rules, line: NonNullable<UndoStep['line']>): void {
  const { board } = r;
  const { tip: at, came } = line;
  line.tip = line.came = undefined;
  if (at === undefined || came === undefined || at === r.stuck) return;
  const tile = board.tiles[at];
  if (!tile || !plain(tile) || held(tile) || r.byHand.has(at) || !edges(tile).includes(came)) return;
  const worth = (shape: Tile) => {
    const m = measure(r, at, shape);
    return m.real * 100 + m.bend * 10 + m.meets;
  };
  let best = tile, top = worth(tile);
  for (const other of dirs) {
    if (other === came) continue;
    const shape = plainWith(came, other);
    const score = worth(shape);
    if (score > top) {
      top = score;
      best = shape;
    }
  }
  board.tiles[at] = best;
  meet(r, at);
}

/**
 * The step a line may be drawn into: the step of a line still being drawn, which the landing press
 * began. It must be on Undo's list, and the finger must not have lifted.
 */
function lineStep(table: FreeTable, into: UndoStep | undefined): UndoStep | undefined {
  return into && table.steps.includes(into) && into.line && !into.line.done ? into : undefined;
}

function stroke(table: FreeTable, squares: readonly number[], into: UndoStep | undefined, engine: Engine | undefined, lift: boolean): Drawn {
  const { board } = table;
  const r = rulesOf(table, engine);
  const carried = lineStep(table, into);
  let line: NonNullable<UndoStep['line']> = carried?.line ?? { path: [] };
  // A path that parts from the one laid so far is laid from where they part; what is laid stays.
  let from = 0;
  while (from < line.path.length && from < squares.length && squares[from] === line.path[from]) from++;
  if (from < line.path.length) {
    line = { path: line.path.slice(0, from) };
    // The finger lifts on a square it had passed: if this line laid or changed the piece there, that is its last piece now.
    const walked = squares.filter((at, i) => onTable(board, at) && at !== squares[i - 1]);
    const end = walked.at(-1), before = walked.at(-2);
    const came = end === undefined || before === undefined ? undefined : sideOf(board, end, before);
    if (lift && carried && came && carried.was.has(end!)) {
      line.tip = end;
      line.came = came;
    }
  }
  const laid: number[] = [];
  const done = change(table, 'line', carried, () => {
    for (let i = from; i < squares.length; i++) arrive(table, r, line, squares, i, laid);
    if (lift) settleTip(r, line);
  });
  line.path = squares.slice();
  const step = done.step ?? carried;
  if (lift) line.done = true;
  if (step) step.line = line;
  return { changes: done.changes, step, laid, ended: lift && !!step };
}

/**
 * Finger-drawing with Track in her hand (design 3.2, ruling R15). `squares` is every square the
 * finger has been in, in order, the landing square first; each should share a side with the one
 * before (see walkable). While the finger moves, only pieces on the path change:
 *
 * - The first square, if empty, is laid as a press lays it. That landing piece then follows the
 *   finger only as a piece that lay there before would (ruling R19): with fewer than two joins,
 *   keeping the join it has, toward a square that can take the line. With two joins it stays, and
 *   the line starts from it or breaks there, so a tap that slips a square cuts nothing.
 * - An empty square gets track along the finger's way, even where it cannot join.
 * - A loose plain piece is re-shaped to carry the line. A loose special piece is turned to meet it.
 *   An end bends to meet it.
 * - A piece with two joins, a piece she turned by hand and a cottage are not changed. The line
 *   joins such a piece only where it already has an end facing; else the line breaks there.
 * - A piece in the middle of the line follows the finger round a corner.
 *
 * Call again with the longer path and the step this returned (or the step of the landing press)
 * as `into`: only the new squares are done, and the landing and the whole slide are one Undo step.
 * The same path gives the same table in one call or square by square. The step returned is the
 * line's step even when this call changed nothing. A path that parts from the one laid so far is
 * laid from where they part.
 *
 * `into` is checked. Only the step of a line still being drawn is drawn into, from the press that
 * laid its first piece on: a step that is not a line's (a sweep, a turn, any other press), that is
 * no longer on the list, or whose finger has lifted (endPath) is left as it is, and the line
 * starts a step of its own. It need not be the newest step: two
 * fingers can each draw their own line, a square at a time, and each line stays one step.
 */
export function layPath(table: FreeTable, squares: readonly number[], into?: UndoStep, engine?: Engine): Drawn {
  return stroke(table, squares, into, engine, false);
}

/**
 * The finger lifts. Lays any squares of the path not laid yet, then lets the line's last piece
 * meet what is beside it (ruling R20): it keeps its end toward the square the finger came from,
 * and its other end goes to a real join, an end that bends or a loose piece that turns. So a line
 * drawn up to a lone piece joins it, a ring drawn to one square short of its start closes, and a
 * line drawn up into a gap in a row joins one half of the row without letting go of itself.
 * Part of the same Undo step, which it closes: `ended` says so.
 *
 * Given a path shorter than the one laid, it meets at the last square given, if this line laid or
 * changed the piece there. Given an empty path it changes nothing and closes the line.
 */
export function endPath(table: FreeTable, squares: readonly number[], into?: UndoStep, engine?: Engine): Drawn {
  return stroke(table, squares, into, engine, true);
}

function rub(table: FreeTable, squares: readonly number[], into: UndoStep | undefined, engine: Engine | undefined, lift: boolean): Rubbed {
  const { board, byHand } = table;
  const r = rulesOf(table, engine);
  // Only a rubbed line still being rubbed, which the landing lift began, is rubbed into.
  const carried = into && table.steps.includes(into) && into.rub && !into.rub.done ? into : undefined;
  const lifted: number[] = [];
  const skipped: Rubbed['skipped'] = [];
  const done = change(table, 'rub', carried, () => {
    for (const at of squares) {
      if (!onTable(board, at)) continue;
      const here = board.tiles[at];
      if (!here) continue;
      if (at === r.stuck || held(here)) {
        if (!skipped.some((s) => s.at === at)) skipped.push({ at, why: at === r.stuck ? 'engine' : 'held' });
        continue;
      }
      board.tiles[at] = null;
      byHand.delete(at);
      lifted.push(at);
    }
  });
  const step = done.step ?? carried;
  if (step) step.rub = lift ? { done: true } : {};
  return { changes: done.changes, step, lifted, skipped, ended: lift && !!step };
}

/**
 * The same slide with the Rubber in her hand: each piece on the path is lifted, and its mark with
 * it. The square under a moving engine is passed over and named in `skipped` (it wobbles). One
 * Undo step; pass the step this returned (or the step of the landing press that lifted the first
 * piece) as `into` while the finger is still down.
 *
 * `into` is checked as layPath checks it: only the step of a rubbed line still being rubbed is
 * rubbed into, from the press that lifted its first piece on. Any other step, one that is no
 * longer on the list, or one whose finger has lifted (endRub) is left as it is.
 */
export function rubPath(table: FreeTable, squares: readonly number[], into?: UndoStep, engine?: Engine): Rubbed {
  return rub(table, squares, into, engine, false);
}

/** The Rubber's finger lifts: rubs any squares of the path not rubbed yet and closes the step (`ended` says so). */
export function endRub(table: FreeTable, squares: readonly number[], into?: UndoStep, engine?: Engine): Rubbed {
  return rub(table, squares, into, engine, true);
}

// GO, when nothing can run ---------------------------------------------------------

/**
 * When no track on the table is two squares long (no two pieces join) and there are two or more
 * pieces, the loose pieces click together: in reading order each turns to meet a neighbour, by the
 * ranking a press uses, and what it points at turns or bends to meet it in turn. Special pieces
 * turn as plain track does. A piece she turned by hand is not changed. This is what makes a table
 * of unjoined pieces from an older build run.
 *
 * It is one Undo step of its own kind. `why` says what happened, so GO can shake its head for
 * `too-few` and `none-meet`.
 */
export function clickTogether(table: FreeTable): Clicked {
  const { board } = table;
  const r = rulesOf(table);
  if (board.tiles.some((tile, at) => !!tile && joins(board, at).length > 0)) return { turned: [], why: 'runs', changes: [] };
  if (board.tiles.filter(Boolean).length < 2) return { turned: [], why: 'too-few', changes: [] };
  const done = change(table, 'click', undefined, () => {
    board.tiles.forEach((_, at) => {
      const tile = board.tiles[at];
      if (!tile || !free(board, at)) return;
      tile.rot = turnFor(r, at, tile.kind, tile.rot);
      meet(r, at);
    });
  });
  const turned = done.changes.map((c) => c.at);
  return { turned, why: turned.length ? 'clicked' : 'none-meet', ...done };
}
