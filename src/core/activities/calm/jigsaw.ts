/**
 * CA-10 Jigsaw (story K16, plan 5.6): drag pieces onto a faint outline of
 * the picture; a piece snaps in when it is dropped close to its place.
 * Pictures are the jigsaw's own sticker scenes (jigsawPictures.ts) and the
 * child's My pictures.
 *
 * - L1: 4 pieces (2 x 2) with the faint picture.
 * - L2: 9 pieces (3 x 3) with the faint picture.
 * - L3: 16 pieces (4 x 4), no faint picture.
 *
 * The pieces are real jigsaw pieces (founder, 2026-12-26): every inside edge
 * has a round knob on one piece and the matching hollow on its neighbour, and
 * the picture's own border is flat, so a corner or an edge piece is seen at a
 * glance (JigsawCut). The board shows the same cut as faint lines.
 *
 * Dropped near its place: it snaps in (a point; the last piece is the star).
 * Dropped on the board in another piece's place: a gentle hint and it goes
 * back; from the third miss its place glows. Dropped off the board: it just
 * stays where it was put (nothing to judge), kept clear of the bar's buttons.
 * A picked piece goes in with a tap anywhere on its shape at its place.
 *
 * Plain TypeScript, no Phaser. Coordinates are game design pixels.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, randInt, shuffle, type Outcome, type Rng } from '../rules';

export interface JigsawLevel {
  grid: number;
  outline: boolean;
}

export const JIGSAW_LEVELS: readonly JigsawLevel[] = [
  { grid: 2, outline: true },
  { grid: 3, outline: true },
  { grid: 4, outline: false },
];

/** The picture's place on the left of the panel; loose pieces lie on the right. */
export const JIGSAW_BOARD = { x: 110, y: 260, size: 480 } as const;
/** The board's wooden frame, round the picture. */
export const JIGSAW_FRAME = 14;
/**
 * Where the loose pieces lie, knobs and all: right of the board, inside the panel's play area. The
 * pieces' cells reach its left and right edges (no knob points out sideways: `scatter`), and stay a
 * knob's depth inside its top and bottom.
 */
export const LOOSE_AREA = { left: 614, top: 236, right: 1120, bottom: 786 } as const;
/**
 * Where a loose piece may rest, its whole outline, knobs included: under the bar row (the bar's
 * buttons, the X and the picture button stay free and keep their taps) and inside the panel.
 */
export const JIGSAW_REST = { left: 60, top: LOOSE_AREA.top, right: LOOSE_AREA.right, bottom: LOOSE_AREA.bottom } as const;
/** Loose pieces' cells lie at least this far apart (and from the board), README: 24 px between targets. */
export const LOOSE_GAP = 24;
/** A loose piece's knob stays at least this far from the piece beside it. */
export const TAB_CLEAR = 16;

/** A piece snaps in within this share of a cell from its place. */
export const SNAP = 0.4;

/**
 * The button that shows the finished picture (a small framed picture in the bar row, under the
 * game's name plate). `ms`: how long the picture stays up when nobody taps. `graceMs`: for this
 * long after it opens a tap does not put it away, so a double tap on the button does not flash it.
 */
export const JIGSAW_PEEK = { x: 628, y: 178, size: 88, ms: 6000, graceMs: 600 } as const;

/**
 * Whether the finished picture goes away by itself: at the later of "`ms` since it opened" and
 * "the finger that opened it lifted". A keyboard or a switch has no finger: a plain `ms`.
 */
export function peekTimeUp(sinceOpenMs: number, openerDown: boolean): boolean {
  return sinceOpenMs >= JIGSAW_PEEK.ms && !openerDown;
}

/**
 * Whether a press puts the finished picture away. A press on a loose piece she can see beside the
 * picture always does (and picks the piece up); any other press does once the first moment is over.
 */
export function peekPressCloses(sinceOpenMs: number, onLoosePiece: boolean): boolean {
  return onLoosePiece || sinceOpenMs >= JIGSAW_PEEK.graceMs;
}

export interface Pt {
  x: number;
  y: number;
}

export type Side = 'n' | 'e' | 's' | 'w';
/** Clockwise from the top. */
export const SIDES: readonly Side[] = ['n', 'e', 's', 'w'];
/** A side of a piece: the picture's border, a knob, or the hollow a neighbour's knob fills. */
export type EdgeKind = 'flat' | 'tab' | 'blank';

