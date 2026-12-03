/**
 * The decorate engine (plan section 4 and 5.5): a tray of pieces, free
 * placement on a scene, resize and turn, undo, and a "done" that gives the
 * star once at least five pieces are on the scene. There are no wrong
 * answers here: a piece dropped off the scene simply goes back to the tray.
 *
 * L2 and L3 add gentle goals ("put the star on top"). They are spoken and
 * praised when met, but never needed for the star.
 *
 * Plain TypeScript, no Phaser: the view turns taps, drags and pinches into
 * these calls. Coordinates are game design pixels.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, type Outcome } from '../rules';

/** One piece on the scene. `kind` names what it is ("ornament-red", "hat"). */
export interface Piece {
  uid: number;
  kind: string;
  x: number;
  y: number;
  /** 1 is the tray size. */
  scale: number;
  /** Degrees, clockwise. */
  angle: number;
}

/** Where pieces may go (the tree, the window, the table). */
export type Area = (x: number, y: number) => boolean;

/** An optional goal for L2 and L3: a spoken line and a check on the pieces. */
export interface Goal {
  id: string;
  met(pieces: readonly Piece[]): boolean;
}

export const MIN_PIECES = 5;
/** Enough for a full picture; more would only slow a small tablet down. */
export const MAX_PIECES = 40;
export const MIN_SCALE = 0.5;
export const MAX_SCALE = 2;
/** One tap on grow or shrink. */
export const SCALE_STEP = 1.25;
/** One tap on turn. */
export const TURN_STEP = 15;
/** Undo remembers this many steps. */
export const UNDO_DEPTH = 30;

const clampScale = (s: number): number => Math.min(MAX_SCALE, Math.max(MIN_SCALE, s));
const wrapAngle = (a: number): number => ((Math.round(a) % 360) + 360) % 360;

export class Board extends Activity {
  private list: Piece[] = [];
  private history: Piece[][] = [];
  private nextUid = 1;
  private readonly metGoals = new Set<string>();

  constructor(
    mode: Mode,
    readonly area: Area,
    readonly goals: readonly Goal[] = [],
    readonly minPieces = MIN_PIECES,
  ) {
    super(mode);
  }

  get pieces(): readonly Piece[] {
    return this.list;
  }

  get count(): number {
    return this.list.length;
  }

  /** The "done" button wakes up once enough pieces are placed. */
  get canFinish(): boolean {
    return !this.done && this.list.length >= this.minPieces;
  }

  get canUndo(): boolean {
    return this.history.length > 0;
  }

  piece(uid: number): Piece | undefined {
    return this.list.find((p) => p.uid === uid);
  }

  /** Put a new piece on the scene. Off the scene (or a full scene) places nothing. */
  place(kind: string, x: number, y: number, scale = 1, angle = 0): Piece | null {
    if (this.done || !this.area(x, y) || this.list.length >= MAX_PIECES) return null;
    this.checkpoint();
    const p: Piece = { uid: this.nextUid++, kind, x, y, scale: clampScale(scale), angle: wrapAngle(angle) };
    this.list.push(p);
    return p;
  }

  /** Drag a placed piece. Outside the scene it stays where it was. */
  move(uid: number, x: number, y: number): boolean {
    const p = this.piece(uid);
    if (this.done || !p || !this.area(x, y)) return false;
    if (p.x === x && p.y === y) return false;
    this.checkpoint();
    p.x = x;
    p.y = y;
    return true;
  }

  /** Grow (factor > 1) or shrink a piece, within MIN_SCALE and MAX_SCALE. */
  resize(uid: number, factor: number): boolean {
    const p = this.piece(uid);
    if (this.done || !p) return false;
    const next = clampScale(p.scale * factor);
    if (next === p.scale) return false;
    this.checkpoint();
    p.scale = next;
    return true;
  }

  grow(uid: number): boolean {
    return this.resize(uid, SCALE_STEP);
  }

  shrink(uid: number): boolean {
    return this.resize(uid, 1 / SCALE_STEP);
  }

