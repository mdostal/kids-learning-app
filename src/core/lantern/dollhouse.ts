/**
 * Dollhouse Decorator (PANT-2823, plan docs/plan/dollhouse.md): three little rooms in the
 * Dress-up House attic, each with three wall slots, three floor slots, a rug under each
 * floor slot and a plush guest on it.
 *
 * - Light: send a piece to the room it belongs in (sleeping, reading, eating), then put a
 *   piece under, next to, above or between pieces already in a room.
 * - Deeper: decorate a friend's room from a picture clue card (pieces, counts, wallpaper).
 * - Free: anything anywhere, kept per child and shown on the dollhouse in the village.
 *
 * No piece is ever wrong in free play. In guided play a piece that is not the asked one, or
 * an asked one in the wrong place, goes back to the tray with a spoken hint (no fail screen).
 * Plain TypeScript, no DOM or Phaser.
 */

export const ROOMS = ['sleep', 'read', 'eat'] as const;
export type RoomId = (typeof ROOMS)[number];

/** Each room's picture, shown on its doorway sign beside its wallpaper pattern. */
export const ROOM_ICON: Record<RoomId, string> = { sleep: '🌙', read: '📖', eat: '🍽️' };

type Layer = 'wall' | 'floor' | 'rug';
interface PieceInfo { icon: string; layer: Layer; room?: RoomId }

/** Every piece in the tray. `room` is the room it belongs in for sorting. */
export const PIECES = {
  bed: { icon: '🛏️', layer: 'floor', room: 'sleep' },
  pillow: { icon: '', layer: 'floor', room: 'sleep' },
  nightlight: { icon: '🌙', layer: 'floor', room: 'sleep' },
  bookshelf: { icon: '📚', layer: 'floor', room: 'read' },
  armchair: { icon: '🛋️', layer: 'floor', room: 'read' },
  lamp: { icon: '💡', layer: 'floor', room: 'read' },
  table: { icon: '', layer: 'floor', room: 'eat' },
  teapot: { icon: '🫖', layer: 'floor', room: 'eat' },
  chair: { icon: '🪑', layer: 'floor', room: 'eat' },
  plant: { icon: '🪴', layer: 'floor' },
  picture: { icon: '🖼️', layer: 'wall' },
  curtains: { icon: '', layer: 'wall' },
  clock: { icon: '🕰️', layer: 'wall' },
  rug: { icon: '', layer: 'rug' },
} as const satisfies Record<string, PieceInfo>;
export type PieceId = keyof typeof PIECES;
export const PIECE_IDS = Object.keys(PIECES) as PieceId[];

/** Wallpapers: each a pattern AND a color, so no choice depends on color alone. */
export const PAPERS = ['plain', 'stripes', 'dots', 'checks'] as const;
export type Paper = (typeof PAPERS)[number];

export const FRIENDS = ['puff', 'pip', 'plum', 'sprout'] as const;
export type Friend = (typeof FRIENDS)[number];

export const SLOTS = 3;

export interface Room {
  paper: Paper;
  wall: (PieceId | null)[];
  floor: (PieceId | null)[];
  rug: boolean[];
  guest: (Friend | null)[];
}
export type House = Record<RoomId, Room>;

export interface Spot { room: RoomId; layer: Layer | 'guest'; slot: number }

export function emptyRoom(paper: Paper = 'plain'): Room {
  return { paper, wall: [null, null, null], floor: [null, null, null], rug: [false, false, false], guest: [null, null, null] };
}

export function emptyHouse(): House {
  return { sleep: emptyRoom('dots'), read: emptyRoom('stripes'), eat: emptyRoom('checks') };
}

export function copyHouse(h: House): House {
  const out = {} as House;
  for (const id of ROOMS) {
    const r = h[id];
    out[id] = { paper: r.paper, wall: [...r.wall], floor: [...r.floor], rug: [...r.rug], guest: [...r.guest] };
  }
  return out;
}

/** The room a piece belongs in for sorting, if it has one. */
export function roomOf(piece: PieceId): RoomId | undefined {
  return (PIECES[piece] as PieceInfo).room;
}

/** The layer a piece goes on. */
export function layerOf(piece: PieceId): Layer {
  return PIECES[piece].layer;
}

/** Put a piece in a slot of its own layer, replacing what was there. Returns false when it cannot go there. */
export function place(h: House, piece: PieceId, room: RoomId, slot: number): boolean {
  if (slot < 0 || slot >= SLOTS) return false;
  const r = h[room];
  const layer = layerOf(piece);
  if (layer === 'rug') r.rug[slot] = true;
  else r[layer][slot] = piece;
  return true;
}

export function seat(h: House, friend: Friend, room: RoomId, slot: number): void {
  for (const id of ROOMS) h[id].guest = h[id].guest.map((g) => (g === friend ? null : g));
  h[room].guest[slot] = friend;
}

/** Take whatever is in a spot back to the tray. */
export function clear(h: House, s: Spot): void {
  const r = h[s.room];
  if (s.layer === 'rug') r.rug[s.slot] = false;
  else if (s.layer === 'guest') r.guest[s.slot] = null;
  else r[s.layer][s.slot] = null;
}

