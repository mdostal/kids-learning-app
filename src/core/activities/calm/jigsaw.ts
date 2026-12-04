/**
 * CA-10 Jigsaw (story K16, plan 5.6): drag pieces onto a faint outline of
 * the picture; a piece snaps in when it is dropped close to its place.
 * Pictures are the jigsaw's own sticker scenes (jigsawPictures.ts) and the
 * child's My pictures.
 *
 * - L1: 4 pieces (2 x 2) with the outline.
 * - L2: 9 pieces (3 x 3) with the outline.
 * - L3: 16 pieces (4 x 4), no outline.
 *
 * Dropped near its place: it snaps in (a point; the last piece is the star).
 * Dropped on the board in another piece's place: a gentle hint and it goes
 * back; from the second miss its place glows. Dropped off the board: it just
 * stays where it was put (nothing to judge).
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
export const LOOSE_AREA = { left: 614, top: 260, right: 1120, bottom: 760 } as const;
/** Loose pieces lie at least this far apart (and from the board), README: 24 px between targets. */
export const LOOSE_GAP = 24;

/** A piece snaps in within this share of a cell from its place. */
export const SNAP = 0.4;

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

  constructor(mode: Mode, rng: Rng, readonly level: JigsawLevel) {
    super(mode);
    this.grid = level.grid;
    this.cell = JIGSAW_BOARD.size / this.grid;
    // Loose pieces lie in a jumbled grid on the right, so none hides another.
    const n = this.grid * this.grid;
    const cols = this.grid;
    const slotW = (LOOSE_AREA.right - LOOSE_AREA.left) / cols;
    const slotH = (LOOSE_AREA.bottom - LOOSE_AREA.top) / this.grid;
    this.looseScale = Math.min(1, (Math.min(slotW, slotH) - LOOSE_GAP) / this.cell);
    const jitter = Math.max(0, Math.floor((Math.min(slotW, slotH) - LOOSE_GAP - this.cell * this.looseScale) / 2));
    const order = shuffle(rng, Array.from({ length: n }, (_, i) => i));
    this.pieces = order.map((id, slot) => ({
      id,
      x: Math.round(LOOSE_AREA.left + (slot % cols) * slotW + slotW / 2 + randInt(rng, -jitter, jitter)),
      y: Math.round(LOOSE_AREA.top + Math.floor(slot / cols) * slotH + slotH / 2 + randInt(rng, -jitter, jitter)),
      placed: false,
    }));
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

  /** Drop a piece at (x, y). */
  drop(id: number, x: number, y: number): Outcome {
    const p = this.piece(id);
    if (this.done || !p || p.placed) return IGNORED;
    const h = this.home(id);
    if (Math.hypot(x - h.x, y - h.y) <= this.cell * SNAP) {
      p.placed = true;
      p.x = h.x;
      p.y = h.y;
      return this.right(true, this.left.length === 0);
    }
    if (this.onBoard(x, y)) return this.wrong();
    // Off the board: it stays where it was dropped (kept inside the panel).
    p.x = Math.round(Math.min(LOOSE_AREA.right, Math.max(40, x)));
    p.y = Math.round(Math.min(LOOSE_AREA.bottom, Math.max(LOOSE_AREA.top, y)));
    return IGNORED;
  }
}