/**
 * A knob, in shares of a cell: a round head of `radius` whose middle stands `lift` out from the
 * edge, joined to the edge by a neck with a small rounded corner (`fillet`) on each side. The neck
 * is where the head's circle pinches in, about two thirds of the head's width, so it reads as a knob and
 * not a bump. `shift` is how far a knob may sit off the middle of its edge, in `steps` each way: it is
 * for looks only (a few pixels), and never what tells two pieces apart (`JigsawCut.pattern`).
 */
export const KNOB = { radius: 0.095, lift: 0.125, fillet: 0.03, shift: 0.06, steps: 3 } as const;
/** How far a knob stands out from its piece's cell, as a share of the cell. */
export const TAB_DEPTH = KNOB.lift + KNOB.radius;
/** An arc is drawn as straight steps of at most this angle: under a quarter pixel off a true curve at any size the game shows. */
const ARC_STEP = Math.PI / 20;

/** One inside cut: which way its knob points (+1 right or down, -1 left or up) and where along the edge it sits. */
interface Cut {
  knob: 1 | -1;
  /** Steps off the middle, -KNOB.steps to KNOB.steps. */
  shift: number;
}

/** Points along an arc, both ends included. */
function arc(cx: number, cy: number, r: number, from: number, to: number): Pt[] {
  const n = Math.max(2, Math.ceil(Math.abs(to - from) / ARC_STEP));
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
}

/**
 * An edge with its knob, in shares of a cell: `x` runs along the edge from 0 to 1 and `y` is how
 * far out the knob side a point is. Straight to the neck, a small rounded corner, round the head,
 * the other corner, straight to the end.
 */
function knobLine(shift: number): Pt[] {
  const { radius: r, lift: h, fillet: f } = KNOB;
  const c = 0.5 + (shift / KNOB.steps) * KNOB.shift;
  // The corner circles touch the edge and the head: their middles are `d` either side of the knob's.
  const d = Math.sqrt((r + f) ** 2 - (h - f) ** 2);
  const lean = Math.atan2(h - f, d);
  return [
    { x: 0, y: 0 },
    ...arc(c - d, f, f, -Math.PI / 2, lean),
    // Round the head in two halves, so its tip is a point of the line and a piece's box is exact.
    ...arc(c, h, r, Math.PI + lean, Math.PI / 2).slice(1),
    ...arc(c, h, r, Math.PI / 2, -lean).slice(1),
    ...arc(c + d, f, f, Math.PI - lean, (3 * Math.PI) / 2).slice(1),
    { x: 1, y: 0 },
  ];
}

export interface PieceBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** A cut is dealt again, from the same seeded source, until no two pieces look alike; this many deals at most. */
const DEALS = 400;

/**
 * How a picture is cut into `grid` x `grid` pieces of `cell` px. Each inside edge is drawn once, so
 * the knob on one piece and the hollow on its neighbour are the very same points and placed pieces
 * meet with no gap. Which piece gets the knob, and where along the edge it sits, come from `rng`:
 * the same seed cuts the same puzzle.
 *
 * No coin flips (founder): no two pieces of a puzzle have the same flat, knob and hollow sides in
 * the same order (`pattern`), so a piece that looks as if it fits, fits. A 2 x 2 and a 3 x 3 are
 * so by their flat sides alone; a 4 x 4 has two pieces on each border and four inside, and about
 * four deals in ten come out with no two alike, so the cut is dealt again from the same source
 * until one does (the chance that `DEALS` deals all fail is nil; the last deal would be used).
 */
export class JigsawCut {
  /** across[r][c]: the cut between piece (r, c - 1) and piece (r, c), top to bottom. */
  private readonly across: Pt[][][] = [];
  private readonly acrossCut: Cut[][] = [];
  /** down[r][c]: the cut between piece (r - 1, c) and piece (r, c), left to right. */
  private readonly down: Pt[][][] = [];
  private readonly downCut: Cut[][] = [];

  constructor(
    readonly grid: number,
    readonly cell: number,
    rng: Rng,
  ) {
    for (let deals = 0; deals < DEALS; deals++) {
      this.deal(rng);
      if (new Set(Array.from({ length: grid * grid }, (_, id) => this.pattern(id))).size === grid * grid) break;
    }
    for (let r = 0; r < grid; r++) {
      this.across.push([]);
      this.down.push([]);
      for (let c = 0; c < grid; c++) {
        const a = this.acrossCut[r][c];
        const d = this.downCut[r][c];
        this.across[r].push(c === 0 ? [] : knobLine(a.shift).map((p) => ({ x: (c + a.knob * p.y) * cell, y: (r + p.x) * cell })));
        this.down[r].push(r === 0 ? [] : knobLine(d.shift).map((p) => ({ x: (c + p.x) * cell, y: (r + d.knob * p.y) * cell })));
      }
    }
  }