/** What a plush guest does on a slot: nap on a bed or pillow, read by books or a lamp, snack at the table. */
export function guestDoes(r: Room, slot: number): 'nap' | 'read' | 'snack' | 'play' {
  const p = r.floor[slot];
  if (p === 'bed' || p === 'pillow') return 'nap';
  if (p === 'bookshelf' || p === 'armchair' || p === 'lamp') return 'read';
  if (p === 'table' || p === 'teapot' || p === 'chair') return 'snack';
  return 'play';
}

/** How many of a piece a room has. */
export function count(r: Room, piece: PieceId): number {
  if (piece === 'rug') return r.rug.filter(Boolean).length;
  return [...r.wall, ...r.floor].filter((p) => p === piece).length;
}

// Guided goals ---------------------------------------------------------------

export type Rel = 'under' | 'next-to' | 'above' | 'between';

export type Goal =
  | { kind: 'sort'; id: string; piece: PieceId }
  | { kind: 'spot'; id: string; piece: PieceId; rel: Rel; room: RoomId; to: PieceId; and?: PieceId; setup: Partial<Record<number, PieceId>> }
  | { kind: 'clue'; id: string; friend: Friend; room: RoomId; needs: Partial<Record<PieceId, number>>; paper?: Paper };

/** Light first (sort, then spatial words), then the deeper clue cards. */
export const GOALS: readonly Goal[] = [
  { kind: 'sort', id: 'sort-bed', piece: 'bed' },
  { kind: 'sort', id: 'sort-bookshelf', piece: 'bookshelf' },
  { kind: 'sort', id: 'sort-teapot', piece: 'teapot' },
  { kind: 'spot', id: 'rug-under-bed', piece: 'rug', rel: 'under', room: 'sleep', to: 'bed', setup: { 1: 'bed' } },
  { kind: 'spot', id: 'lamp-next-to-armchair', piece: 'lamp', rel: 'next-to', room: 'read', to: 'armchair', setup: { 0: 'armchair' } },
  { kind: 'spot', id: 'picture-above-bed', piece: 'picture', rel: 'above', room: 'sleep', to: 'bed', setup: { 2: 'bed' } },
  { kind: 'spot', id: 'plant-between-chairs', piece: 'plant', rel: 'between', room: 'eat', to: 'chair', and: 'chair', setup: { 0: 'chair', 2: 'chair' } },
  { kind: 'clue', id: 'pip-reading-nook', friend: 'pip', room: 'read', needs: { lamp: 1, rug: 1, bookshelf: 2 } },
  { kind: 'clue', id: 'puff-sleepy-room', friend: 'puff', room: 'sleep', needs: { bed: 1, pillow: 1, curtains: 1 }, paper: 'dots' },
  { kind: 'clue', id: 'plum-tea-room', friend: 'plum', room: 'eat', needs: { table: 1, chair: 2, teapot: 1 } },
  { kind: 'clue', id: 'sprout-green-room', friend: 'sprout', room: 'sleep', needs: { plant: 2, bed: 1, clock: 1 }, paper: 'stripes' },
];

/** The slots that satisfy a spatial goal (the glow, and the e2e tests). */
export function spotsFor(g: Extract<Goal, { kind: 'spot' }>): Spot[] {
  const at = (p: PieceId) => Object.entries(g.setup).filter(([, v]) => v === p).map(([k]) => Number(k));
  const anchors = at(g.to);
  const slots = new Set<number>();
  for (const a of anchors) {
    if (g.rel === 'under' || g.rel === 'above') slots.add(a);
    if (g.rel === 'next-to') for (const s of [a - 1, a + 1]) if (s >= 0 && s < SLOTS && g.setup[s] === undefined) slots.add(s);
  }
  if (g.rel === 'between' && anchors.length >= 2) {
    const [lo, hi] = [Math.min(...anchors), Math.max(...anchors)];
    for (let s = lo + 1; s < hi; s++) slots.add(s);
  }
  const layer: Spot['layer'] = g.rel === 'under' ? 'rug' : g.rel === 'above' ? 'wall' : 'floor';
  return [...slots].map((slot) => ({ room: g.room, layer, slot }));
}

/** What a clue room still lacks: each needed piece with how many more, and the wallpaper if wrong. */
export function missing(r: Room, g: Extract<Goal, { kind: 'clue' }>): { pieces: [PieceId, number][]; paper: boolean } {
  const pieces = (Object.entries(g.needs) as [PieceId, number][])
    .map(([p, n]): [PieceId, number] => [p, Math.max(0, n - count(r, p))])
    .filter(([, n]) => n > 0);
  return { pieces, paper: !!g.paper && r.paper !== g.paper };
}

export type Result = 'placed' | 'done' | 'not-asked' | 'wrong-room' | 'wrong-spot' | 'no-fit';

/** Free play opens itself after this many guided goals. */
export const FREE_AFTER = 2;

