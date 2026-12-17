/**
 * BD-07 My room (story K16, plan 5.5): furnish a room with a bed, rug,
 * shelves, lamp and pets. The finished room is saved in the child's profile
 * (one room per child) and shows through a window in the hub as Nubbin's room.
 *
 * - L1: free. Any piece anywhere in the room; five pieces for the star.
 * - L2: one direction, "put the lamp next to the bed".
 * - L3: three directions in a row ("the rug under the bed, the lamp next to
 *   the bed, the cat on the rug").
 *
 * A direction's piece put in the wrong place goes back to the tray with a
 * spoken hint; the second miss also makes the right spot glow. Every other
 * piece goes anywhere: it is still the child's room. Done needs the
 * directions followed and five pieces in the room.
 *
 * Plain TypeScript, no Phaser.
 */

import type { Mode } from '../../progress';
import { Activity, IGNORED, shuffle, type Outcome, type Rng } from '../rules';
import { Board, MAX_PIECES, rectArea, type Area, type Piece } from './board';

/** The room on the stage: floor and wall inside the stage. */
export const ROOM = { left: 110, top: 270, right: 830, bottom: 760, floor: 520 } as const;
export const roomArea: Area = rectArea(ROOM.left, ROOM.top, ROOM.right, ROOM.bottom);

/** The bed is already in the room, by the back wall. */
export const BED_AT = { x: 330, y: 560 } as const;

export const ROOM_PIECES = ['room-rug', 'room-lamp', 'room-shelf', 'room-cat', 'room-dog', 'room-plant', 'room-chair', 'room-ball'] as const;
/** Cozy Shop decor (PANT-2640): in the tray only once the child owns it (catalog `room`). */
export const ROOM_DECOR = ['room-globe', 'room-starlamp', 'room-minisled', 'room-cocoa'] as const;
export type RoomDecor = (typeof ROOM_DECOR)[number];
export type RoomPiece = (typeof ROOM_PIECES)[number] | 'room-bed';

/** The tray: every plain piece, then the decor this child has bought. */
export function roomTray(ownedDecor: readonly string[]): string[] {
  return [...ROOM_PIECES, ...ROOM_DECOR.filter((d) => ownedDecor.includes(d))];
}

/** How near is "next to", "under" and "on" (design pixels). */
export const NEAR = { side: 260, level: 110, under: 150, on: 110 } as const;

type Rel = 'next-to' | 'under' | 'on' | 'above';

export interface Direction {
  /** maker.my-room.goal.<id> */
  id: string;
  kind: RoomPiece;
  rel: Rel;
  /** The piece it is measured from. */
  to: RoomPiece;
}

const D = (kind: RoomPiece, rel: Rel, to: RoomPiece): Direction => ({ id: `${kind.slice(5)}-${rel}-${to.slice(5)}`, kind, rel, to });

export const LAMP_NEXT_BED = D('room-lamp', 'next-to', 'room-bed');

/** L3's three-step directions. Each step only uses pieces already in the room. */
export const ROOM_ROUTES: readonly (readonly Direction[])[] = [
  [D('room-rug', 'under', 'room-bed'), LAMP_NEXT_BED, D('room-cat', 'on', 'room-rug')],
  [LAMP_NEXT_BED, D('room-shelf', 'above', 'room-bed'), D('room-dog', 'next-to', 'room-lamp')],
  [D('room-rug', 'under', 'room-bed'), D('room-shelf', 'above', 'room-bed'), D('room-cat', 'on', 'room-rug')],
  [D('room-plant', 'next-to', 'room-bed'), D('room-rug', 'under', 'room-bed'), D('room-dog', 'on', 'room-rug')],
];

export const ROOM_LEVELS: readonly { directions: number }[] = [{ directions: 0 }, { directions: 1 }, { directions: 3 }];

/** Is `p` where the relation says, measured from `q`? (y grows downwards.) */
export function related(rel: Rel, p: { x: number; y: number }, q: { x: number; y: number }): boolean {
  const dx = Math.abs(p.x - q.x);
  const dy = p.y - q.y;
  switch (rel) {
    case 'next-to':
      return dx >= 60 && dx <= NEAR.side && Math.abs(dy) <= NEAR.level;
    case 'under':
      return dx <= NEAR.under && dy >= 20 && dy <= NEAR.under;
    case 'on':
      return dx <= NEAR.on && Math.abs(dy) <= NEAR.on;
    case 'above':
      return dx <= NEAR.under && dy <= -60 && dy >= -260;
  }
}

/** A good spot for a direction (the glow, and the e2e tests). */
export function spotFor(d: Direction, to: { x: number; y: number }): { x: number; y: number } {
  switch (d.rel) {
    case 'next-to':
      return { x: to.x + (to.x + 170 <= ROOM.right - 20 ? 170 : -170), y: to.y };
    case 'under':
      return { x: to.x, y: to.y + 80 };
    case 'on':
      return { x: to.x + 20, y: to.y };
    case 'above':
      return { x: to.x, y: to.y - 170 };
  }
}

/** Only keep saved room pieces that are known kinds inside the room. */
export function validRoom(pieces: readonly Piece[]): Piece[] {
  const kinds = new Set<string>([...ROOM_PIECES, ...ROOM_DECOR, 'room-bed']);
  return pieces.filter((p) => kinds.has(p.kind) && roomArea(p.x, p.y)).slice(0, MAX_PIECES);
}

export class RoomDirections extends Activity {
  readonly board: Board;
  readonly directions: readonly Direction[];
  private followed = 0;

  constructor(mode: Mode, rng: Rng, level: { directions: number }, saved?: readonly Piece[]) {
    super(mode);
    this.board = new Board(mode, roomArea);
    this.directions = level.directions >= 3 ? shuffle(rng, ROOM_ROUTES)[0] : level.directions === 1 ? [LAMP_NEXT_BED] : [];
    // A child with a saved room (and no directions to follow) carries on with it.
    const start = saved && !this.directions.length ? validRoom(saved) : [];
    this.board.setUp(start.length ? start : [{ kind: 'room-bed', ...BED_AT }]);
  }

  /** The direction being asked. */
  get direction(): Direction | undefined {
    return this.directions[this.followed];
  }

  get allFollowed(): boolean {
    return this.followed >= this.directions.length;
  }

  /** The piece a direction is measured from (the newest one of that kind). */
  anchor(d: Direction): Piece | undefined {
    return [...this.board.pieces].reverse().find((p) => p.kind === d.to);
  }

  /** Where the asked piece should go (for the glow). */
  get spot(): { x: number; y: number } | undefined {
    const d = this.direction;
    const a = d && this.anchor(d);
    return d && a ? spotFor(d, a) : undefined;
  }

  /**
   * Before a piece goes in the room: the asked piece in the wrong place is
   * wrong (it does not go in); in the right place it is right. Anything else
   * is ignored here and simply placed.
   */
  check(kind: string, x: number, y: number): Outcome {
    const d = this.direction;
    if (this.done || !d || kind !== d.kind || !roomArea(x, y)) return IGNORED;
    const a = this.anchor(d);
    if (!a || !related(d.rel, { x, y }, a)) return this.wrong();
    this.followed++;
    return this.right(true, false);
  }

  get canFinish(): boolean {
    return this.allFollowed && this.board.canFinish;
  }

  /** The done button. */
  finish(): Outcome {
    if (!this.canFinish) return IGNORED;
    this.board.finish();
    return this.right(true, true);
  }
}