  private deal(rng: Rng): void {
    const one = (): Cut => ({ knob: rng() < 0.5 ? 1 : -1, shift: randInt(rng, -KNOB.steps, KNOB.steps) });
    for (let r = 0; r < this.grid; r++) {
      this.acrossCut[r] = Array.from({ length: this.grid }, one);
      this.downCut[r] = Array.from({ length: this.grid }, one);
    }
  }

  private at(id: number): { r: number; c: number } {
    return { r: Math.floor(id / this.grid), c: id % this.grid };
  }

  /** The cut on one side of a piece and whether its knob points out of the piece; null on the picture's border. */
  private cutOn(id: number, side: Side): { cut: Cut; out: boolean } | null {
    const { r, c } = this.at(id);
    const last = this.grid - 1;
    if (side === 'n') return r === 0 ? null : { cut: this.downCut[r][c], out: this.downCut[r][c].knob === -1 };
    if (side === 's') return r === last ? null : { cut: this.downCut[r + 1][c], out: this.downCut[r + 1][c].knob === 1 };
    if (side === 'w') return c === 0 ? null : { cut: this.acrossCut[r][c], out: this.acrossCut[r][c].knob === -1 };
    return c === last ? null : { cut: this.acrossCut[r][c + 1], out: this.acrossCut[r][c + 1].knob === 1 };
  }

  kind(id: number, side: Side): EdgeKind {
    const on = this.cutOn(id, side);
    return !on ? 'flat' : on.out ? 'tab' : 'blank';
  }

  /** What a piece looks like at a glance: flat, knob or hollow on each side, clockwise from the top. No two pieces of a puzzle share it. */
  pattern(id: number): string {
    return SIDES.map((side) => this.kind(id, side)).join(',');
  }

  /** A piece's whole outline in a word: each side's kind and where its knob or hollow sits. */
  key(id: number): string {
    return SIDES.map((side) => {
      const on = this.cutOn(id, side);
      return on ? `${on.out ? 'tab' : 'blank'}${on.cut.shift}` : 'flat';
    }).join(',');
  }

  /**
   * One side of a piece, as points from the picture's top left corner, going clockwise round the
   * piece (so a neighbour's facing side is the same points backwards).
   */
  edge(id: number, side: Side): Pt[] {
    const { r, c } = this.at(id);
    const k = this.cell;
    if (this.kind(id, side) === 'flat') {
      const corners: Record<Side, [Pt, Pt]> = {
        n: [{ x: c * k, y: r * k }, { x: (c + 1) * k, y: r * k }],
        e: [{ x: (c + 1) * k, y: r * k }, { x: (c + 1) * k, y: (r + 1) * k }],
        s: [{ x: (c + 1) * k, y: (r + 1) * k }, { x: c * k, y: (r + 1) * k }],
        w: [{ x: c * k, y: (r + 1) * k }, { x: c * k, y: r * k }],
      };
      return corners[side];
    }
    if (side === 'n') return [...this.down[r][c]];
    if (side === 'e') return [...this.across[r][c + 1]];
    if (side === 's') return [...this.down[r + 1][c]].reverse();
    return [...this.across[r][c]].reverse();
  }

  /** The piece's outline as points from the middle of its cell, once round clockwise from the top left corner. */
  outline(id: number): Pt[] {
    const { r, c } = this.at(id);
    const mid = { x: (c + 0.5) * this.cell, y: (r + 0.5) * this.cell };
    return SIDES.flatMap((side) => this.edge(id, side).slice(0, -1)).map((p) => ({ x: p.x - mid.x, y: p.y - mid.y }));
  }

  /** The box round the piece, knobs included, from the middle of its cell. */
  box(id: number): PieceBox {
    const o = this.outline(id);
    const xs = o.map((p) => p.x);
    const ys = o.map((p) => p.y);
    return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
  }