/**
 * One visit to the dollhouse: a guided board (set up for the current goal) and the child's
 * own free board. Switching mode swaps the board; free play never changes a goal.
 */
export class Dollhouse {
  free = false;
  goalIndex = 0;
  solved = 0;
  guided: House;
  own: House;
  /** The guided board just finished (with its last piece, and a clue's friend moved in), to show before the next goal. */
  finished?: House;

  constructor(saved?: House, start = 0) {
    this.own = saved ? copyHouse(saved) : emptyHouse();
    this.goalIndex = ((start % GOALS.length) + GOALS.length) % GOALS.length;
    this.guided = this.setUp();
  }

  get goal(): Goal | undefined {
    return this.free ? undefined : GOALS[this.goalIndex];
  }

  get house(): House {
    return this.free ? this.own : this.guided;
  }

  /** The asked piece, if the goal asks for one piece. */
  get asked(): PieceId | undefined {
    const g = this.goal;
    return g && g.kind !== 'clue' ? g.piece : undefined;
  }

  private setUp(): House {
    const h = emptyHouse();
    const g = GOALS[this.goalIndex];
    if (g?.kind === 'spot') for (const [slot, p] of Object.entries(g.setup)) if (p) place(h, p, g.room, Number(slot));
    return h;
  }

  private advance(): 'done' {
    const g = GOALS[this.goalIndex];
    if (g.kind === 'clue') {
      const r = this.guided[g.room];
      const at = r.guest.indexOf(null);
      if (at >= 0) seat(this.guided, g.friend, g.room, at);
    }
    this.finished = this.guided;
    this.solved++;
    this.goalIndex = (this.goalIndex + 1) % GOALS.length;
    this.guided = this.setUp();
    if (this.solved === FREE_AFTER) this.free = true;
    return 'done';
  }

  /** Drop a tray piece on a slot of a room. */
  drop(piece: PieceId, room: RoomId, slot: number, layer: Layer | 'guest' = layerOf(piece)): Result {
    if (layer !== layerOf(piece)) return 'no-fit';
    const g = this.goal;
    if (!g) return place(this.own, piece, room, slot) ? 'placed' : 'no-fit';
    if (g.kind === 'sort') {
      if (piece !== g.piece) return 'not-asked';
      if (roomOf(piece) !== room) return 'wrong-room';
      place(this.guided, piece, room, slot);
      return this.advance();
    }
    if (g.kind === 'spot') {
      if (piece !== g.piece) return 'not-asked';
      if (!spotsFor(g).some((s) => s.room === room && s.slot === slot && s.layer === layer)) return 'wrong-spot';
      place(this.guided, piece, room, slot);
      return this.advance();
    }
    // A clue room is the friend's own: anything goes anywhere, and the card fills as it matches.
    place(this.guided, piece, room, slot);
    return this.check();
  }

  /** Change a room's wallpaper. */
  paper(room: RoomId, paper: Paper): Result {
    this.house[room].paper = paper;
    return this.goal?.kind === 'clue' ? this.check() : 'placed';
  }

  /** Free play: a plush friend sits on a floor slot. */
  seat(friend: Friend, room: RoomId, slot: number): void {
    seat(this.house, friend, room, slot);
  }

  /** Take a piece back off the board. Guided set-up pieces stay. */
  remove(s: Spot): void {
    const g = this.goal;
    if (g?.kind === 'spot' && s.room === g.room && s.layer === 'floor' && g.setup[s.slot] !== undefined) return;
    clear(this.house, s);
  }

  private check(): Result {
    const g = this.goal;
    if (g?.kind !== 'clue') return 'placed';
    const m = missing(this.guided[g.room], g);
    return m.pieces.length || m.paper ? 'placed' : this.advance();
  }
}

/** Only keep a saved house that has every room with known pieces in their own layers. */
export function validHouse(v: unknown): House | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const h = emptyHouse();
  let any = false;
  for (const id of ROOMS) {
    const r = (v as Record<string, unknown>)[id] as Record<string, unknown> | undefined;
    if (!r || typeof r !== 'object') continue;
    const list = (k: string) => (Array.isArray(r[k]) ? (r[k] as unknown[]) : []);
    if (PAPERS.includes(r.paper as Paper)) h[id].paper = r.paper as Paper;
    for (let s = 0; s < SLOTS; s++) {
      const w = list('wall')[s], f = list('floor')[s], g = list('guest')[s];
      if (typeof w === 'string' && w in PIECES && layerOf(w as PieceId) === 'wall') { h[id].wall[s] = w as PieceId; any = true; }
      if (typeof f === 'string' && f in PIECES && layerOf(f as PieceId) === 'floor') { h[id].floor[s] = f as PieceId; any = true; }
      if (list('rug')[s] === true) { h[id].rug[s] = true; any = true; }
      if (FRIENDS.includes(g as Friend)) { h[id].guest[s] = g as Friend; any = true; }
    }
    any ||= h[id].paper !== emptyHouse()[id].paper;
  }
  return any ? h : undefined;
}