  /** Turn a piece one step (dir 1 clockwise, -1 the other way). */
  turn(uid: number, dir: 1 | -1 = 1): boolean {
    const p = this.piece(uid);
    if (this.done || !p) return false;
    this.checkpoint();
    p.angle = wrapAngle(p.angle + dir * TURN_STEP);
    return true;
  }

  /**
   * Pinch: call checkpoint() once when two fingers go down, then set the
   * piece's size and angle as they move (no undo step per frame).
   */
  setTransform(uid: number, scale: number, angle: number): boolean {
    const p = this.piece(uid);
    if (this.done || !p) return false;
    p.scale = clampScale(scale);
    p.angle = wrapAngle(angle);
    return true;
  }

  /** Back to the tray. */
  remove(uid: number): boolean {
    const i = this.list.findIndex((p) => p.uid === uid);
    if (this.done || i < 0) return false;
    this.checkpoint();
    this.list.splice(i, 1);
    return true;
  }

  /** Remember the scene as it is now, so undo can come back to it. */
  checkpoint(): void {
    this.history.push(this.snapshot());
    if (this.history.length > UNDO_DEPTH) this.history.shift();
  }

  /** One step back. */
  undo(): boolean {
    if (this.done) return false;
    const prev = this.history.pop();
    if (!prev) return false;
    this.list = prev;
    return true;
  }

  /** A copy of the pieces, for saving a picture. */
  snapshot(): Piece[] {
    return this.list.map((p) => ({ ...p }));
  }

  /** Reopen a saved picture (pieces off the scene are left out). */
  restore(pieces: readonly Piece[]): void {
    this.checkpoint();
    this.list = pieces.filter((p) => this.area(p.x, p.y)).slice(0, MAX_PIECES).map((p) => ({ ...p, scale: clampScale(p.scale), angle: wrapAngle(p.angle) }));
    this.nextUid = Math.max(this.nextUid, ...this.list.map((p) => p.uid + 1));
  }

  /** Pieces the scene starts with (BD-04 L3's symbols): undo never takes them back. */
  setUp(items: readonly { kind: string; x: number; y: number; scale?: number; angle?: number }[]): void {
    this.list = items
      .filter((i) => this.area(i.x, i.y))
      .slice(0, MAX_PIECES)
      .map((i) => ({ uid: this.nextUid++, kind: i.kind, x: i.x, y: i.y, scale: clampScale(i.scale ?? 1), angle: i.angle ?? 0 }));
    this.history = [];
  }

  /** Goals met for the first time since the last call (to praise each once). */
  newlyMet(): Goal[] {
    const fresh = this.goals.filter((g) => !this.metGoals.has(g.id) && g.met(this.list));
    for (const g of fresh) this.metGoals.add(g.id);
    return fresh;
  }

  isMet(goalId: string): boolean {
    return this.metGoals.has(goalId);
  }

  /** The "done" button: the star, once enough pieces are placed. */
  finish(): Outcome {
    if (!this.canFinish) return IGNORED;
    return this.right(true, true);
  }
}

// Areas and goal helpers the activities share.

/** A rectangle area. */
export const rectArea =
  (left: number, top: number, right: number, bottom: number): Area =>
  (x, y) =>
    x >= left && x <= right && y >= top && y <= bottom;

/** A triangle pointing up (a tree): apex at (cx, top), base from cx - half to cx + half at bottom. */
export const triangleArea =
  (cx: number, top: number, bottom: number, half: number): Area =>
  (x, y) =>
    y >= top && y <= bottom && Math.abs(x - cx) <= ((y - top) / (bottom - top)) * half;

/** Is there a piece of this kind (or any kind passing the test) where `where` says? */
export const hasPiece = (pieces: readonly Piece[], kind: string | ((k: string) => boolean), where: (p: Piece) => boolean = () => true): boolean =>
  pieces.some((p) => (typeof kind === 'string' ? p.kind === kind : kind(p.kind)) && where(p));

export const countKind = (pieces: readonly Piece[], kind: string | ((k: string) => boolean)): number =>
  pieces.filter((p) => (typeof kind === 'string' ? p.kind === kind : kind(p.kind))).length;