  /**
   * Whether a point (from the middle of the piece's cell) is on the piece: its knobs count, the
   * hollows do not. `slack` lets a finger land that far outside the outline.
   */
  covers(id: number, x: number, y: number, slack = 0): boolean {
    const o = this.outline(id);
    let inside = false;
    let near = Infinity;
    for (let i = 0, j = o.length - 1; i < o.length; j = i++) {
      const a = o[i];
      const b = o[j];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
      if (slack > 0) {
        const len = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
        const t = len ? Math.max(0, Math.min(1, ((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / len)) : 0;
        near = Math.min(near, Math.hypot(x - a.x - t * (b.x - a.x), y - a.y - t * (b.y - a.y)));
      }
    }
    return inside || near <= slack;
  }

  /** Every inside cut once, as points from the picture's top left corner: the lines the board shows. */
  lines(): Pt[][] {
    const out: Pt[][] = [];
    for (let r = 0; r < this.grid; r++)
      for (let c = 0; c < this.grid; c++) {
        if (c > 0) out.push([...this.across[r][c]]);
        if (r > 0) out.push([...this.down[r][c]]);
      }
    return out;
  }
}

export interface JigsawPiece {
  /** Grid index (row * grid + col): also the piece's place. */
  id: number;
  x: number;
  y: number;
  placed: boolean;
}

export class Jigsaw extends Activity {
  readonly grid: number;
  readonly cell: number;
  /** Loose pieces are shown at this share of their size, so they lie LOOSE_GAP apart; placed ones are full size. */
  readonly looseScale: number;
  readonly pieces: JigsawPiece[];

  /** How the picture is cut: the pieces' outlines and the lines on the board. */
  readonly cut: JigsawCut;

  constructor(mode: Mode, rng: Rng, readonly level: JigsawLevel) {
    super(mode);
    this.grid = level.grid;
    this.cell = JIGSAW_BOARD.size / this.grid;
    this.cut = new JigsawCut(this.grid, this.cell, rng);
    // Loose pieces lie in a jumbled grid on the right, so none hides another: the first and last
    // columns' cells at the area's edges, the top and bottom rows a knob's depth inside it. A piece is
    // shown as big as leaves room for one knob and TAB_CLEAR between two cells (two knobs never face:
    // `scatter`), and the cells LOOSE_GAP apart.
    const n = this.grid * this.grid;
    const cols = this.grid;
    const between = cols - 1;
    const wide = LOOSE_AREA.right - LOOSE_AREA.left;
    const high = LOOSE_AREA.bottom - LOOSE_AREA.top;
    const fits = Math.min(
      this.cell,
      (wide - between * TAB_CLEAR) / (1 + between * (1 + TAB_DEPTH)),
      (high - between * TAB_CLEAR) / (1 + 2 * TAB_DEPTH + between * (1 + TAB_DEPTH)),
      (wide - between * LOOSE_GAP) / cols,
    );
    // A whole, even number of pixels, so the outer columns' cells lie exactly on the area's edges.
    const shown = 2 * Math.floor(fits / 2);
    this.looseScale = shown / this.cell;
    const stepX = (wide - shown) / between;
    const stepY = (high - shown * (1 + 2 * TAB_DEPTH)) / between;
    this.pieces = this.scatter(rng, n, cols).map((id, at) => ({
      id,
      x: Math.round(LOOSE_AREA.left + shown / 2 + (at % cols) * stepX),
      y: Math.round(LOOSE_AREA.top + shown * (TAB_DEPTH + 0.5) + Math.floor(at / cols) * stepY),
      placed: false,
    }));
  }

  /**
   * How many knobs would touch something when the pieces lie in this order (row by row, `cols` a
   * row): two knobs facing each other across a gap, a knob towards the board in the first column,
   * or one towards the panel's edge in the last.
   */
  private clashes(order: readonly number[], cols: number): number[] {
    const tab = (at: number, side: Side): boolean => this.cut.kind(order[at], side) === 'tab';
    const bad = new Set<number>();
    for (let at = 0; at < order.length; at++) {
      const col = at % cols;
      if (col === 0 && tab(at, 'w')) bad.add(at);
      if (col === cols - 1 && tab(at, 'e')) bad.add(at);
      if (col < cols - 1 && tab(at, 'e') && tab(at + 1, 'w')) bad.add(at).add(at + 1);
      if (at + cols < order.length && tab(at, 's') && tab(at + cols, 'n')) bad.add(at).add(at + cols);
    }
    return [...bad];
  }

  /**
   * The pieces in a jumbled order with no knob touching anything (`clashes`), and never laid out as
   * the finished picture. A shuffle is mended by swaps: a piece whose knob touches changes places
   * with the piece that leaves the fewest touching. There is always such an order (the picture's
   * rows, swapped about), and the swaps find one in a few steps; if they ever did not, the best
   * order found is used, where a knob may lie a few pixels over its neighbour.
   */
  private scatter(rng: Rng, n: number, cols: number): number[] {
    let best = shuffle(rng, Array.from({ length: n }, (_, i) => i));
    const solved = (o: readonly number[]): boolean => o.every((id, at) => id === at);
    for (let round = 0; round < 40; round++) {
      const order = round === 0 ? [...best] : shuffle(rng, best);
      for (let step = 0; step < 60; step++) {
        const bad = this.clashes(order, cols);
        if (!bad.length) break;
        const a = bad[Math.floor(rng() * bad.length)];
        let pick = -1;
        let fewest = bad.length;
        for (const b of shuffle(rng, Array.from({ length: n }, (_, i) => i))) {
          if (b === a) continue;
          [order[a], order[b]] = [order[b], order[a]];
          const count = this.clashes(order, cols).length;
          [order[a], order[b]] = [order[b], order[a]];
          if (count < fewest) {
            fewest = count;
            pick = b;
          }
        }
        // Nothing better: a swap at random gets it off the spot.
        if (pick < 0) pick = Math.floor(rng() * n);
        [order[a], order[pick]] = [order[pick], order[a]];
      }
      const left = this.clashes(order, cols).length;
      if (!solved(order) && (solved(best) || left < this.clashes(best, cols).length)) best = order;
      if (!solved(best) && !this.clashes(best, cols).length) break;
    }
    return best;
  }

  /** The centre of a piece's place on the board. */
  home(id: number): { x: number; y: number } {
    const r = Math.floor(id / this.grid);
    const c = id % this.grid;
    return { x: JIGSAW_BOARD.x + (c + 0.5) * this.cell, y: JIGSAW_BOARD.y + (r + 0.5) * this.cell };
  }

  onBoard(x: number, y: number): boolean {
    const b = JIGSAW_BOARD;
    return x >= b.x && x <= b.x + b.size && y >= b.y && y <= b.y + b.size;
  }

  piece(id: number): JigsawPiece | undefined {
    return this.pieces.find((p) => p.id === id);
  }

  get left(): JigsawPiece[] {
    return this.pieces.filter((p) => !p.placed);
  }

  private near(id: number, x: number, y: number): boolean {
    const h = this.home(id);
    return Math.hypot(x - h.x, y - h.y) <= this.cell * SNAP;
  }

  private snap(p: JigsawPiece): Outcome {
    const h = this.home(p.id);
    p.placed = true;
    p.x = h.x;
    p.y = h.y;
    return this.right(true, this.left.length === 0);
  }

  /**
   * Drop a piece with its middle at (x, y). Off the board it stays where it was dropped, moved as
   * far as it must be to lie with its whole outline inside the resting area; and it is judged
   * where it comes to rest: moved onto its own place, it goes in. (Let go just above the board it
   * was slid down to 44 px from its place and left loose there.) Being moved is never a wrong try.
   */
  drop(id: number, x: number, y: number): Outcome {
    const p = this.piece(id);
    if (this.done || !p || p.placed) return IGNORED;
    if (this.near(id, x, y)) return this.snap(p);
    if (this.onBoard(x, y)) return this.wrong();
    const b = this.cut.box(id);
    const k = this.looseScale;
    const r = JIGSAW_REST;
    const rest = {
      x: Math.min(Math.floor(r.right - b.right * k), Math.max(Math.ceil(r.left - b.left * k), Math.round(x))),
      y: Math.min(Math.floor(r.bottom - b.bottom * k), Math.max(Math.ceil(r.top - b.top * k), Math.round(y))),
    };
    if (this.near(id, rest.x, rest.y)) return this.snap(p);
    p.x = rest.x;
    p.y = rest.y;
    return IGNORED;
  }

  /**
   * A tap at (x, y) with a piece picked. Right: anywhere on the piece's shape at its place (its
   * knob as the board draws it, in the next place's square), and anywhere in its own square, a
   * neighbour's knob that crosses the square included (she tapped the place, not the knob). The old
   * distance from the middle lies inside the square. Anywhere else on the board is a wrong try; off
   * the board, nothing.
   */
  tap(id: number, x: number, y: number): Outcome {
    const p = this.piece(id);
    if (this.done || !p || p.placed) return IGNORED;
    const h = this.home(id);
    const inSquare = Math.abs(x - h.x) <= this.cell / 2 && Math.abs(y - h.y) <= this.cell / 2;
    if (inSquare || this.near(id, x, y) || this.cut.covers(id, x - h.x, y - h.y)) return this.snap(p);
    return this.onBoard(x, y) ? this.wrong() : IGNORED;
  }
}
