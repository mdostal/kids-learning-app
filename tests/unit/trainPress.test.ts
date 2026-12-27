// @vitest-environment node
// These rules have no screen, so their tests run without a page.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { dirs, edges, fit, isTrack, joined, journey, LEVELS, looseEnds, neighbour, parseTrain, pieces, TrainTable, type Board, type SavedPiece } from '../../src/core/lantern/train';
import { clickTogether, endPath, endRub, hands, layPath, openTable, press, rubPath, specials, sweep, tablePieces, undo, UNDO_STEPS, walkable, type Changed, type FreeTable, type Hand, type UndoStep } from '../../src/core/lantern/trainPress';
import { standsAt, TrainRide } from '../../src/core/lantern/trainRide';

/** A square of the free table (8 by 5): column x, row y, both from 0. */
const sq = (x: number, y: number) => y * 8 + x;
/** The squares of row y from column `from` to column `to`. */
const row = (y: number, from = 0, to = 7) => Array.from({ length: to - from + 1 }, (_, n) => sq(from + n, y));
/** The squares of column x from row `from` to row `to`. */
const column = (x: number, from = 0, to = 4) => Array.from({ length: to - from + 1 }, (_, n) => sq(x, from + n));
const piece = (at: number, kind: SavedPiece['kind'], rot = 0, to?: 0 | 1): SavedPiece => (to === undefined ? { at, kind, rot } : { at, kind, rot, to });
/** What lies on each square, as kind and turn: 'straight0', 'curve2', or '-' for nothing. */
const look = (t: FreeTable, squares: number[]) => squares.map((i) => { const p = t.board.tiles[i]; return p ? `${p.kind}${p.rot}` : '-'; });
/** The whole table and its hand-turn marks as one string, to see that nothing changed. */
const whole = (t: FreeTable) => JSON.stringify([t.board.tiles, [...t.byHand].sort((a, b) => a - b)]);
const count = (t: FreeTable) => t.board.tiles.filter(Boolean).length;
/** How many of a piece's ends meet another piece's end. */
const joins = (b: Board, at: number) => edges(b.tiles[at]!).filter((d) => joined(b, at, d)).length;
/** The squares a change touched, and how each changed. */
const hows = (done: Changed) => done.changes.map((c) => `${c.at}:${c.how}`);

/**
 * The table as a child sees it, one string a row. Rails are drawn by their ends; a bridge, tunnel
 * and chime are B, T and C lying left to right and b, t and c standing up; a cottage is a house.
 */
function picture(t: FreeTable): string[] {
  const rail: Record<string, string> = { ew: '─', ns: '│', en: '└', es: '┌', sw: '┐', nw: '┘', enw: '┴', ens: '├', esw: '┬', nsw: '┤' };
  const rows: string[] = [];
  for (let y = 0; y < t.board.rows; y++) {
    let s = '';
    for (let x = 0; x < t.board.cols; x++) {
      const tile = t.board.tiles[y * t.board.cols + x];
      const ends = tile ? edges(tile).slice().sort().join('') : '';
      if (!tile) s += '·';
      else if (tile.kind === 'cottage') s += '⌂';
      else if (tile.kind === 'straight' || tile.kind === 'curve' || tile.kind === 'switch') s += rail[ends];
      else s += ends === 'ew' ? tile.kind[0].toUpperCase() : tile.kind[0];
    }
    rows.push(s);
  }
  return rows;
}

/** The sizes of the separate bits of track on the table, biggest first. A piece joined to nothing is a bit of one. */
function bits(b: Board): number[] {
  const seen = new Set<number>();
  const sizes: number[] = [];
  b.tiles.forEach((tile, start) => {
    if (!tile || !isTrack(tile.kind) || seen.has(start)) return;
    let size = 0;
    const todo = [start];
    seen.add(start);
    while (todo.length) {
      const at = todo.pop()!;
      size++;
      for (const d of edges(b.tiles[at]!)) {
        const next = neighbour(b, at, d);
        if (next !== undefined && joined(b, at, d) && !seen.has(next)) {
          seen.add(next);
          todo.push(next);
        }
      }
    }
    sizes.push(size);
  });
  return sizes.sort((a, c) => c - a);
}
/** True when the track is one closed ring of `n` squares. */
const ring = (b: Board, n: number) => looseEnds(b) === 0 && bits(b).join() === String(n) && journey(b)!.loop;
/** The squares round a ring, clockwise from its top left corner. */
function round(x: number, y: number, wide: number, high: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < wide; i++) out.push(sq(x + i, y));
  for (let j = 1; j < high; j++) out.push(sq(x + wide - 1, y + j));
  for (let i = wide - 2; i >= 0; i--) out.push(sq(x + i, y + high - 1));
  for (let j = high - 2; j >= 1; j--) out.push(sq(x, y + j));
  return out;
}
const taps = (t: FreeTable, squares: number[]) => squares.forEach((at) => press(t, 'track', at));
/** True when these squares all hold track and are one joined track together (other squares may be joined on too). */
function together(b: Board, squares: number[]): boolean {
  if (squares.some((at) => !b.tiles[at])) return false;
  const seen = new Set([squares[0]]);
  const todo = [squares[0]];
  while (todo.length) {
    const at = todo.pop()!;
    for (const d of edges(b.tiles[at]!)) {
      const next = neighbour(b, at, d);
      if (next !== undefined && joined(b, at, d) && !seen.has(next)) {
        seen.add(next);
        todo.push(next);
      }
    }
  }
  return squares.every((at) => seen.has(at));
}
/** True when the squares of `round(...)` are a closed ring: each joined to the one before and the one after. */
function closed(b: Board, squares: number[]): boolean {
  return squares.every((at, i) => {
    const next = squares[(i + 1) % squares.length];
    const d = dirs.find((side) => neighbour(b, at, side) === next);
    return !!b.tiles[at] && d !== undefined && joined(b, at, d);
  });
}
/** A copy of the table as it lies, marks and all, with an empty Undo list. */
function copy(t: FreeTable): FreeTable {
  const byHand = new Set(t.byHand);
  return { board: { ...t.board, tiles: t.board.tiles.map((c) => c && { ...c }), byHand }, byHand, steps: [] };
}
/** A tap whose finger slips into the next square before it lifts, as the screen will call it. */
function slip(t: FreeTable, at: number, to: number) {
  const land = press(t, 'track', at);
  const step = layPath(t, [at, to], land.step).step ?? land.step;
  endPath(t, [at, to], step);
  return land;
}
/** Draw as the screen will: a call for each square the finger enters, the whole path so far, then the lift. */
function slide(t: FreeTable, path: number[]): UndoStep | undefined {
  let step: UndoStep | undefined;
  for (let n = 1; n <= path.length; n++) step = layPath(t, path.slice(0, n), step).step ?? step;
  return endPath(t, path, step).step ?? step;
}
function shuffled<T>(list: readonly T[], rng: () => number): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** A table of pieces laid any way round, as an older build might have saved it. */
function anyTable(rng: () => number, share = 0.3): FreeTable {
  const saved: SavedPiece[] = [];
  for (let at = 0; at < 40; at++) if (rng() < share) saved.push(piece(at, pieces[Math.floor(rng() * pieces.length)], Math.floor(rng() * 4)));
  return openTable(parseTrain({ done: 2, table: saved })?.table ?? []);
}

const X = sq(2, 2);

describe('the press table (design 3.2): what is on the square by what is in her hand', () => {
  it('nothing on the square, Track in hand: lays track', () => {
    const t = openTable();
    expect(press(t, 'track', X)).toMatchObject({ did: 'laid', at: X, kind: 'straight', changes: [{ at: X, how: 'laid' }] });
    expect(t.board.tiles[X]).toEqual({ kind: 'straight', rot: 0 });
    expect(count(t)).toBe(1);
    expect(t.steps).toHaveLength(1);
  });

  it('nothing on the square, a special piece in hand: lays the piece', () => {
    for (const kind of specials) {
      const t = openTable();
      expect(press(t, kind, X)).toMatchObject({ did: 'laid', at: X, kind });
      expect(t.board.tiles[X]).toEqual(kind === 'switch' ? { kind, rot: 0, to: 0 } : { kind, rot: 0 });
      expect(t.steps).toHaveLength(1);
    }
  });

  it('nothing on the square, Turn in hand: the Turn picture blinks at her finger and nothing changes', () => {
    const t = openTable([piece(sq(5, 1), 'chime')]);
    const before = whole(t);
    expect(press(t, 'turn', X)).toMatchObject({ did: 'no-piece', at: X, tool: 'turn', changes: [] });
    expect(whole(t)).toBe(before);
    expect(t.steps).toHaveLength(0);
  });

  it('nothing on the square, Rubber in hand: the Rubber picture blinks at her finger and nothing changes', () => {
    const t = openTable([piece(sq(5, 1), 'chime')]);
    const before = whole(t);
    expect(press(t, 'rubber', X)).toMatchObject({ did: 'no-piece', at: X, tool: 'rubber', changes: [] });
    expect(whole(t)).toBe(before);
    expect(t.steps).toHaveLength(0);
  });

  it('plain track on the square, Track in hand: it wobbles; nothing changes', () => {
    for (const kind of ['straight', 'curve'] as const) {
      const t = openTable([piece(X, kind, 1)]);
      const before = whole(t);
      // A second, third and fourth tap never turn it or lay over it.
      for (let n = 0; n < 4; n++) expect(press(t, 'track', X)).toMatchObject({ did: 'answer', answer: 'wobble', at: X, changes: [] });
      expect(whole(t)).toBe(before);
      expect(t.steps).toHaveLength(0);
    }
  });

  it('plain track on the square, a special piece in hand: the piece takes its place (a cottage does not: the track wobbles)', () => {
    for (const kind of ['switch', 'bridge', 'tunnel', 'chime'] as const) {
      for (const under of ['straight', 'curve'] as const) {
        const t = openTable([piece(X, under)]);
        expect(press(t, kind, X)).toMatchObject({ did: 'laid', at: X, kind, over: under, changes: [{ at: X, how: 'replaced' }] });
        expect(t.board.tiles[X]!.kind).toBe(kind);
        expect(count(t)).toBe(1);
        // One step: Undo puts the track back.
        expect(t.steps).toHaveLength(1);
        undo(t);
        expect(t.board.tiles[X]).toEqual({ kind: under, rot: 0 });
      }
    }
    const t = openTable(row(2, 1, 3).map((at) => piece(at, 'straight')));
    const before = whole(t);
    expect(press(t, 'cottage', X)).toMatchObject({ did: 'answer', answer: 'wobble', at: X, changes: [] });
    expect(whole(t)).toBe(before);
    expect(t.steps).toHaveLength(0);
  });

  it('plain track on the square, Turn in hand: a quarter turn', () => {
    const t = openTable([piece(X, 'curve', 0)]);
    expect(press(t, 'turn', X)).toMatchObject({ did: 'turned', at: X, changes: [{ at: X, how: 'turned' }] });
    expect(t.board.tiles[X]).toEqual({ kind: 'curve', rot: 1 });
    expect(t.steps).toHaveLength(1);
  });

  it('plain track on the square, Rubber in hand: lifts it', () => {
    const t = openTable([piece(X, 'straight', 1), piece(sq(5, 1), 'chime')]);
    expect(press(t, 'rubber', X)).toMatchObject({ did: 'lifted', at: X, kind: 'straight', changes: [{ at: X, how: 'lifted' }] });
    expect(t.board.tiles[X]).toBeNull();
    expect(count(t)).toBe(1);
    expect(t.steps).toHaveLength(1);
  });

  it('a special piece on the square, Track in hand: its own answer', () => {
    const t = openTable([piece(10, 'switch', 0, 0), piece(12, 'chime'), piece(14, 'cottage'), piece(26, 'bridge'), piece(28, 'tunnel')]);
    const before = whole(t);
    expect(press(t, 'track', 10)).toMatchObject({ did: 'answer', answer: 'flip', at: 10, changes: [{ at: 10, how: 'flipped' }] });
    expect(t.board.tiles[10]).toEqual({ kind: 'switch', rot: 0, to: 1 });
    expect(press(t, 'track', 12)).toMatchObject({ did: 'answer', answer: 'ring', changes: [] });
    expect(press(t, 'track', 14)).toMatchObject({ did: 'answer', answer: 'door', changes: [] });
    expect(press(t, 'track', 26)).toMatchObject({ did: 'answer', answer: 'wobble', changes: [] });
    expect(press(t, 'track', 28)).toMatchObject({ did: 'answer', answer: 'wobble', changes: [] });
    // Track never takes a special piece's place.
    expect(look(t, [10, 12, 14, 26, 28])).toEqual(['switch0', 'chime0', 'cottage0', 'bridge0', 'tunnel0']);
    expect(press(t, 'track', 10)).toMatchObject({ did: 'answer', answer: 'flip' });
    expect(whole(t)).toBe(before);
    // Only the two flips changed anything.
    expect(t.steps.map((s) => s.kind)).toEqual(['flip', 'flip']);
  });

  it('a special piece on the square, a special piece in hand: the same kind gives its own answer, another kind takes its place (a cottage does not: the piece wobbles)', () => {
    const answers = { switch: 'flip', chime: 'ring', cottage: 'door', bridge: 'wobble', tunnel: 'wobble' } as const;
    for (const kind of specials) {
      const t = openTable([piece(X, kind, 0, kind === 'switch' ? 0 : undefined)]);
      expect(press(t, kind, X)).toMatchObject({ did: 'answer', answer: answers[kind], at: X });
      expect(t.board.tiles[X]!.kind).toBe(kind);
      expect(count(t)).toBe(1);
      for (const other of specials.filter((k) => k !== kind)) {
        const o = openTable([piece(X, kind, 0, kind === 'switch' ? 1 : undefined)]);
        const before = whole(o);
        if (other === 'cottage') {
          // Ruling R3: a cottage is laid only on an empty square. It must not flip a switch either.
          expect(press(o, other, X)).toMatchObject({ did: 'answer', answer: 'wobble', at: X, changes: [] });
          expect(whole(o)).toBe(before);
          expect(o.steps).toHaveLength(0);
          continue;
        }
        // A bridge in hand still takes a cottage's place.
        expect(press(o, other, X)).toMatchObject({ did: 'laid', at: X, kind: other, over: kind });
        expect(o.board.tiles[X]).toEqual(other === 'switch' ? { kind: other, rot: 0, to: 0 } : { kind: other, rot: 0 });
        expect(count(o)).toBe(1);
        expect(o.steps).toHaveLength(1);
      }
    }
  });

  it('a special piece on the square, Turn in hand: a quarter turn (a cottage: its own answer)', () => {
    const t = openTable([piece(10, 'switch', 0, 1), piece(12, 'chime'), piece(14, 'cottage'), piece(26, 'bridge'), piece(28, 'tunnel', 1)]);
    expect(press(t, 'turn', 10)).toMatchObject({ did: 'turned', at: 10 });
    // The switch keeps the way it is set.
    expect(t.board.tiles[10]).toEqual({ kind: 'switch', rot: 1, to: 1 });
    for (const at of [12, 26, 28]) expect(press(t, 'turn', at)).toMatchObject({ did: 'turned', at });
    expect(look(t, [12, 26, 28])).toEqual(['chime1', 'bridge1', 'tunnel0']);
    expect(press(t, 'turn', 14)).toMatchObject({ did: 'answer', answer: 'door', changes: [] });
    expect(t.board.tiles[14]).toEqual({ kind: 'cottage', rot: 0 });
    expect(t.byHand.has(14)).toBe(false);
    expect(t.steps).toHaveLength(4);
  });

  it('a special piece on the square, Rubber in hand: lifts it', () => {
    for (const kind of specials) {
      const t = openTable([piece(X, kind, 0, kind === 'switch' ? 1 : undefined)]);
      expect(press(t, 'rubber', X)).toMatchObject({ did: 'lifted', at: X, kind, changes: [{ at: X, how: 'lifted' }] });
      expect(count(t)).toBe(0);
      expect(t.steps).toHaveLength(1);
    }
  });

  /** The engine stands on the square: whatever lies under it, the press starts the train and changes nothing. */
  const standing = (hand: Hand) => {
    for (const under of [[], [piece(X, 'straight')], [piece(X, 'curve', 2)], [piece(X, 'switch', 0, 0)], [piece(X, 'chime')]]) {
      const t = openTable(under);
      const before = whole(t);
      expect(press(t, hand, X, { at: X, moving: false })).toMatchObject({ did: 'go', at: X, changes: [] });
      expect(whole(t)).toBe(before);
      expect(t.steps).toHaveLength(0);
    }
  };
  it('the engine, standing, Track in hand: the train goes', () => standing('track'));
  it('the engine, standing, a special piece in hand: the train goes', () => specials.forEach(standing));
  it('the engine, standing, Turn in hand: the train goes', () => standing('turn'));
  it('the engine, standing, Rubber in hand: the train goes', () => standing('rubber'));

  it('a press off the table does nothing and does not throw', () => {
    const t = openTable([piece(X, 'straight')]);
    const before = whole(t);
    for (const at of [-1, 40, 99, 2.5, Number.NaN]) for (const hand of hands) expect(press(t, hand, at)).toMatchObject({ did: 'off', changes: [] });
    expect(whole(t)).toBe(before);
    expect(t.steps).toHaveLength(0);
  });
});

describe('the square under a moving engine (ruling R11)', () => {
  const engine = { at: X, moving: true };

  it('wobbles under the Turn tool and under the Rubber, and nothing changes', () => {
    for (const under of [piece(X, 'straight'), piece(X, 'curve', 3), piece(X, 'switch', 0, 0), piece(X, 'bridge')]) {
      const t = openTable([under, piece(X + 1, 'straight')]);
      const before = whole(t);
      expect(press(t, 'turn', X, engine)).toMatchObject({ did: 'answer', answer: 'wobble', at: X, changes: [] });
      expect(press(t, 'rubber', X, engine)).toMatchObject({ did: 'answer', answer: 'wobble', at: X, changes: [] });
      expect(whole(t)).toBe(before);
      expect(t.steps).toHaveLength(0);
    }
  });

  it('refuses every other change to that square the same way (a special piece pressed onto it), but a switch there may be flipped (ruling R22)', () => {
    const t = openTable([piece(X, 'straight'), piece(X + 1, 'straight')]);
    const before = whole(t);
    for (const kind of specials) expect(press(t, kind, X, engine)).toMatchObject({ did: 'answer', answer: 'wobble', changes: [] });
    expect(whole(t)).toBe(before);
    // A flip changes no rail the engine is on: the ride rules allow it, and so do these.
    const s = openTable([piece(X, 'switch', 0, 0), piece(X + 1, 'straight')]);
    expect(press(s, 'track', X, engine)).toMatchObject({ did: 'answer', answer: 'flip', changes: [{ at: X, how: 'flipped' }] });
    expect(s.board.tiles[X]).toEqual({ kind: 'switch', rot: 0, to: 1 });
    expect(press(s, 'switch', X, engine)).toMatchObject({ did: 'answer', answer: 'flip' });
    expect(s.board.tiles[X]).toEqual({ kind: 'switch', rot: 0, to: 0 });
    // But it is not turned, lifted or replaced, and a cottage in hand still only wobbles it.
    for (const hand of ['turn', 'rubber', 'bridge', 'chime', 'cottage'] as const) expect(press(s, hand, X, engine)).toMatchObject({ did: 'answer', answer: 'wobble', changes: [] });
    expect(s.board.tiles[X]).toEqual({ kind: 'switch', rot: 0, to: 0 });
    // An answer that changes nothing is still given: a chime under the engine rings.
    const c = openTable([piece(X, 'chime')]);
    expect(press(c, 'track', X, engine)).toMatchObject({ did: 'answer', answer: 'ring' });
    // Nothing is laid there either, should the screen ever say the engine is on an empty square.
    const e = openTable();
    for (const hand of ['track', ...specials] as const) expect(press(e, hand, X, engine)).toMatchObject({ did: 'answer', answer: 'wobble', changes: [] });
    expect(layPath(e, [X - 1, X, X + 1], undefined, engine).laid).toEqual([X - 1, X + 1]);
    expect(e.board.tiles[X]).toBeNull();
  });

  it('is not a button: every other square acts as the table says, and the square acts again once the engine has passed', () => {
    const t = openTable([piece(X, 'switch', 0, 0), piece(X + 1, 'straight')]);
    expect(press(t, 'track', sq(6, 4), engine)).toMatchObject({ did: 'laid' });
    expect(press(t, 'rubber', X + 1, engine)).toMatchObject({ did: 'lifted' });
    expect(press(t, 'track', X, { at: X + 1, moving: true })).toMatchObject({ did: 'answer', answer: 'flip' });
    expect(press(t, 'turn', X, { at: X + 1, moving: true })).toMatchObject({ did: 'turned' });
    expect(press(t, 'rubber', X, { at: sq(6, 4), moving: true })).toMatchObject({ did: 'lifted', kind: 'switch' });
  });

  it('no piece beside it bends or turns the piece under the engine, by a tap or by a drawn line', () => {
    // The engine is on the end of her line; track tapped below that end would bend it.
    const t = openTable(row(1, 1, 3).map((at) => piece(at, 'straight')));
    const end = sq(3, 1);
    press(t, 'track', sq(3, 2), { at: end, moving: true });
    expect(t.board.tiles[end]).toEqual({ kind: 'straight', rot: 0 });
    // And the new piece does not count on it: it lies as a lone piece lies.
    expect(t.board.tiles[sq(3, 2)]).toEqual({ kind: 'straight', rot: 0 });
    // A line drawn onto it, and off it sideways, leaves it too.
    const o = openTable(row(1, 1, 3).map((at) => piece(at, 'straight')));
    layPath(o, [sq(3, 3), sq(3, 2), end, sq(3, 0)], undefined, { at: end, moving: true });
    expect(o.board.tiles[end]).toEqual({ kind: 'straight', rot: 0 });
    // Without the engine the same line bends the end to meet it.
    const free = openTable(row(1, 1, 3).map((at) => piece(at, 'straight')));
    layPath(free, [sq(3, 3), sq(3, 2), end]);
    expect(free.board.tiles[end]).toEqual({ kind: 'curve', rot: 2 });
  });
});

describe('own answers (AC2)', () => {
  it('a switch flips each time, there and back, and each flip is hers to undo', () => {
    const t = openTable([piece(X, 'switch', 2, 0)]);
    press(t, 'track', X);
    expect(t.board.tiles[X]).toEqual({ kind: 'switch', rot: 2, to: 1 });
    press(t, 'switch', X);
    expect(t.board.tiles[X]).toEqual({ kind: 'switch', rot: 2, to: 0 });
    expect(undo(t)).toMatchObject({ kind: 'flip' });
    expect(t.board.tiles[X]).toEqual({ kind: 'switch', rot: 2, to: 1 });
  });

  it('a chime rings, a cottage opens its door, a bridge and a tunnel wobble, and none of them changes', () => {
    const t = openTable([piece(12, 'chime', 1), piece(14, 'cottage'), piece(26, 'bridge'), piece(28, 'tunnel', 1)]);
    const before = whole(t);
    expect([12, 14, 26, 28].map((at) => press(t, 'track', at).answer)).toEqual(['ring', 'door', 'wobble', 'wobble']);
    expect(whole(t)).toBe(before);
    expect(t.steps).toHaveLength(0);
  });

  it('a cottage in hand never cuts her line, on plain track or on a special piece in it; any other special piece joins the line in its place', () => {
    const line = () => {
      const t = openTable();
      taps(t, row(2, 1, 5));
      return t;
    };
    const t = line();
    press(t, 'cottage', sq(3, 2));
    expect(journey(t.board)!.path).toEqual(row(2, 1, 5));
    for (const kind of ['switch', 'bridge', 'tunnel', 'chime'] as const) {
      const o = line();
      press(o, kind, sq(3, 2));
      expect(o.board.tiles[sq(3, 2)]!.kind).toBe(kind);
      expect(journey(o.board)!.path).toEqual(row(2, 1, 5));
      // And the cottage does not take that piece's place (ruling R3).
      expect(press(o, 'cottage', sq(3, 2))).toMatchObject({ did: 'answer', answer: 'wobble' });
      expect(o.board.tiles[sq(3, 2)]!.kind).toBe(kind);
      expect(journey(o.board)!.path).toEqual(row(2, 1, 5));
    }
  });
});

describe('the game gives track its shape (AC3, ruling R2)', () => {
  it('a tapped row is a line, at the table\'s edges too, and from either end', () => {
    for (const y of [0, 2, 4]) {
      const t = openTable();
      for (const at of row(y)) expect(press(t, 'track', at).did).toBe('laid');
      expect(look(t, row(y))).toEqual(Array(8).fill('straight0'));
      expect(looseEnds(t.board)).toBe(2);
      expect(journey(t.board)).toEqual({ path: row(y), loop: false });
    }
    const back = openTable();
    taps(back, row(1).reverse());
    expect(look(back, row(1))).toEqual(Array(8).fill('straight0'));
  });

  it('a tapped column stands as a line', () => {
    const t = openTable();
    taps(t, column(5));
    expect(look(t, column(5))).toEqual(Array(5).fill('straight1'));
    expect(journey(t.board)!.path).toEqual(column(5));
  });

  it('a tapped corner is a curve: track laid between two pieces at a right angle joins both', () => {
    const t = openTable();
    press(t, 'track', sq(1, 2));
    press(t, 'track', sq(2, 3));
    // The corner square, with her line on its left and a loose piece below.
    expect(press(t, 'track', sq(2, 2))).toMatchObject({ did: 'laid', kind: 'curve' });
    expect(look(t, [sq(1, 2), sq(2, 2), sq(2, 3)])).toEqual(['straight0', 'curve2', 'straight1']);
    expect(journey(t.board)!.path).toEqual([sq(1, 2), sq(2, 2), sq(2, 3)]);
    expect(looseEnds(t.board)).toBe(2);
    // Between two real ends at a right angle as well.
    const o = openTable([piece(sq(1, 2), 'straight', 0), piece(sq(2, 1), 'straight', 1)]);
    press(o, 'track', sq(2, 2));
    expect(o.board.tiles[sq(2, 2)]).toEqual({ kind: 'curve', rot: 3 });
    expect(joins(o.board, sq(2, 2))).toBe(2);
  });

  it('along, then down: the end of her line bends to meet the piece laid beside it', () => {
    const t = openTable();
    taps(t, [...row(1, 1, 3), sq(3, 2), sq(3, 3)]);
    expect(picture(t)).toEqual([
      '········',
      '·──┐····',
      '···│····',
      '···│····',
      '········',
    ]);
    expect(journey(t.board)!.path).toEqual([...row(1, 1, 3), sq(3, 2), sq(3, 3)]);
    // The smallest corner: two along, one down.
    const small = openTable();
    const pressed = press(small, 'track', sq(4, 1));
    press(small, 'track', sq(5, 1));
    expect(pressed.changes).toHaveLength(1);
    expect(hows(press(small, 'track', sq(5, 2)))).toEqual([`${sq(5, 1)}:bent`, `${sq(5, 2)}:laid`]);
    expect(bits(small.board)).toEqual([3]);
    // Undo takes the bend back with the piece.
    undo(small);
    expect(look(small, [sq(4, 1), sq(5, 1), sq(5, 2)])).toEqual(['straight0', 'straight0', '-']);
  });

  it('an end keeps its one join when it bends, and a curve may bend to another curve', () => {
    // A line that comes down and ends in a curve pointing right; track laid on its left.
    const t = openTable([piece(sq(3, 0), 'straight', 1), piece(sq(3, 1), 'curve', 0)]);
    expect(joins(t.board, sq(3, 1))).toBe(1);
    press(t, 'track', sq(2, 1));
    expect(t.board.tiles[sq(3, 1)]).toEqual({ kind: 'curve', rot: 3 });
    expect(journey(t.board)!.path).toEqual([sq(3, 0), sq(3, 1), sq(2, 1)]);
    // And a curve may bend to a straight: track laid below it.
    const o = openTable([piece(sq(3, 0), 'straight', 1), piece(sq(3, 1), 'curve', 0)]);
    press(o, 'track', sq(3, 2));
    expect(o.board.tiles[sq(3, 1)]).toEqual({ kind: 'straight', rot: 1 });
    expect(bits(o.board)).toEqual([3]);
  });

  it('a piece with two joins is never changed', () => {
    const t = openTable();
    taps(t, row(1, 1, 5));
    const before = look(t, row(1, 2, 4));
    // Above and below the middle of her line, with track and with every special piece.
    taps(t, [sq(3, 0), sq(3, 2)]);
    for (const kind of specials) press(t, kind, sq(2, 0));
    for (const kind of specials) press(t, kind, sq(4, 2));
    expect(look(t, row(1, 2, 4))).toEqual(before);
    expect(journey(t.board)!.path).toEqual(row(1, 1, 5));
    // And when the new piece points straight at it: a lone piece above pulls the new piece upright, so its
    // other end points down at the middle of her line. The line's piece has two joins and stays.
    for (const hand of ['track', 'bridge', 'tunnel', 'chime'] as const) {
      const o = openTable([piece(sq(3, 0), 'straight', 0), ...row(2, 1, 5).map((at) => piece(at, 'straight'))]);
      press(o, hand, sq(3, 1));
      expect(edges(o.board.tiles[sq(3, 1)]!).slice().sort()).toEqual(['n', 's']);
      expect(joined(o.board, sq(3, 1), 'n')).toBe(true);
      expect(look(o, row(2, 1, 5))).toEqual(Array(5).fill('straight0'));
      expect(bits(o.board)).toEqual([5, 2]);
    }
    // The same from the side of a column, by a line drawn up to it and lifted.
    const c = openTable(column(4, 0, 4).map((at) => piece(at, 'straight', 1)));
    slide(c, row(2, 1, 3));
    expect(look(c, column(4))).toEqual(Array(5).fill('straight1'));
    expect(bits(c.board)).toEqual([5, 3]);
  });

  it('special pieces never bend, and a piece she turned by hand does not bend', () => {
    // Her line ends in a bridge; track laid below the bridge lies alone.
    const t = openTable([piece(sq(1, 1), 'straight'), piece(sq(2, 1), 'bridge')]);
    press(t, 'track', sq(2, 2));
    expect(look(t, [sq(2, 1), sq(2, 2)])).toEqual(['bridge0', 'straight0']);
    expect(bits(t.board)).toEqual([2, 1]);
    // Her line ends in a piece she turned twice (it lies as it did, but it is hers).
    const o = openTable();
    taps(o, row(1, 1, 2));
    press(o, 'turn', sq(2, 1));
    press(o, 'turn', sq(2, 1));
    press(o, 'track', sq(2, 2));
    expect(look(o, [sq(2, 1), sq(2, 2)])).toEqual(['straight0', 'straight0']);
    expect(bits(o.board)).toEqual([2, 1]);
  });

  it('a special piece laid beside the end of a line is met by it too', () => {
    for (const kind of ['bridge', 'tunnel', 'chime', 'switch'] as const) {
      const t = openTable();
      taps(t, row(1, 1, 3));
      press(t, kind, sq(3, 2));
      expect(t.board.tiles[sq(3, 1)]).toEqual({ kind: 'curve', rot: 2 });
      expect(bits(t.board)).toEqual([4]);
    }
  });

  it('two bends in one press: the last tap of a ring sits between two ends and both bend', () => {
    const t = openTable();
    const squares = round(4, 1, 3, 3);
    taps(t, squares.slice(0, 7));
    const last = press(t, 'track', squares[7]);
    expect(hows(last)).toEqual([`${sq(4, 1)}:bent`, `${sq(4, 2)}:laid`, `${sq(4, 3)}:bent`]);
    expect(picture(t)).toEqual([
      '········',
      '····┌─┐·',
      '····│·│·',
      '····└─┘·',
      '········',
    ]);
    expect(ring(t.board, 8)).toBe(true);
  });

  it('a second row tapped under a first hooks on at both ends: a ring of sixteen', () => {
    const t = openTable();
    taps(t, [...row(0), ...row(1)]);
    expect(picture(t).slice(0, 2)).toEqual(['┌──────┐', '└──────┘']);
    expect(ring(t.board, 16)).toBe(true);
  });

  it('rows tapped in the order 5, 1, 2, 3, then 4: the last row lies between two separate lines and makes them one track (ruling R24)', () => {
    const t = openTable();
    taps(t, [...row(4), ...row(0), ...row(1), ...row(2).reverse()]);
    // Rows 1 and 2 are a ring of sixteen; row 3 and row 5 are two separate lines.
    expect(bits(t.board)).toEqual([16, 8, 8]);
    taps(t, row(3));
    // The first piece of row 4 stands upright and joins the ends of rows 3 and 5 (two bends, R2). With
    // two joins it is never changed, so the row's second piece cannot join it; the rest of the row
    // lies as a line and hooks on to row 5 at its far end. Left as it is: the taps do not say whether
    // she meant a row or the link between two rows, and this way all three rows are one track.
    expect(picture(t)).toEqual([
      '┌──────┐',
      '└──────┘',
      '┌───────',
      '│──────┐',
      '└──────┘',
    ]);
    expect(joined(t.board, sq(0, 3), 'e')).toBe(false);
    expect(row(3).map((at) => joins(t.board, at))).toEqual([2, 1, 2, 2, 2, 2, 2, 2]);
    // One track of twenty-four: row 3, down the upright piece, along row 5, up at its far end and back along row 4.
    expect(together(t.board, [...row(2), ...row(3), ...row(4)])).toBe(true);
    expect(bits(t.board)).toEqual([24, 16]);
    // The other way of settling it was tried and dropped: a first piece that joins only one of the two
    // ends keeps this row whole but leaves a ring tapped in scrambled order open (138 of 200 closed; the
    // test "prints how a ring tapped in scrambled order..." below still asks for 200 of 200).
  });

  it('a stray tap below the end of a row bends that end, the row then stops there, and Undo takes it back', () => {
    const t = openTable();
    taps(t, row(1, 0, 3));
    press(t, 'track', sq(3, 2));
    press(t, 'track', sq(4, 1));
    expect(picture(t).slice(1, 3)).toEqual(['───┐─···', '···│····']);
    undo(t);
    undo(t);
    press(t, 'track', sq(4, 1));
    expect(journey(t.board)!.path).toEqual(row(1, 0, 4));
  });

  it('a real join first, then an end that can bend, then a loose neighbour', () => {
    // Real before bend: an end already points at the square from the left; ends that could bend lie above and below.
    const real = openTable([
      piece(sq(1, 2), 'straight'), piece(sq(2, 2), 'straight'),
      piece(sq(3, 0), 'straight', 1), piece(sq(3, 1), 'curve', 3), piece(sq(2, 1), 'cottage'),
      piece(sq(3, 3), 'curve', 2), piece(sq(2, 3), 'straight'),
    ]);
    expect([sq(3, 1), sq(3, 3)].map((at) => joins(real.board, at))).toEqual([1, 1]);
    press(real, 'track', sq(3, 2));
    // An upright piece would have bent both; the piece keeps the real join and bends one.
    expect(joined(real.board, sq(3, 2), 'w')).toBe(true);
    expect(joins(real.board, sq(3, 2))).toBe(2);
    // A bridge there cannot do both. It lies flat on the real join and bends neither end.
    undo(real);
    press(real, 'bridge', sq(3, 2));
    expect(look(real, [sq(3, 1), sq(3, 2), sq(3, 3)])).toEqual(['curve3', 'bridge0', 'curve2']);
    expect(joined(real.board, sq(3, 2), 'w')).toBe(true);
    // Bend before loose: an end that could bend lies above; loose pieces lie left and right.
    const bend = openTable([piece(sq(3, 0), 'straight', 1), piece(sq(3, 1), 'curve', 0), piece(sq(2, 2), 'straight', 1), piece(sq(4, 2), 'straight', 1)]);
    press(bend, 'track', sq(3, 2));
    // A flat piece would have met both loose pieces; the piece meets the end, which bends, and one loose piece.
    expect(joined(bend.board, sq(3, 2), 'n')).toBe(true);
    expect(bend.board.tiles[sq(3, 1)]).toEqual({ kind: 'straight', rot: 1 });
    expect(bits(bend.board)).toEqual([4, 1]);
    // A bridge there cannot do both. It stands upright to the end, which bends, and turns neither loose piece.
    undo(bend);
    press(bend, 'bridge', sq(3, 2));
    expect(look(bend, [sq(3, 1), sq(3, 2), sq(2, 2), sq(4, 2)])).toEqual(['straight1', 'bridge1', 'straight1', 'straight1']);
    expect(bits(bend.board)).toEqual([3, 1, 1]);
    // Ends that could bend above and below, loose pieces left and right: track stands upright and both ends bend.
    const two = openTable([
      piece(sq(3, 0), 'straight', 1), piece(sq(3, 1), 'curve', 0),
      piece(sq(3, 4), 'straight', 1), piece(sq(3, 3), 'curve', 1),
      piece(sq(2, 2), 'straight', 1), piece(sq(4, 2), 'straight', 1),
    ]);
    press(two, 'track', sq(3, 2));
    expect(look(two, column(3))).toEqual(Array(5).fill('straight1'));
    expect(bits(two.board)).toEqual([5, 1, 1]);
  });

  it('two line ends at a right angle beat one line end and a lone piece opposite it', () => {
    // A line ending left of the square and a line ending above it, both pointing at it; a lone upright piece on its right.
    const t = openTable([piece(sq(1, 2), 'straight'), piece(sq(2, 2), 'straight'), piece(sq(3, 0), 'straight', 1), piece(sq(3, 1), 'straight', 1), piece(sq(4, 2), 'straight', 1)]);
    press(t, 'track', sq(3, 2));
    expect(t.board.tiles[sq(3, 2)]).toEqual({ kind: 'curve', rot: 3 });
    expect(t.board.tiles[sq(4, 2)]).toEqual({ kind: 'straight', rot: 1 });
    expect(bits(t.board)).toEqual([5, 1]);
  });

  it('a real join beats a loose neighbour, and the other end then goes to a loose piece it can reach', () => {
    // Her line on 16, 17, 18, and lone pieces above and below the next square. An upright piece there
    // would meet both lone pieces and leave her line; the real join wins.
    const t = openTable();
    taps(t, [11, 27, 16, 17, 18]);
    press(t, 'track', 19);
    expect(joined(t.board, 19, 'w')).toBe(true);
    expect(journey(t.board)!.path.slice(0, 4)).toEqual([16, 17, 18, 19]);
    expect(look(t, [19, 27, 11])).toEqual(['curve2', 'straight1', 'straight0']);
    // A straight special piece there carries the line straight on and turns neither lone piece (first aid's case).
    for (const kind of ['bridge', 'tunnel', 'chime'] as const) {
      const b = openTable();
      taps(b, [11, 27, 16, 17, 18]);
      press(b, kind, 19);
      expect(journey(b.board)!.path).toEqual([16, 17, 18, 19]);
      expect(look(b, [11, 27])).toEqual(['straight0', 'straight0']);
    }
    // With no real join to make, the turn that meets the most loose pieces wins.
    const o = openTable();
    taps(o, [11, 27, 19]);
    expect(look(o, [11, 19, 27])).toEqual(['straight1', 'straight1', 'straight1']);
  });

  it('a loose piece beside it turns to meet it, and keeps its shape', () => {
    const t = openTable([piece(sq(2, 1), 'curve', 0)]);
    expect(hows(press(t, 'track', sq(2, 2)))).toEqual([`${sq(2, 1)}:turned`, `${sq(2, 2)}:laid`]);
    expect(t.board.tiles[sq(2, 2)]).toEqual({ kind: 'straight', rot: 1 });
    expect(t.board.tiles[sq(2, 1)]!.kind).toBe('curve');
    expect(edges(t.board.tiles[sq(2, 1)]!)).toContain('s');
    expect(looseEnds(t.board)).toBe(2);
    // A fence of upright pieces from an old save falls into line when track arrives at its end.
    const fence = openTable(row(2, 0, 3).map((at) => piece(at, 'straight', 1)));
    press(fence, 'track', sq(4, 2));
    expect(look(fence, row(2, 0, 4))).toEqual(Array(5).fill('straight0'));
  });

  it('where no line end could bend, the turn the game gives is first aid\'s fit for that shape', () => {
    let checked = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const rng = seededRng(seed);
      const t = anyTable(rng, 0.4);
      const at = t.board.tiles.findIndex((tile, i) => !tile && i >= Math.floor(rng() * 40));
      if (at < 0) continue;
      // Leave out tables where a neighbour is plain track with exactly one join: ruling R2 lets that one bend.
      const anEnd = dirs.some((d) => {
        const next = neighbour(t.board, at, d);
        const tile = next === undefined ? null : t.board.tiles[next];
        return !!tile && (tile.kind === 'straight' || tile.kind === 'curve') && joins(t.board, next!) === 1;
      });
      if (anEnd) continue;
      const was: Board = { ...t.board, tiles: t.board.tiles.map((c) => c && { ...c }) };
      press(t, 'track', at);
      const laid = t.board.tiles[at]!;
      expect(['straight', 'curve'], `seed ${seed}`).toContain(laid.kind);
      expect(laid.rot, `seed ${seed}`).toBe(fit(was, at, laid.kind));
      checked++;
    }
    expect(checked).toBeGreaterThan(100);
  });
});

describe('two presses beside one loose end: the order they are made in shows (story tt-05, the finger check\'s rule 14)', () => {
  // The table the check calls free-full (tools/table/train/starts.ts): a line of eight along row 2, whose
  // loose end is square 15. Squares 7 (above it) and 23 (below it) both touch that end, and the first of the
  // two to be laid takes it. So a screen that acts when the finger lands and one that acts on the lift
  // leave different tables here, and the check can tell them apart.
  const full = (): FreeTable =>
    openTable([piece(2, 'cottage'), ...row(1).map((at) => piece(at, 'straight')), piece(19, 'bridge', 1), piece(24, 'chime'), piece(25, 'switch', 0, 0), piece(26, 'tunnel'), piece(29, 'curve', 1), piece(30, 'curve', 2), piece(37, 'curve', 0), piece(38, 'curve', 3)]);
  const near = (t: FreeTable) => look(t, [7, 15, 23]);
  /** A tap: the press, and the lift that closes its line. */
  const tap = (t: FreeTable, at: number) => endPath(t, [at], press(t, 'track', at).step);

  it('7 then 23, and 23 then 7, are two different tables', () => {
    const [a, b] = [full(), full()];
    tap(a, 7);
    tap(a, 23);
    tap(b, 23);
    tap(b, 7);
    expect(near(a)).toEqual(['straight1', 'curve3', 'straight0']);
    expect(near(b)).toEqual(['straight0', 'curve2', 'straight1']);
  });

  it('a finger rests on 23, a second taps 7 and lifts, the first lifts: the same as 23 then 7', () => {
    const [rested, one] = [full(), full()];
    // The screen acts on landing: the resting finger's press is first, and its lift comes last.
    const rest = press(rested, 'track', 23);
    const second = press(rested, 'track', 7);
    endPath(rested, [7], second.step);
    endPath(rested, [23], rest.step);
    tap(one, 23);
    tap(one, 7);
    expect(tablePieces(rested)).toEqual(tablePieces(one));
    expect(near(rested)).toEqual(['straight0', 'curve2', 'straight1']);
  });
});

describe('a straight special piece laid on a curve (AC4)', () => {
  it('keeps the join that is a real join, not the loose neighbours', () => {
    // A curve joined to the piece above it; loose upright pieces left and right of it.
    const t = openTable([piece(sq(3, 1), 'straight', 1), piece(sq(3, 2), 'curve', 0), piece(sq(2, 2), 'straight', 1), piece(sq(4, 2), 'straight', 1)]);
    expect(joined(t.board, sq(3, 2), 'n')).toBe(true);
    expect(press(t, 'bridge', sq(3, 2))).toMatchObject({ did: 'laid', kind: 'bridge', over: 'curve' });
    expect(t.board.tiles[sq(3, 2)]).toEqual({ kind: 'bridge', rot: 1 });
    expect(joined(t.board, sq(3, 2), 'n')).toBe(true);
    expect(look(t, [sq(2, 2), sq(4, 2)])).toEqual(['straight1', 'straight1']);
  });

  it('and the neighbour left loose turns to meet it if it can', () => {
    // A curve joined to the piece on its right; a loose upright piece on its left.
    const t = openTable([piece(sq(3, 2), 'curve', 0), piece(sq(4, 2), 'straight', 0), piece(sq(2, 2), 'straight', 1)]);
    for (const kind of ['bridge', 'tunnel', 'chime'] as const) {
      const o = openTable(tablePieces(t));
      press(o, kind, sq(3, 2));
      expect(look(o, row(2, 2, 4))).toEqual(['straight0', `${kind}0`, 'straight0']);
      expect(journey(o.board)!.path).toEqual(row(2, 2, 4));
    }
    // A neighbour the new piece has no end for stays where it is: it cannot meet it.
    const corner = openTable([piece(sq(3, 1), 'straight', 1), piece(sq(3, 2), 'curve', 0), piece(sq(4, 2), 'straight', 0), piece(sq(5, 2), 'straight', 0)]);
    press(corner, 'bridge', sq(3, 2));
    expect(look(corner, [sq(3, 1), sq(3, 2), sq(4, 2)])).toEqual(['straight1', 'bridge0', 'straight0']);
  });
});

describe('a special piece that joins nothing', () => {
  it('lies the way the track it replaces lay', () => {
    for (const kind of ['bridge', 'tunnel', 'chime', 'switch'] as const) {
      const t = openTable([piece(X, 'straight', 1)]);
      press(t, kind, X);
      expect(t.board.tiles[X]!.rot).toBe(1);
    }
    // On an empty square it lies the way the rack shows it.
    const t = openTable();
    press(t, 'bridge', X);
    expect(t.board.tiles[X]!.rot).toBe(0);
  });
});

describe('the Turn tool and the marks of a hand turn (AC5)', () => {
  it('turns any piece with ends a quarter turn: two ways round for a straight piece, four for a curve and a switch', () => {
    const t = openTable([piece(1, 'straight'), piece(3, 'bridge'), piece(5, 'tunnel'), piece(7, 'chime'), piece(17, 'curve'), piece(19, 'switch', 0, 1)]);
    const turns = (at: number, n: number) => Array.from({ length: n }, () => {
      press(t, 'turn', at);
      return t.board.tiles[at]!.rot;
    });
    for (const at of [1, 3, 5, 7]) expect(turns(at, 3)).toEqual([1, 0, 1]);
    for (const at of [17, 19]) expect(turns(at, 5)).toEqual([1, 2, 3, 0, 1]);
    expect(t.board.tiles[19]!.to).toBe(1);
    // A turn is her own: the neighbours stay as they are.
    const o = openTable();
    taps(o, row(1, 1, 3));
    press(o, 'turn', sq(2, 1));
    expect(look(o, row(1, 1, 3))).toEqual(['straight0', 'straight1', 'straight0']);
  });

  it('a cottage gives its own answer and is not marked', () => {
    const t = openTable([piece(X, 'cottage')]);
    expect(press(t, 'turn', X)).toMatchObject({ did: 'answer', answer: 'door' });
    expect(t.byHand.size).toBe(0);
    expect(t.steps).toHaveLength(0);
  });

  const below = sq(2, 2), above = sq(2, 1);
  /** A lone piece she turned twice: it lies as it did, but it is marked as hers. */
  const turned = () => {
    const t = openTable();
    press(t, 'track', below);
    press(t, 'turn', below);
    press(t, 'turn', below);
    return t;
  };
  /** Track laid above a lone piece turns it upright to join, unless she turned it herself. */
  const meets = (t: FreeTable) => {
    press(t, 'track', above);
    return t.board.tiles[below]!.rot === 1 && joined(t.board, above, 's');
  };

  it('a piece turned by hand is left alone by the game for the rest of the visit', () => {
    const t = turned();
    expect(t.byHand.has(below)).toBe(true);
    expect(meets(t)).toBe(false);
    expect(look(t, [above, below])).toEqual(['straight0', 'straight0']);
    // Track laid beside it, and a line drawn past it, leave it too.
    const o = openTable();
    press(o, 'track', X);
    press(o, 'turn', X);
    press(o, 'track', X + 1);
    slide(o, [X - 2, X - 1, X, X + 1, X + 2]);
    expect(o.board.tiles[X]).toEqual({ kind: 'straight', rot: 1 });
    // It is still hers to turn again.
    press(o, 'turn', X);
    expect(o.board.tiles[X]).toEqual({ kind: 'straight', rot: 0 });
  });

  it('the mark goes when the piece is lifted, replaced or swept', () => {
    const lifted = turned();
    press(lifted, 'rubber', below);
    expect(lifted.byHand.size).toBe(0);
    press(lifted, 'track', below);
    expect(meets(lifted)).toBe(true);

    const replaced = turned();
    press(replaced, 'bridge', below);
    expect(replaced.byHand.size).toBe(0);
    expect(meets(replaced)).toBe(true);

    const swept = turned();
    sweep(swept);
    expect(swept.byHand.size).toBe(0);
    press(swept, 'track', below);
    expect(meets(swept)).toBe(true);

    const rubbed = turned();
    rubPath(rubbed, [below - 1, below, below + 1]);
    expect(rubbed.byHand.size).toBe(0);
  });

  it('and the mark comes back if that is undone', () => {
    const lifted = turned();
    press(lifted, 'rubber', below);
    undo(lifted);
    expect(lifted.byHand.has(below)).toBe(true);
    expect(meets(lifted)).toBe(false);

    const replaced = turned();
    press(replaced, 'chime', below);
    undo(replaced);
    expect(replaced.board.tiles[below]).toEqual({ kind: 'straight', rot: 0 });
    expect(meets(replaced)).toBe(false);

    const swept = turned();
    sweep(swept);
    undo(swept);
    expect(meets(swept)).toBe(false);

    const rubbed = turned();
    rubPath(rubbed, [below - 1, below, below + 1]);
    undo(rubbed);
    expect(meets(rubbed)).toBe(false);
  });

  it('undoing the turn itself takes the mark away again', () => {
    const t = openTable();
    press(t, 'track', below);
    press(t, 'turn', below);
    expect(undo(t)).toMatchObject({ kind: 'turn' });
    expect(t.board.tiles[below]).toEqual({ kind: 'straight', rot: 0 });
    expect(t.byHand.size).toBe(0);
    expect(meets(t)).toBe(true);
  });

  it('the mark is for the visit only: the table opens again with every lone piece free', () => {
    const saved = tablePieces(turned());
    expect(saved).toEqual([{ at: below, kind: 'straight', rot: 0 }]);
    expect(meets(openTable(saved))).toBe(true);
  });
});

describe('a drawn line: laying along a finger\'s path (AC6, ruling R15)', () => {
  const bend = [sq(1, 1), sq(2, 1), sq(3, 1), sq(3, 2), sq(3, 3), sq(2, 3)];

  it('layPath lays track on each empty square of a path, joined along the path', () => {
    const t = openTable();
    const drawn = layPath(t, bend);
    expect(drawn.laid).toEqual(bend);
    expect(picture(t)).toEqual([
      '········',
      '·──┐····',
      '···│····',
      '··─┘····',
      '········',
    ]);
    expect(journey(t.board)).toEqual({ path: bend, loop: false });
    // Round a small block and back to the start: a ring.
    const loop = openTable();
    layPath(loop, [0, 1, 9, 8, 0]);
    expect(ring(loop.board, 4)).toBe(true);
  });

  it('the first square of a path is laid as a press lays it: one square given to layPath is a tap', () => {
    let differ = 0, tried = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const rng = seededRng(seed);
      const a = anyTable(rng);
      const b = openTable(tablePieces(a));
      const at = a.board.tiles.findIndex((tile, i) => !tile && i >= Math.floor(rng() * 40));
      if (at < 0) continue;
      tried++;
      press(a, 'track', at);
      layPath(b, [at]);
      if (whole(a) !== whole(b)) differ++;
    }
    expect(tried).toBeGreaterThan(300);
    expect(differ).toBe(0);
    // A lone flat piece and the square below it: by a tap and by a one-square line, both stand up and join.
    const t = openTable([piece(sq(3, 1), 'straight')]);
    layPath(t, [sq(3, 2)]);
    expect(look(t, [sq(3, 1), sq(3, 2)])).toEqual(['straight1', 'straight1']);
  });

  it('the same path gives the same table in one call or square by square, with the lift', () => {
    let differ = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const rng = seededRng(seed);
      const a = anyTable(rng, seed % 4 ? 0.25 : 0);
      const b = openTable(tablePieces(a));
      const c = openTable(tablePieces(a));
      const path = [Math.floor(rng() * 40)];
      for (let n = 2 + Math.floor(rng() * 14); n > 0; n--) path.push(neighbour(a.board, path.at(-1)!, dirs[Math.floor(rng() * 4)]) ?? path.at(-1)!);
      endPath(a, path);
      slide(b, path);
      // And with the landing as a press, when the landing square is empty.
      let step = c.board.tiles[path[0]] ? undefined : press(c, 'track', path[0]).step;
      for (let n = 2; n <= path.length; n++) step = layPath(c, path.slice(0, n), step).step ?? step;
      endPath(c, path, step);
      if (whole(a) !== whole(b) || whole(a) !== whole(c)) differ++;
      if (a.steps.length > 1 || b.steps.length > 1 || c.steps.length > 1) differ++;
    }
    expect(differ).toBe(0);
  });

  it('a one-square stretch lies along the finger\'s way even where it cannot join', () => {
    // Two tapped rows; a line drawn straight down across both. The squares between and below stand upright.
    // The first square is the landing piece: it lies as a tap lays it, and does not turn toward the row,
    // which can take no line (ruling R19).
    const t = openTable();
    taps(t, [...row(1), ...row(3)]);
    slide(t, column(4));
    expect(picture(t)).toEqual([
      '····─···',
      '────────',
      '····│···',
      '────────',
      '····│···',
    ]);
    // Begun on the row itself, every square of the line stands upright.
    const on = openTable();
    taps(on, [...row(1), ...row(3)]);
    slide(on, column(4, 1, 4));
    expect(picture(on).slice(2, 5)).toEqual(['····│···', '────────', '····│···']);
    // Round a corner between two pieces it cannot join: in by the side it came, out by the side it goes.
    const o = openTable([piece(sq(3, 1), 'cottage'), piece(sq(5, 2), 'cottage')]);
    slide(o, [sq(3, 1), sq(3, 2), sq(4, 2), sq(4, 3), sq(4, 4)]);
    expect(picture(o).slice(1, 5)).toEqual(['···⌂····', '···└┐⌂··', '····│···', '····│···']);
  });

  it('a ring drawn from a piece it cannot join still closes', () => {
    // A tapped column; she lands on its middle piece and draws a ring beside it, back to the first square of the ring.
    const path = [sq(1, 2), sq(2, 2), sq(3, 2), sq(3, 3), sq(2, 3), sq(2, 2)];
    const t = openTable();
    taps(t, column(1, 1, 3));
    slide(t, path);
    expect(picture(t)).toEqual([
      '········',
      '·│······',
      '·│┌┐····',
      '·│└┘····',
      '········',
    ]);
    expect(bits(t.board)).toEqual([4, 3]);
    // The same landing on a cottage.
    const o = openTable([piece(sq(1, 2), 'cottage')]);
    slide(o, path);
    expect(picture(o).slice(2, 4)).toEqual(['·⌂┌┐····', '··└┘····']);
    expect(ring(o.board, 4)).toBe(true);
  });

  it('a piece with two joins, a piece she turned by hand and a cottage on the path are unchanged, and the line breaks there', () => {
    // On row 1: a cottage, a piece she turned upright, and one of an upright joined trio.
    const t = openTable([piece(sq(2, 1), 'cottage'), piece(sq(3, 1), 'straight', 0), ...column(5, 0, 2).map((at) => piece(at, 'straight', 1))]);
    press(t, 'turn', sq(3, 1));
    const held = [sq(2, 1), sq(3, 1), ...column(5, 0, 2)];
    const before = JSON.stringify(held.map((at) => t.board.tiles[at]));
    const drawn = layPath(t, row(1));
    endPath(t, row(1), drawn.step);
    expect(JSON.stringify(held.map((at) => t.board.tiles[at]))).toBe(before);
    expect(drawn.laid).toEqual([sq(0, 1), sq(1, 1), sq(4, 1), sq(6, 1), sq(7, 1)]);
    expect(picture(t).slice(0, 3)).toEqual(['·····│··', '──⌂│─│──', '·····│··']);
    expect(t.byHand.has(sq(3, 1))).toBe(true);
    expect(bits(t.board)).toEqual([3, 2, 2, 1, 1]);
  });

  it('a piece on the path with an end already facing the line is joined as it lies', () => {
    // A joined pair lying along the path, a hand-turned piece lying along it, and a switch.
    const t = openTable([piece(sq(2, 2), 'straight'), piece(sq(3, 2), 'straight'), piece(sq(5, 2), 'switch', 0, 1)]);
    press(t, 'track', sq(7, 4));
    const before = whole(t);
    slide(t, row(2));
    expect(bits(t.board)).toEqual([8, 1]);
    expect(look(t, [sq(2, 2), sq(3, 2), sq(5, 2)])).toEqual(['straight0', 'straight0', 'switch0']);
    undo(t);
    expect(whole(t)).toBe(before);
  });

  it('a loose plain piece on the path is re-shaped to carry the line; it is still her piece', () => {
    // A loose curve in the middle of a row, and a loose upright piece at a corner of the path.
    const t = openTable([piece(sq(3, 1), 'curve', 2), piece(sq(5, 1), 'straight', 0)]);
    const drawn = layPath(t, [...row(1, 1, 5), sq(5, 2), sq(5, 3)]);
    expect(picture(t).slice(1, 4)).toEqual(['·────┐··', '·····│··', '·····│··']);
    expect(drawn.laid).toEqual([sq(1, 1), sq(2, 1), sq(4, 1), sq(5, 2), sq(5, 3)]);
    expect(hows(drawn)).toContain(`${sq(3, 1)}:bent`);
    expect(hows(drawn)).toContain(`${sq(5, 1)}:bent`);
    expect(bits(t.board)).toEqual([7]);
  });

  it('a loose special piece on the path is turned to meet the line, not re-shaped', () => {
    for (const kind of ['bridge', 'tunnel', 'chime', 'switch'] as const) {
      const t = openTable([piece(sq(3, 2), kind, 1)]);
      const drawn = layPath(t, row(2, 1, 5));
      expect(t.board.tiles[sq(3, 2)]!.kind).toBe(kind);
      expect(hows(drawn)).toContain(`${sq(3, 2)}:turned`);
      expect(journey(t.board)!.path).toEqual(row(2, 1, 5));
    }
    // A special piece that already joins something is not turned: the line breaks there.
    const t = openTable([piece(sq(3, 1), 'straight', 1), piece(sq(3, 2), 'bridge', 1)]);
    slide(t, row(2, 1, 5));
    expect(t.board.tiles[sq(3, 2)]).toEqual({ kind: 'bridge', rot: 1 });
    expect(bits(t.board)).toEqual([2, 2, 2]);
  });

  it('a finger that lands on the end of her line and slides on carries the line on, straight or round a corner', () => {
    const line = () => {
      const t = openTable();
      taps(t, row(2, 0, 2));
      // The landing is a press on plain track: a wobble.
      expect(press(t, 'track', sq(2, 2)).did).toBe('answer');
      return t;
    };
    const straight = line();
    slide(straight, row(2, 2, 5));
    expect(journey(straight.board)).toEqual({ path: row(2, 0, 5), loop: false });
    // Down from the end: the end bends.
    const down = line();
    slide(down, [sq(2, 2), sq(2, 3), sq(2, 4)]);
    expect(picture(down).slice(2, 5)).toEqual(['──┐·····', '··│·····', '··│·····']);
    expect(bits(down.board)).toEqual([5]);
    // Up from the end.
    const up = line();
    slide(up, [sq(2, 2), sq(2, 1), sq(2, 0)]);
    expect(bits(up.board)).toEqual([5]);
    // A line drawn up to the end of her line from the side bends it too.
    const into = line();
    slide(into, [sq(2, 4), sq(2, 3), sq(2, 2)]);
    expect(picture(into).slice(2, 5)).toEqual(['──┐·····', '··│·····', '··│·····']);
    // And once it has bent, it has two joins: the finger going on does not take it off her line.
    const on = line();
    slide(on, [sq(2, 4), sq(2, 3), sq(2, 2), sq(3, 2), sq(4, 2)]);
    expect(picture(on).slice(2, 5)).toEqual(['──┐──···', '··│·····', '··│·····']);
    expect(bits(on.board)).toEqual([5, 2]);
    // The end does not bend toward a square that cannot take the line: a cottage, a piece with two joins.
    const shut = openTable([...row(2, 0, 2), ...row(1, 1, 3)].map((at) => piece(at, 'straight')).concat(piece(sq(2, 3), 'cottage')));
    const before = whole(shut);
    slide(shut, [sq(2, 2), sq(2, 3)]);
    slide(shut, [sq(2, 2), sq(2, 1)]);
    expect(whole(shut)).toBe(before);
    // From the middle of her line nothing bends: that piece has two joins.
    const mid = line();
    slide(mid, [sq(1, 2), sq(1, 3), sq(1, 4)]);
    expect(look(mid, row(2, 0, 2))).toEqual(['straight0', 'straight0', 'straight0']);
    expect(bits(mid.board)).toEqual([3, 2]);
  });

  it('while the finger moves, pieces beside the path are not turned or bent', () => {
    // A lone upright piece straight ahead of a corner of the path, and the end of a line below another corner.
    const start = [piece(sq(4, 2), 'straight', 1), piece(sq(0, 3), 'straight'), piece(sq(1, 3), 'straight')];
    const path = [sq(1, 0), sq(1, 1), sq(1, 2), sq(2, 2), sq(3, 2), sq(3, 1), sq(3, 0)];
    const t = openTable(start);
    let step: UndoStep | undefined;
    for (let n = 1; n <= path.length; n++) {
      step = layPath(t, path.slice(0, n), step).step ?? step;
      // At every square: the pieces that lay there before are as they lay.
      expect(look(t, [sq(4, 2), sq(0, 3), sq(1, 3)])).toEqual(['straight1', 'straight0', 'straight0']);
    }
    expect(journey(t.board)!.path).toEqual(path);
    // The same finger lifted at the first corner: there the last piece does meet the end below it.
    const o = openTable(start);
    slide(o, path.slice(0, 3));
    expect(o.board.tiles[sq(1, 3)]).toEqual({ kind: 'curve', rot: 3 });
    expect(bits(o.board)).toEqual([5, 1]);
  });

  it('a piece of the line that she turns by hand with another finger stays as she turned it', () => {
    const t = openTable();
    const step = layPath(t, row(2, 0, 2)).step;
    press(t, 'turn', sq(2, 2));
    layPath(t, row(2, 0, 5), step);
    expect(picture(t)[2]).toBe('──│───··');
    expect(t.byHand.has(sq(2, 2))).toBe(true);
    expect(t.steps.map((s) => s.kind)).toEqual(['line', 'turn']);
    // Undo takes back her turn, then the line.
    undo(t);
    expect(picture(t)[2]).toBe('──────··');
    undo(t);
    expect(count(t)).toBe(0);
    // The line's last piece, turned by her other hand before the finger lifts: the lift leaves it as she set it.
    const o = openTable([piece(sq(3, 2), 'straight', 1)]);
    const line = layPath(o, row(2, 0, 2)).step;
    press(o, 'turn', sq(2, 2));
    expect(endPath(o, row(2, 0, 2), line).changes).toEqual([]);
    expect(picture(o)[2]).toBe('──││····');
  });

  it('a drawn line is one Undo step', () => {
    const t = openTable([piece(sq(6, 4), 'chime')]);
    const before = whole(t);
    const drawn = layPath(t, bend);
    expect(t.steps).toHaveLength(1);
    expect(drawn.step).toBe(t.steps[0]);
    expect(endPath(t, bend, drawn.step).step).toBe(t.steps[0]);
    expect(t.steps).toHaveLength(1);
    expect(undo(t)).toMatchObject({ kind: 'line' });
    expect(whole(t)).toBe(before);
    // A path that lays nothing is no step.
    layPath(t, [sq(6, 4)]);
    layPath(t, []);
    endPath(t, [sq(6, 4)]);
    expect(t.steps).toHaveLength(0);
  });

  it('the landing press and the slide that follows are one line and one step, laid square by square as the finger moves', () => {
    const atOnce = openTable();
    layPath(atOnce, bend);
    const t = openTable();
    let step: UndoStep | undefined = press(t, 'track', bend[0]).step;
    for (let n = 2; n <= bend.length; n++) {
      step = layPath(t, bend.slice(0, n), step).step ?? step;
      // At every moment the line so far is joined from end to end.
      expect(journey(t.board)!.path).toEqual(bend.slice(0, n));
    }
    expect(t.board.tiles).toEqual(atOnce.board.tiles);
    expect(t.steps).toHaveLength(1);
    expect(t.steps[0].kind).toBe('line');
    undo(t);
    expect(count(t)).toBe(0);
    // The piece the landing press laid lies flat. When the finger goes down from it, it stands up and carries the line.
    const down = openTable();
    let s: UndoStep | undefined = press(down, 'track', sq(1, 0)).step;
    expect(down.board.tiles[sq(1, 0)]).toEqual({ kind: 'straight', rot: 0 });
    for (let n = 2; n <= 3; n++) s = layPath(down, column(1, 0, 2).slice(0, n), s).step ?? s;
    expect(look(down, column(1, 0, 2))).toEqual(['straight1', 'straight1', 'straight1']);
    expect(journey(down.board)).toEqual({ path: column(1, 0, 2), loop: false });
    expect(down.steps).toHaveLength(1);
  });

  it('two fingers drawing at once keep their own lines, and Undo takes each back whole', () => {
    const t = openTable();
    const left = [sq(0, 0), sq(1, 0), sq(1, 1), sq(1, 2)];
    const right = [sq(6, 4), sq(5, 4), sq(5, 3), sq(5, 2)];
    let a: UndoStep | undefined, b: UndoStep | undefined;
    for (let n = 1; n <= 4; n++) {
      a = layPath(t, left.slice(0, n), a).step ?? a;
      b = layPath(t, right.slice(0, n), b).step ?? b;
    }
    expect(look(t, left)).toEqual(['straight0', 'curve2', 'straight1', 'straight1']);
    expect(look(t, right)).toEqual(['straight0', 'curve0', 'straight1', 'straight1']);
    expect(t.steps).toHaveLength(2);
    undo(t);
    expect(look(t, [...left, ...right])).toEqual(['straight0', 'curve2', 'straight1', 'straight1', '-', '-', '-', '-']);
    undo(t);
    expect(count(t)).toBe(0);
  });

  it('with two fingers down, undoing one finger\'s line does not bring back a piece the other finger laid', () => {
    const t = openTable();
    // Finger one starts a line at the top. Finger two lays a lone piece two squares below.
    const one = layPath(t, [sq(4, 0)]).step;
    press(t, 'track', sq(4, 2));
    // Finger one slides down onto it: the lone piece is re-shaped to carry the line.
    layPath(t, [sq(4, 0), sq(4, 1), sq(4, 2)], one);
    expect(look(t, column(4, 0, 2))).toEqual(['straight1', 'straight1', 'straight1']);
    expect(t.steps).toHaveLength(2);
    // Undo takes back finger two's piece, then finger one's line. Nothing is left.
    undo(t);
    expect(look(t, column(4, 0, 2))).toEqual(['straight1', 'straight1', '-']);
    undo(t);
    expect(count(t)).toBe(0);
  });

  it('only a line\'s own step is drawn into: a sweep keeps its name and its kept place, and a step that is gone starts a new one', () => {
    const t = openTable([piece(0, 'chime')]);
    const swept = sweep(t).step!;
    layPath(t, row(2, 0, 3), swept);
    expect(swept.kind).toBe('sweep');
    expect(t.steps.map((s) => s.kind)).toEqual(['sweep', 'line']);
    for (let at = 24; at < 40; at++) press(t, 'track', at);
    for (let at = 8; at < 13; at++) press(t, 'track', at);
    expect(t.steps[0]).toBe(swept);
    // Nor a turn, a flip, a lift or a special piece's press.
    const o = openTable([piece(sq(0, 0), 'switch', 0, 0), piece(sq(7, 0), 'straight')]);
    for (const into of [press(o, 'track', sq(0, 0)).step, press(o, 'turn', sq(7, 0)).step, press(o, 'rubber', sq(7, 0)).step, press(o, 'bridge', sq(7, 4)).step]) {
      const kind = into!.kind;
      const steps = o.steps.length;
      const drawn = layPath(o, [sq(3, 2), sq(4, 2)], into);
      expect(into!.kind).toBe(kind);
      expect(drawn.step).not.toBe(into);
      expect(o.steps).toHaveLength(steps + 1);
      undo(o);
    }
    // A path that parts from the one laid so far is laid from where they part, in the same step. What is laid stays.
    const other = openTable();
    const one = layPath(other, row(1, 0, 3)).step;
    expect(layPath(other, [sq(0, 1), sq(1, 1), sq(1, 2), sq(2, 2)], one)).toMatchObject({ laid: [sq(1, 2), sq(2, 2)], step: one });
    expect(picture(other).slice(1, 3)).toEqual(['────····', '·└─·····']);
    expect(layPath(other, row(3, 0, 2), one)).toMatchObject({ laid: row(3, 0, 2), step: one });
    expect(count(other)).toBe(9);
    expect(other.steps).toHaveLength(1);
    // A square rubbed out behind the finger is not laid again, whether the path carries on or parts.
    press(other, 'rubber', sq(1, 3));
    expect(layPath(other, [...row(3, 0, 2), sq(3, 3)], one).laid).toEqual([sq(3, 3)]);
    expect(layPath(other, [sq(0, 3), sq(1, 3), sq(1, 4)], one).laid).toEqual([sq(1, 4)]);
    expect(other.board.tiles[sq(1, 3)]).toBeNull();
    // A line whose finger has lifted: its step is closed, and the next line is a step of its own.
    const lifted = openTable();
    const done = endPath(lifted, row(1, 0, 2)).step;
    const next = layPath(lifted, row(1, 0, 4), done);
    expect(next.step).not.toBe(done);
    expect(next.laid).toEqual([sq(3, 1), sq(4, 1)]);
    expect(lifted.steps).toHaveLength(2);
    undo(lifted);
    expect(count(lifted)).toBe(3);
    // A line whose step was undone: the next call starts a new step.
    const u = openTable();
    const first = layPath(u, row(2, 0, 2)).step;
    undo(u);
    const again = layPath(u, row(2, 0, 3), first);
    expect(again.step).not.toBe(first);
    expect(again.laid).toEqual(row(2, 0, 3));
    expect(u.steps).toHaveLength(1);
  });

  it('a path with gaps, repeats or squares off the table does not throw; each stretch is laid on its own', () => {
    const t = openTable();
    const drawn = layPath(t, [sq(1, 1), sq(1, 1), sq(2, 1), sq(1, 1), -4, sq(6, 3), 77, sq(7, 4), sq(6, 3)]);
    expect(drawn.laid).toEqual([sq(1, 1), sq(2, 1), sq(6, 3), sq(7, 4)]);
    expect(joined(t.board, sq(1, 1), 'e')).toBe(true);
    expect(count(t)).toBe(4);
  });
});

describe('a tap that slips a square before it lifts: the landing piece (ruling R19)', () => {
  it('a tap that fills a gap in a row and slips up or down leaves the row whole', () => {
    const t = openTable();
    taps(t, [sq(0, 1), sq(1, 1), sq(3, 1), sq(4, 1)]);
    const land = slip(t, sq(2, 1), sq(2, 2));
    // The gap piece has two joins: it is unchanged, and the line breaks there. The slip leaves a lone piece below.
    expect(picture(t).slice(1, 3)).toEqual(['─────···', '··│·····']);
    expect(bits(t.board)).toEqual([5, 1]);
    // One step: Undo takes back the tap and its slip.
    expect(t.steps.at(-1)).toBe(land.step);
    undo(t);
    expect(picture(t).slice(1, 3)).toEqual(['──·──···', '········']);
    // Seeded: any row of three to seven with a gap inside it, slipping up and down. Never in two.
    const rng = seededRng(20261226);
    let rows = 0, broken = 0;
    for (let n = 0; n < 300; n++) {
      const y = Math.floor(rng() * 5), len = 3 + Math.floor(rng() * 5), x0 = Math.floor(rng() * (8 - len + 1)), gap = x0 + 1 + Math.floor(rng() * (len - 2));
      for (const d of ['n', 's'] as const) {
        const o = openTable();
        const squares = row(y, x0, x0 + len - 1);
        taps(o, squares.filter((at) => at !== sq(gap, y)));
        const to = neighbour(o.board, sq(gap, y), d);
        if (to === undefined) continue;
        slip(o, sq(gap, y), to);
        rows++;
        if (!together(o.board, squares) || look(o, squares).some((p) => p !== 'straight0')) broken++;
      }
    }
    expect(rows).toBeGreaterThan(400);
    expect(broken).toBe(0);
  });

  it('a ring\'s closing tap that slips one square, any way, leaves the ring closed', () => {
    const rng = seededRng(20261226);
    let tries = 0, open = 0;
    for (let n = 0; n < 400; n++) {
      const w = 2 + Math.floor(rng() * 3), h = 2 + Math.floor(rng() * 2);
      const x0 = Math.floor(rng() * (8 - w + 1)), y0 = Math.floor(rng() * (5 - h + 1));
      // A ring two squares high is left out here: tapped round, it does not always close (ruling R23).
      if ((w > 2 && h === 2) || (h > 2 && w === 2)) continue;
      const squares = round(x0, y0, w, h);
      const k = Math.floor(rng() * squares.length);
      const order = [...squares.slice(k), ...squares.slice(0, k)];
      const last = order.at(-1)!;
      for (const d of dirs) {
        const t = openTable();
        taps(t, order.slice(0, -1));
        const to = neighbour(t.board, last, d);
        if (to === undefined) continue;
        slip(t, last, to);
        tries++;
        if (!closed(t.board, squares)) open++;
      }
    }
    expect(tries).toBeGreaterThan(400);
    expect(open).toBe(0);
  });

  it('a slip toward a square that can take no line gives up nothing', () => {
    // A row with a gap and a cottage below the gap.
    const t = openTable([piece(sq(2, 2), 'cottage')]);
    taps(t, [sq(0, 1), sq(1, 1), sq(3, 1), sq(4, 1)]);
    press(t, 'track', sq(2, 1));
    const before = whole(t);
    const land = t.steps.at(-1);
    expect(layPath(t, [sq(2, 1), sq(2, 2)], land).changes).toEqual([]);
    expect(endPath(t, [sq(2, 1), sq(2, 2)], land).changes).toEqual([]);
    expect(whole(t)).toBe(before);
    // The new end of a row (one join) slipping toward a cottage, and toward the side of another line.
    const o = openTable([piece(sq(2, 2), 'cottage'), ...[...row(0, 1, 3), sq(0, 1), sq(1, 1)].map((at) => piece(at, 'straight'))]);
    for (const to of [sq(2, 2), sq(2, 0)]) {
      const p = copy(o);
      slip(p, sq(2, 1), to);
      expect(picture(p).slice(0, 3)).toEqual(['·───····', '───·····', '··⌂·····']);
    }
    // A landing piece that joins nothing is not turned toward it either: it lies as the tap laid it.
    const lone = openTable([piece(sq(2, 2), 'cottage')]);
    slip(lone, sq(2, 1), sq(2, 2));
    expect(picture(lone).slice(1, 3)).toEqual(['··─·····', '··⌂·····']);
    // And the same for a loose piece that lay there before.
    const old = openTable([piece(sq(2, 2), 'cottage'), piece(sq(2, 1), 'straight', 0)]);
    slide(old, [sq(2, 1), sq(2, 2)]);
    expect(picture(old).slice(1, 3)).toEqual(['··─·····', '··⌂·····']);
  });

  it('the landing piece follows the finger while it has fewer than two joins, by a shape that keeps the join it has', () => {
    // No join: it is laid flat and stands up to follow the finger down.
    const lone = openTable();
    slip(lone, sq(1, 1), sq(1, 2));
    expect(picture(lone).slice(1, 3)).toEqual(['·│······', '·│······']);
    expect(bits(lone.board)).toEqual([2]);
    // One join: it bends, keeping the join, and the line goes on from it.
    const end = openTable();
    taps(end, [sq(0, 1), sq(1, 1)]);
    let step: UndoStep | undefined = press(end, 'track', sq(2, 1)).step;
    for (const path of [[sq(2, 1), sq(2, 2)], [sq(2, 1), sq(2, 2), sq(2, 3)]]) step = layPath(end, path, step).step ?? step;
    expect(picture(end).slice(1, 4)).toEqual(['──┐·····', '··│·····', '··│·····']);
    expect(bits(end.board)).toEqual([5]);
    // Two joins: unchanged. A line that goes on from it starts on the next square.
    const two = openTable();
    taps(two, [sq(0, 1), sq(1, 1), sq(3, 1), sq(4, 1)]);
    step = press(two, 'track', sq(2, 1)).step;
    for (const path of [[sq(2, 1), sq(2, 2)], [sq(2, 1), sq(2, 2), sq(2, 3)], [sq(2, 1), sq(2, 2), sq(2, 3), sq(3, 3)]]) step = layPath(two, path, step).step ?? step;
    expect(picture(two).slice(1, 4)).toEqual(['─────···', '··│·····', '··└─····']);
    expect(bits(two.board)).toEqual([5, 3]);
    expect(two.steps).toHaveLength(5);
    // Two joins and already an end the way the finger goes: the line starts from it, joined.
    const along = openTable();
    taps(along, [sq(0, 1), sq(1, 1)]);
    press(along, 'track', sq(3, 1));
    slip(along, sq(2, 1), sq(3, 1));
    expect(picture(along)[1]).toBe('────····');
  });

  it('a piece in the middle of the line still follows the finger, though it has two joins', () => {
    // A line drawn along a row up to a piece that faces it; then the finger turns down.
    const t = openTable([piece(sq(3, 2), 'straight'), piece(sq(4, 2), 'straight')]);
    let step: UndoStep | undefined = press(t, 'track', sq(1, 2)).step;
    step = layPath(t, [sq(1, 2), sq(2, 2)], step).step ?? step;
    expect(joins(t.board, sq(2, 2))).toBe(2);
    step = layPath(t, [sq(1, 2), sq(2, 2), sq(2, 3)], step).step ?? step;
    endPath(t, [sq(1, 2), sq(2, 2), sq(2, 3)], step);
    expect(picture(t).slice(2, 4)).toEqual(['·─┐──···', '··│·····']);
    expect(bits(t.board)).toEqual([3, 2]);
  });
});

describe('the finger lifts: endPath (ruling R15)', () => {
  it('a line drawn toward a lone piece and lifted beside it joins it', () => {
    // Straight ahead of the last square.
    const ahead = openTable([piece(sq(5, 2), 'straight', 1)]);
    const drawn = layPath(ahead, row(2, 1, 4));
    expect(ahead.board.tiles[sq(5, 2)]).toEqual({ kind: 'straight', rot: 1 });
    expect(hows(endPath(ahead, row(2, 1, 4), drawn.step))).toEqual([`${sq(5, 2)}:turned`]);
    expect(journey(ahead.board)!.path).toEqual(row(2, 1, 5));
    // Beside the last square: the last piece becomes a curve to reach it.
    const beside = openTable([piece(sq(4, 3), 'straight', 0)]);
    slide(beside, row(2, 1, 4));
    expect(picture(beside).slice(2, 4)).toEqual(['·───┐···', '····│···']);
    expect(bits(beside.board)).toEqual([5]);
    // A lone piece behind where the line starts is met by the landing, as a tap meets it.
    const behind = openTable([piece(sq(0, 2), 'straight', 1)]);
    slide(behind, row(2, 1, 4));
    expect(journey(behind.board)!.path).toEqual(row(2, 0, 4));
  });

  it('a ring drawn to one square short of its start closes when the finger lifts', () => {
    for (const [wide, high] of [[3, 3], [2, 2], [4, 3]]) {
      const squares = round(3, 1, wide, high);
      const t = openTable();
      const drawn = layPath(t, squares);
      expect(looseEnds(t.board)).toBe(2);
      endPath(t, squares, drawn.step);
      expect(ring(t.board, squares.length)).toBe(true);
      expect(t.steps).toHaveLength(1);
    }
  });

  it('a second line drawn across the gap closes an open ring', () => {
    const t = openTable();
    // A ring four squares high with two squares of its left side missing.
    slide(t, [sq(2, 0), sq(3, 0), sq(4, 0), ...column(4, 1, 3), sq(3, 3), sq(2, 3)]);
    expect(looseEnds(t.board)).toBe(2);
    slide(t, [sq(2, 1), sq(2, 2)]);
    expect(picture(t).slice(0, 4)).toEqual(['··┌─┐···', '··│·│···', '··│·│···', '··└─┘···']);
    expect(ring(t.board, 10)).toBe(true);
    expect(t.steps.map((s) => s.kind)).toEqual(['line', 'line']);
  });

  it('keeps the join the line gave its last piece, and changes nothing when nothing is beside it (ruling R20)', () => {
    const t = openTable();
    const drawn = layPath(t, row(2, 1, 4));
    const before = whole(t);
    expect(endPath(t, row(2, 1, 4), drawn.step)).toMatchObject({ changes: [], ended: true });
    expect(whole(t)).toBe(before);
    // A line drawn up into a gap in a row. Lying flat it would join both halves of the row and let go of
    // its own line. It keeps its line and joins one half.
    const gap = openTable();
    taps(gap, [sq(0, 0), sq(1, 0), sq(3, 0), sq(4, 0)]);
    const up = column(2, 0, 3).reverse();
    let step: UndoStep | undefined = press(gap, 'track', up[0]).step;
    for (let n = 2; n <= up.length; n++) step = layPath(gap, up.slice(0, n), step).step ?? step;
    expect(picture(gap).slice(0, 2)).toEqual(['──│──···', '··│·····']);
    endPath(gap, up, step);
    expect(picture(gap).slice(0, 4)).toEqual(['──┌──···', '··│·····', '··│·····', '··│·····']);
    expect(joined(gap.board, sq(2, 0), 's')).toBe(true);
    expect(bits(gap.board)).toEqual([6, 2]);
    // Seeded, anywhere on the top two rows: the last piece never lets go of its line.
    const rng = seededRng(20261226);
    let lost = 0;
    for (let n = 0; n < 300; n++) {
      const y = Math.floor(rng() * 2), x = 1 + Math.floor(rng() * 6);
      const o = openTable();
      taps(o, [sq(x - 1, y), sq(x + 1, y)]);
      const path = [sq(x, y + 3), sq(x, y + 2), sq(x, y + 1), sq(x, y)];
      let into: UndoStep | undefined = press(o, 'track', path[0]).step;
      for (let i = 2; i <= path.length; i++) into = layPath(o, path.slice(0, i), into).step ?? into;
      endPath(o, path, into);
      if (!joined(o.board, sq(x, y), 's') || joins(o.board, sq(x, y)) !== 2) lost++;
    }
    expect(lost).toBe(0);
    // Two ends it could reach, one straight on and one beside: it stays straight, and stays joined to its line.
    const o = openTable([piece(sq(5, 2), 'straight', 1), piece(sq(4, 3), 'straight', 0)]);
    slide(o, row(2, 1, 4));
    expect(joined(o.board, sq(4, 2), 'w')).toBe(true);
    expect(journey(o.board)!.path).toEqual(row(2, 1, 5));
    expect(o.board.tiles[sq(4, 3)]).toEqual({ kind: 'straight', rot: 0 });
  });

  it('given the whole path at the lift alone, it lays the line and ends it', () => {
    const a = openTable([piece(sq(5, 2), 'straight', 1)]);
    const b = openTable([piece(sq(5, 2), 'straight', 1)]);
    slide(a, row(2, 1, 4));
    const ended = endPath(b, row(2, 1, 4));
    expect(whole(b)).toBe(whole(a));
    expect(ended.laid).toEqual(row(2, 1, 4));
    expect(b.steps).toHaveLength(1);
  });

  it('a tap that lifts where it landed changes nothing more: the piece was laid as a press lays it', () => {
    let changed = 0, tried = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const rng = seededRng(seed);
      const t = anyTable(rng);
      const at = t.board.tiles.findIndex((tile, i) => !tile && i >= Math.floor(rng() * 40));
      if (at < 0) continue;
      const land = press(t, 'track', at);
      const before = whole(t);
      tried++;
      const ended = endPath(t, [at], land.step);
      if (whole(t) !== before || ended.changes.length || !ended.ended || t.steps.length !== 1) changed++;
    }
    expect(tried).toBeGreaterThan(250);
    expect(changed).toBe(0);
  });

  it('given a shorter path it meets at the last square given, and given no path it closes the line and says so', () => {
    // A lone flat piece lies below the fourth square of the line; the line goes on to a fifth.
    const t = openTable([piece(sq(4, 3), 'straight', 0)]);
    const step = layPath(t, row(2, 1, 5)).step;
    // The other finger rubs the fifth square out; then the lift comes with the path up to the fourth.
    press(t, 'rubber', sq(5, 2));
    expect(endPath(t, row(2, 1, 4), step)).toMatchObject({ ended: true, laid: [] });
    expect(picture(t).slice(2, 4)).toEqual(['·───┐···', '····│···']);
    expect(step!.line!.done).toBe(true);
    // One short of what was laid, with the line still whole: the piece there has its two joins and stays.
    const o = openTable([piece(sq(5, 2), 'straight', 1)]);
    const drawn = layPath(o, row(2, 1, 4)).step;
    expect(endPath(o, row(2, 1, 3), drawn)).toMatchObject({ changes: [], ended: true });
    expect(picture(o)[2]).toBe('·────│··');
    // The shorter path ends on a piece that lay there before and that the line did not change: not settled,
    // as at the end of a whole path. (A lone flat piece lies below it.)
    const old = openTable([piece(sq(3, 2), 'straight', 0), piece(sq(3, 3), 'straight', 0)]);
    const over = layPath(old, row(2, 1, 5)).step;
    press(old, 'rubber', sq(4, 2));
    expect(endPath(old, row(2, 1, 3), over)).toMatchObject({ changes: [], ended: true });
    expect(look(old, [sq(3, 2), sq(3, 3)])).toEqual(['straight0', 'straight0']);
    // No path at all: nothing changes, the line is closed, and the answer says so.
    const e = openTable([piece(sq(5, 2), 'straight', 1)]);
    const line = layPath(e, row(2, 1, 4)).step;
    expect(endPath(e, [], line)).toEqual({ changes: [], step: line, laid: [], ended: true });
    expect(picture(e)[2]).toBe('·────│··');
    expect(layPath(e, row(2, 1, 5), line).step).not.toBe(line);
    // With no line to close it says that too.
    expect(endPath(openTable(), [])).toEqual({ changes: [], step: undefined, laid: [], ended: false });
    // A landing press whose finger lifts without a path: its step is closed, and is not drawn into later.
    const p = openTable();
    const land = press(p, 'track', sq(1, 1)).step;
    expect(endPath(p, [], land)).toMatchObject({ ended: true });
    expect(layPath(p, [sq(1, 1), sq(2, 1)], land).step).not.toBe(land);
    expect(p.steps.map((s) => s.kind)).toEqual(['press', 'line']);
    // While the finger is down, layPath says the line is not ended.
    expect(layPath(openTable(), row(2, 1, 3)).ended).toBe(false);
  });

  it('at the lift an end that bends is chosen before a loose piece that turns (ruling R2\'s rank)', () => {
    // Above the line's last square a lone piece; below it the end of a row of two.
    const t = openTable([piece(sq(4, 1), 'straight', 0), piece(sq(4, 3), 'straight', 0), piece(sq(5, 3), 'straight', 0)]);
    slide(t, row(2, 1, 4));
    expect(picture(t).slice(1, 4)).toEqual(['····─···', '·───┐···', '····└─··']);
    expect(bits(t.board)).toEqual([6, 1]);
  });

  it('the lift leaves a last piece she turned by hand, and a last piece the moving engine has reached', () => {
    // A lone piece lies below the line's last square: the lift would bend the last piece down to it.
    const lone = piece(sq(4, 3), 'straight', 0);
    const bent = openTable([lone]);
    slide(bent, row(2, 1, 4));
    expect(bent.board.tiles[sq(4, 2)]).toEqual({ kind: 'curve', rot: 2 });
    // Another finger turns the last piece twice with the Turn tool, so it lies as it did: it is hers now.
    const t = openTable([lone]);
    const step = layPath(t, row(2, 1, 4)).step;
    press(t, 'turn', sq(4, 2));
    press(t, 'turn', sq(4, 2));
    const before = whole(t);
    expect(endPath(t, row(2, 1, 4), step)).toMatchObject({ changes: [], ended: true });
    expect(whole(t)).toBe(before);
    // The train rolls onto the last piece while her finger is still down: the lift leaves that square alone.
    const e = openTable([lone]);
    const drawn = layPath(e, row(2, 1, 4)).step;
    const was = whole(e);
    expect(endPath(e, row(2, 1, 4), drawn, { at: sq(4, 2), moving: true })).toMatchObject({ changes: [], ended: true });
    expect(whole(e)).toBe(was);
    // A standing engine does not stop the lift.
    const s = openTable([lone]);
    const line = layPath(s, row(2, 1, 4)).step;
    endPath(s, row(2, 1, 4), line, { at: sq(4, 2), moving: false });
    expect(s.board.tiles[sq(4, 2)]).toEqual({ kind: 'curve', rot: 2 });
  });

  it('a path that ends on a piece that lay there before has no last piece to settle', () => {
    const t = openTable([piece(sq(4, 2), 'cottage'), piece(sq(4, 3), 'straight', 1)]);
    slide(t, row(2, 1, 4));
    expect(t.board.tiles[sq(4, 3)]).toEqual({ kind: 'straight', rot: 1 });
    expect(look(t, row(2, 1, 3))).toEqual(['straight0', 'straight0', 'straight0']);
  });
});

describe('a walkable path from a finger\'s squares (ruling R18)', () => {
  const empty = openTable().board;
  const stepsAreSides = (b: Board, path: number[]) => path.every((at, i) => i === 0 || dirs.some((d) => neighbour(b, path[i - 1], d) === at));

  it('a slide from corner to corner gets the corner square between, carrying on the way the finger was going', () => {
    const slant = [sq(0, 0), sq(1, 1), sq(2, 2), sq(3, 1)];
    // Without it the pieces cannot join.
    const bare = openTable();
    slide(bare, slant);
    expect(bits(bare.board)).toEqual([1, 1, 1, 1]);
    // No way yet: along the row first. After that: carry on the way the finger was going.
    const path = walkable(empty, slant);
    expect(path).toEqual([sq(0, 0), sq(1, 0), sq(1, 1), sq(1, 2), sq(2, 2), sq(3, 2), sq(3, 1)]);
    const t = openTable();
    slide(t, path);
    expect(journey(t.board)).toEqual({ path, loop: false });
  });

  it('prefers the corner that is free', () => {
    // A cottage on the corner the finger would have taken: the other corner is used and the line does not break.
    const t = openTable([piece(sq(1, 0), 'cottage')]);
    const path = walkable(t.board, [sq(0, 0), sq(1, 1), sq(2, 2)]);
    expect(path).toEqual([sq(0, 0), sq(0, 1), sq(1, 1), sq(2, 1), sq(2, 2)]);
    slide(t, path);
    expect(bits(t.board)).toEqual([5]);
    // Both taken: the usual corner.
    const both = openTable([piece(sq(1, 0), 'cottage'), piece(sq(0, 1), 'cottage')]);
    expect(walkable(both.board, [sq(0, 0), sq(1, 1)])).toEqual([sq(0, 0), sq(1, 0), sq(1, 1)]);
    // Track that already runs round a corner is followed, before an empty corner.
    const runs = openTable([piece(sq(0, 1), 'curve', 0)]);
    expect(walkable(runs.board, [sq(0, 0), sq(1, 1)])).toEqual([sq(0, 0), sq(0, 1), sq(1, 1)]);
    const across = openTable([piece(sq(0, 1), 'straight', 0)]);
    expect(walkable(across.board, [sq(0, 0), sq(1, 1)])).toEqual([sq(0, 0), sq(1, 0), sq(1, 1)]);
  });

  it('a plain slant keeps its corners when the finger\'s whole list is given again after each square', () => {
    for (const finger of [[sq(0, 0), sq(1, 1), sq(2, 2), sq(3, 3), sq(4, 4)], [sq(7, 0), sq(6, 1), sq(5, 2), sq(4, 3)], [sq(2, 4), sq(3, 3), sq(4, 2), sq(5, 1)], [sq(6, 4), sq(5, 3), sq(4, 2), sq(3, 1)]]) {
      const t = openTable();
      let so: number[] = [];
      let step: UndoStep | undefined;
      for (let n = 1; n <= finger.length; n++) {
        const path = walkable(t.board, finger.slice(0, n));
        expect(path.slice(0, so.length)).toEqual(so);
        so = path;
        step = layPath(t, so, step).step ?? step;
      }
      endPath(t, so, step);
      expect(bits(t.board)).toEqual([so.length]);
      expect(t.steps).toHaveLength(1);
    }
  });

  it('a jump of two or more squares is filled with a plain stepped line', () => {
    expect(walkable(empty, [sq(0, 2), sq(5, 2)])).toEqual(row(2, 0, 5));
    expect(walkable(empty, [sq(6, 4), sq(6, 0)])).toEqual(column(6).reverse());
    expect(walkable(empty, [sq(0, 0), sq(4, 2)])).toEqual([sq(0, 0), sq(1, 0), sq(1, 1), sq(2, 1), sq(3, 1), sq(3, 2), sq(4, 2)]);
    expect(walkable(empty, [sq(7, 4), sq(5, 0)])).toEqual([sq(7, 4), sq(7, 3), sq(6, 3), sq(6, 2), sq(6, 1), sq(5, 1), sq(5, 0)]);
    const t = openTable();
    const path = walkable(t.board, [sq(0, 0), sq(4, 2), sq(7, 4)]);
    slide(t, path);
    expect(bits(t.board)).toEqual([path.length]);
  });

  it('drops squares off the table and a square given twice running, and leaves a walkable path as it is', () => {
    expect(walkable(empty, [-1, sq(1, 1), sq(1, 1), 40, sq(2, 1), 2.5, sq(2, 1)])).toEqual([sq(1, 1), sq(2, 1)]);
    expect(walkable(empty, [])).toEqual([]);
    const walk = [sq(0, 0), sq(1, 0), sq(1, 1), sq(0, 1), sq(0, 0), sq(1, 0)];
    expect(walkable(empty, walk)).toEqual(walk);
    // The last square of a row and the first of the next do not share a side: a jump, filled like any other.
    expect(walkable(empty, [7, 8])).toEqual([7, 6, 5, 4, 3, 11, 10, 9, 8]);
  });

  it('any list of squares becomes a path whose every step shares a side, and a path carried on keeps the corners it chose', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rng = seededRng(seed);
      const t = anyTable(rng, 0.2);
      const finger = Array.from({ length: 2 + Math.floor(rng() * 10) }, () => Math.floor(rng() * 44) - 2);
      const path = walkable(t.board, finger);
      expect(stepsAreSides(t.board, path), `seed ${seed}`).toBe(true);
      expect(path.every((at) => at >= 0 && at < 40), `seed ${seed}`).toBe(true);
      // Square by square, laying as it goes: what was chosen stays, though the table under it changes.
      let so: number[] = [];
      let step: UndoStep | undefined;
      for (const at of finger) {
        const longer = walkable(t.board, [at], so);
        expect(longer.slice(0, so.length), `seed ${seed}`).toEqual(so);
        so = longer;
        step = layPath(t, so, step).step ?? step;
      }
      expect(stepsAreSides(t.board, so), `seed ${seed}`).toBe(true);
    }
  });
});

describe('rubbing along a finger\'s path (AC6)', () => {
  it('rubPath lifts each piece on a path, as one Undo step', () => {
    const t = openTable([piece(sq(4, 1), 'cottage'), piece(sq(6, 1), 'switch', 0, 1), piece(sq(4, 4), 'chime')]);
    layPath(t, row(1));
    press(t, 'turn', sq(2, 1));
    const before = whole(t);
    const steps = t.steps.length;
    const rubbed = rubPath(t, row(1));
    expect(rubbed.lifted).toEqual(row(1));
    expect(rubbed.skipped).toEqual([]);
    expect(hows(rubbed)).toEqual(row(1).map((at) => `${at}:lifted`));
    expect(look(t, row(1))).toEqual(Array(8).fill('-'));
    expect(count(t)).toBe(1);
    expect(t.steps).toHaveLength(steps + 1);
    expect(undo(t)).toMatchObject({ kind: 'rub' });
    expect(whole(t)).toBe(before);
    // A path with nothing on it is no step.
    rubPath(t, row(3));
    expect(t.steps).toHaveLength(steps);
  });

  it('the landing lift and the slide that follows are one rubbed line', () => {
    const t = openTable();
    layPath(t, row(3, 1, 5));
    const before = whole(t);
    let step = press(t, 'rubber', sq(1, 3)).step;
    for (let n = 2; n <= 5; n++) step = rubPath(t, row(3, 1, 5).slice(0, n), step).step ?? step;
    expect(count(t)).toBe(0);
    expect(t.steps.map((s) => s.kind)).toEqual(['line', 'rub']);
    undo(t);
    expect(whole(t)).toBe(before);
  });

  it('only a rubbed line\'s own step is rubbed into', () => {
    const t = openTable([piece(0, 'chime')]);
    layPath(t, row(3, 1, 5));
    const swept = sweep(t).step!;
    press(t, 'track', sq(1, 3));
    rubPath(t, [sq(1, 3)], swept);
    expect(swept.kind).toBe('sweep');
    expect(t.steps.map((s) => s.kind)).toEqual(['line', 'sweep', 'press', 'rub']);
    // Nor any other press: not one that laid a piece, and not one that put a bridge where the Rubber now starts.
    const o = openTable(row(1, 1, 4).map((at) => piece(at, 'straight')));
    const laid = press(o, 'track', sq(6, 3)).step!;
    expect(rubPath(o, [sq(1, 1)], laid).step).not.toBe(laid);
    expect(laid.kind).toBe('press');
    const bridge = press(o, 'bridge', sq(2, 1)).step!;
    press(o, 'rubber', sq(2, 1));
    expect(rubPath(o, [sq(2, 1), sq(3, 1)], bridge).step).not.toBe(bridge);
    expect(bridge.kind).toBe('press');
    expect(o.steps.map((s) => s.kind)).toEqual(['press', 'rub', 'press', 'press', 'rub']);
    // Undo takes each back on its own.
    undo(o);
    expect(look(o, row(1, 1, 4))).toEqual(['-', '-', 'straight0', 'straight0']);
    undo(o);
    expect(look(o, row(1, 1, 4))).toEqual(['-', 'bridge0', 'straight0', 'straight0']);
    // Nor a rubbed line's step that Undo has taken off the list: what is rubbed next can be taken back.
    const u = openTable(row(1, 1, 4).map((at) => piece(at, 'straight')));
    const gone = rubPath(u, row(1, 1, 2), press(u, 'rubber', sq(1, 1)).step).step!;
    undo(u);
    expect(u.steps).toHaveLength(0);
    // Rubbing an empty square changes nothing and hands back no step, not the one that is gone.
    expect(rubPath(u, [sq(6, 4)], gone).step).toBeUndefined();
    const again = rubPath(u, row(1, 1, 3), gone);
    expect(again.step).not.toBe(gone);
    expect(u.steps).toEqual([again.step]);
    undo(u);
    expect(look(u, row(1, 1, 4))).toEqual(Array(4).fill('straight0'));
  });

  it('the Rubber lifts: endRub closes the rubbed line, and a closed one is never rubbed into again', () => {
    const t = openTable([...row(1, 1, 5), ...row(3, 1, 5)].map((at) => piece(at, 'straight')));
    // Land with a press, slide, lift: one step.
    let step = press(t, 'rubber', sq(1, 1)).step;
    step = rubPath(t, row(1, 1, 3), step).step ?? step;
    expect(rubPath(t, row(1, 1, 3), step).ended).toBe(false);
    const end = endRub(t, row(1, 1, 5), step);
    expect(end).toMatchObject({ lifted: [sq(4, 1), sq(5, 1)], ended: true, step });
    expect(t.steps.map((s) => s.kind)).toEqual(['rub']);
    // The same step handed in again by mistake: the next rubbed line is a step of its own.
    const next = rubPath(t, row(3, 1, 2), step);
    expect(next.step).not.toBe(step);
    expect(t.steps.map((s) => s.kind)).toEqual(['rub', 'rub']);
    undo(t);
    expect(look(t, [...row(1, 1, 5), ...row(3, 1, 5)])).toEqual([...Array(5).fill('-'), ...Array(5).fill('straight0')]);
    // A landing lift whose finger lifts at once: closed too. With nothing to close it says so.
    const land = press(t, 'rubber', sq(1, 3)).step;
    expect(endRub(t, [sq(1, 3)], land)).toMatchObject({ lifted: [], ended: true });
    expect(rubPath(t, [sq(1, 3), sq(2, 3)], land).step).not.toBe(land);
    expect(endRub(openTable(), [])).toEqual({ changes: [], step: undefined, lifted: [], skipped: [], ended: false });
  });

  it('a rubbed line passes over the square the moving engine is on, and says so', () => {
    const t = openTable();
    layPath(t, row(3, 1, 5));
    const rubbed = rubPath(t, row(3, 1, 5), undefined, { at: sq(3, 3), moving: true });
    expect(rubbed.lifted).toEqual([sq(1, 3), sq(2, 3), sq(4, 3), sq(5, 3)]);
    expect(rubbed.skipped).toEqual([{ at: sq(3, 3), why: 'engine' }]);
    expect(look(t, row(3, 1, 5))).toEqual(['-', '-', 'straight0', '-', '-']);
    // A standing engine does not stop the Rubber's slide.
    expect(rubPath(t, row(3, 1, 5), undefined, { at: sq(3, 3), moving: false }).lifted).toEqual([sq(3, 3)]);
  });
});

describe('every change says what happened (ruling R17)', () => {
  it('each changed square comes with its piece before and after and how it changed', () => {
    const t = openTable([piece(sq(6, 0), 'switch', 0, 0), piece(sq(5, 4), 'straight', 0)]);
    expect(press(t, 'track', sq(1, 1)).changes).toEqual([{ at: sq(1, 1), before: null, after: { kind: 'straight', rot: 0 }, how: 'laid' }]);
    press(t, 'track', sq(2, 1));
    // The end of her line bends to meet the piece laid below it. Changes come in reading order.
    expect(press(t, 'track', sq(2, 2)).changes).toEqual([
      { at: sq(2, 1), before: { kind: 'straight', rot: 0 }, after: { kind: 'curve', rot: 2 }, how: 'bent' },
      { at: sq(2, 2), before: null, after: { kind: 'straight', rot: 1 }, how: 'laid' },
    ]);
    // The fourth square of a small ring: both ends beside it bend.
    expect(press(t, 'track', sq(1, 2)).changes).toEqual([
      { at: sq(1, 1), before: { kind: 'straight', rot: 0 }, after: { kind: 'curve', rot: 1 }, how: 'bent' },
      { at: sq(1, 2), before: null, after: { kind: 'curve', rot: 0 }, how: 'laid' },
      { at: sq(2, 2), before: { kind: 'straight', rot: 1 }, after: { kind: 'curve', rot: 3 }, how: 'bent' },
    ]);
    // A lone piece below the new one turns to meet it.
    expect(press(t, 'track', sq(5, 3)).changes).toEqual([
      { at: sq(5, 3), before: null, after: { kind: 'straight', rot: 1 }, how: 'laid' },
      { at: sq(5, 4), before: { kind: 'straight', rot: 0 }, after: { kind: 'straight', rot: 1 }, how: 'turned' },
    ]);
    expect(press(t, 'track', sq(6, 0)).changes).toEqual([{ at: sq(6, 0), before: { kind: 'switch', rot: 0, to: 0 }, after: { kind: 'switch', rot: 0, to: 1 }, how: 'flipped' }]);
    expect(press(t, 'turn', sq(6, 0)).changes).toEqual([{ at: sq(6, 0), before: { kind: 'switch', rot: 0, to: 1 }, after: { kind: 'switch', rot: 1, to: 1 }, how: 'turned' }]);
    expect(press(t, 'chime', sq(6, 0)).changes).toEqual([{ at: sq(6, 0), before: { kind: 'switch', rot: 1, to: 1 }, after: { kind: 'chime', rot: 1 }, how: 'replaced' }]);
    expect(press(t, 'rubber', sq(6, 0)).changes).toEqual([{ at: sq(6, 0), before: { kind: 'chime', rot: 1 }, after: null, how: 'lifted' }]);
    // Undo says what it put back, the other way round.
    expect(undo(t)!.changes).toEqual([{ at: sq(6, 0), before: null, after: { kind: 'chime', rot: 1 }, how: 'laid' }]);
    expect(undo(t)!.changes).toEqual([{ at: sq(6, 0), before: { kind: 'chime', rot: 1 }, after: { kind: 'switch', rot: 1, to: 1 }, how: 'replaced' }]);
    // A sweep lifts every piece, and its Undo lays every piece.
    const pieces = count(t);
    const swept = sweep(t);
    expect(swept.changes.map((c) => c.how)).toEqual(Array(pieces).fill('lifted'));
    expect(undo(t)!.changes.map((c) => c.how)).toEqual(Array(pieces).fill('laid'));
  });

  it('a drawn line, its lift, and click-together say it too', () => {
    const t = openTable([piece(sq(4, 2), 'straight', 1)]);
    const drawn = layPath(t, [sq(1, 1), sq(2, 1), sq(2, 2)]);
    expect(hows(drawn)).toEqual([`${sq(1, 1)}:laid`, `${sq(2, 1)}:laid`, `${sq(2, 2)}:laid`]);
    // One more square: the line's last piece becomes a corner.
    const more = layPath(t, [sq(1, 1), sq(2, 1), sq(2, 2), sq(3, 2)], drawn.step);
    expect(more.changes).toEqual([
      { at: sq(2, 2), before: { kind: 'straight', rot: 1 }, after: { kind: 'curve', rot: 0 }, how: 'bent' },
      { at: sq(3, 2), before: null, after: { kind: 'straight', rot: 0 }, how: 'laid' },
    ]);
    expect(endPath(t, [sq(1, 1), sq(2, 1), sq(2, 2), sq(3, 2)], drawn.step).changes).toEqual([
      { at: sq(4, 2), before: { kind: 'straight', rot: 1 }, after: { kind: 'straight', rot: 0 }, how: 'turned' },
    ]);
    const fence = openTable(row(2, 0, 2).map((at) => piece(at, 'straight', 1)));
    expect(hows(clickTogether(fence))).toEqual(row(2, 0, 2).map((at) => `${at}:turned`));
  });

  it('what it hands back are copies: changing them does not change the table', () => {
    const t = openTable();
    const pressed = press(t, 'track', X);
    pressed.changes[0].after!.rot = 3;
    expect(t.board.tiles[X]).toEqual({ kind: 'straight', rot: 0 });
    press(t, 'rubber', X);
    const undone = undo(t)!;
    undone.changes[0].after!.rot = 3;
    expect(t.board.tiles[X]).toEqual({ kind: 'straight', rot: 0 });
  });
});

describe('the ground refuses nothing (AC7)', () => {
  const river = [3, 11, 19, 27, 35];
  const hill = [32, 33];

  it('plain track lies on every river and hill square, and is a straight or a curve in the save', () => {
    const t = openTable();
    expect(river.map((at) => t.board.ground[at])).toEqual(Array(5).fill('river'));
    expect(hill.map((at) => t.board.ground[at])).toEqual(['hill', 'hill']);
    for (const at of [...river, ...hill]) expect(press(t, 'track', at).did).toBe('laid');
    // Down the river: one line of five.
    expect(journey(t.board)!.path).toEqual(river);
    const saved = tablePieces(t);
    expect(saved).toHaveLength(7);
    for (const p of saved) expect(['straight', 'curve']).toContain(p.kind);
    expect(parseTrain({ done: 0, table: saved })!.table).toEqual(saved);
  });

  it('a line drawn across the river and over the hill is plain track all the way', () => {
    const t = openTable();
    slide(t, [sq(2, 3), sq(3, 3), sq(4, 3), sq(4, 4)]);
    slide(t, [sq(0, 3), sq(0, 4), sq(1, 4), sq(1, 3)]);
    expect(tablePieces(t).map((p) => p.kind).sort()).toEqual(['curve', 'curve', 'curve', 'curve', 'straight', 'straight', 'straight', 'straight']);
    expect(t.board.tiles[sq(3, 3)]).toEqual({ kind: 'straight', rot: 0 });
    // When the finger lifted, the second line's last piece met the first line's loose end: one track of eight.
    expect(bits(t.board)).toEqual([8]);
  });

  it('every special piece may lie on any ground too', () => {
    for (const kind of specials) {
      const t = openTable();
      for (const at of [3, 32, 0]) expect(press(t, kind, at)).toMatchObject({ did: 'laid', kind });
    }
  });
});

describe('Undo\'s list (AC8)', () => {
  it('one press, one drawn line, one rubbed line, one turn, one flip, one sweep and one click-together are one step each', () => {
    const t = openTable([piece(sq(6, 0), 'switch', 0, 0)]);
    const marks: string[] = [whole(t)];
    const did = (kind: string) => {
      expect(t.steps.at(-1)!.kind).toBe(kind);
      expect(t.steps).toHaveLength(marks.length);
      marks.push(whole(t));
    };
    press(t, 'track', sq(1, 1));
    did('press');
    slide(t, row(3, 1, 4));
    did('line');
    rubPath(t, row(3, 2, 3));
    did('rub');
    press(t, 'turn', sq(1, 1));
    did('turn');
    press(t, 'track', sq(6, 0));
    did('flip');
    sweep(t);
    did('sweep');
    expect(count(t)).toBe(0);
    press(t, 'bridge', sq(1, 1));
    did('press');
    press(t, 'tunnel', sq(3, 1));
    did('press');
    press(t, 'turn', sq(1, 1));
    did('turn');
    press(t, 'turn', sq(3, 1));
    did('turn');
    press(t, 'track', sq(2, 1));
    did('press');
    // Back through each, newest first.
    for (const kind of ['press', 'turn', 'turn', 'press', 'press', 'sweep', 'flip', 'turn', 'rub', 'line', 'press']) {
      marks.pop();
      expect(undo(t)).toMatchObject({ kind });
      expect(whole(t)).toBe(marks.at(-1));
    }
    expect(undo(t)).toBeUndefined();
  });

  it('undoing a press also puts back the neighbours the game turned or bent', () => {
    const t = openTable([piece(sq(2, 1), 'curve', 0), piece(sq(4, 2), 'straight'), piece(sq(3, 2), 'straight')]);
    const before = whole(t);
    const pressed = press(t, 'track', sq(2, 2));
    expect(hows(pressed)).toEqual([`${sq(2, 1)}:turned`, `${sq(2, 2)}:laid`]);
    expect(undo(t)).toMatchObject({ kind: 'press', changes: [{ at: sq(2, 1), how: 'turned' }, { at: sq(2, 2), how: 'lifted' }] });
    expect(whole(t)).toBe(before);
    const bent = press(t, 'track', sq(3, 1));
    expect(hows(bent)).toContain(`${sq(3, 2)}:bent`);
    undo(t);
    expect(whole(t)).toBe(before);
  });

  it('a press that changes nothing is not a step', () => {
    const t = openTable([piece(X, 'straight'), piece(12, 'chime'), piece(14, 'cottage')]);
    press(t, 'track', X);
    press(t, 'cottage', X);
    press(t, 'cottage', 12);
    press(t, 'track', 12);
    press(t, 'turn', 14);
    press(t, 'turn', 0);
    press(t, 'rubber', 0);
    press(t, 'track', X, { at: X, moving: false });
    press(t, 'rubber', X, { at: X, moving: true });
    expect(t.steps).toHaveLength(0);
    expect(undo(t)).toBeUndefined();
  });

  it('keeps 20 steps', () => {
    expect(UNDO_STEPS).toBe(20);
    const t = openTable();
    for (let at = 0; at < 21; at++) press(t, 'track', at);
    expect(t.steps).toHaveLength(20);
    for (let n = 0; n < 20; n++) expect(undo(t)).toMatchObject({ kind: 'press' });
    expect(undo(t)).toBeUndefined();
    // The first press fell off the list, so its piece stays, as it was laid.
    expect(look(t, [0, 1, 2])).toEqual(['straight0', '-', '-']);
    expect(count(t)).toBe(1);
  });

  it('the last sweep is never pushed off the list, however much she does after it', () => {
    const old = [piece(0, 'curve', 3), piece(10, 'cottage'), piece(39, 'switch', 2, 1)];
    const t = openTable(old);
    sweep(t);
    for (let at = 1; at <= 30; at++) press(t, 'track', at);
    expect(t.steps).toHaveLength(20);
    expect(t.steps[0].kind).toBe('sweep');
    expect(t.steps.slice(1).every((s) => s.kind === 'press')).toBe(true);
    for (let n = 0; n < 19; n++) expect(undo(t)).toMatchObject({ kind: 'press' });
    // Eleven presses fell off the list; their pieces lie on squares 1 to 11.
    expect(count(t)).toBe(11);
    expect(undo(t)).toMatchObject({ kind: 'sweep' });
    // The old table is back, piece for piece. Square 10 held the cottage, so the track laid there since makes way.
    expect(tablePieces(t).filter((p) => [0, 10, 39].includes(p.at))).toEqual(old);
    // The other ten laid since stay, on squares the old table had empty.
    expect(count(t)).toBe(13);
    for (const at of [1, 2, 3, 4, 5, 6, 7, 8, 9, 11]) expect(t.board.tiles[at]).not.toBeNull();
    expect(undo(t)).toBeUndefined();
  });

  it('only the last sweep is kept: an earlier one can be pushed off', () => {
    const t = openTable([piece(0, 'chime')]);
    sweep(t);
    press(t, 'bridge', 5);
    sweep(t);
    for (let at = 8; at < 33; at++) press(t, 'track', at);
    expect(t.steps).toHaveLength(20);
    expect(t.steps.filter((s) => s.kind === 'sweep')).toHaveLength(1);
    for (let n = 0; n < 20; n++) undo(t);
    // The last sweep came back: the bridge. The first did not: the chime.
    expect(t.board.tiles[5]).toEqual({ kind: 'bridge', rot: 0 });
    expect(t.board.tiles[0]).toBeNull();
  });

  it('sweeping an empty table is not a step, so it cannot push a real sweep out of its kept place', () => {
    const t = openTable([piece(0, 'chime')]);
    expect(hows(sweep(t))).toEqual(['0:lifted']);
    expect(sweep(t)).toEqual({ changes: [] });
    expect(sweep(t)).toEqual({ changes: [] });
    expect(t.steps).toHaveLength(1);
    for (let at = 8; at < 38; at++) press(t, 'track', at);
    for (let n = 0; n < 20; n++) undo(t);
    expect(t.board.tiles[0]).toEqual({ kind: 'chime', rot: 0 });
  });

  it('undoing a sweep brings the old table back, turned and set as it was, with its hand turns', () => {
    const t = openTable();
    taps(t, row(2, 0, 2));
    press(t, 'switch', sq(3, 2));
    press(t, 'track', sq(3, 2));
    press(t, 'track', sq(6, 4));
    press(t, 'turn', sq(6, 4));
    press(t, 'cottage', sq(7, 0));
    const before = whole(t);
    expect(sweep(t).step!.kind).toBe('sweep');
    expect(count(t)).toBe(0);
    expect(t.byHand.size).toBe(0);
    // One more press after the sweep, then Undo twice: her press, then the sweep.
    press(t, 'chime', sq(1, 2));
    undo(t);
    undo(t);
    expect(whole(t)).toBe(before);
    expect(t.byHand.has(sq(6, 4))).toBe(true);
  });

  it('the list is never saved, and neither is a lesson\'s piece', () => {
    const t = openTable();
    taps(t, row(2, 0, 4));
    press(t, 'switch', sq(2, 2));
    press(t, 'turn', sq(4, 2));
    sweep(t);
    undo(t);
    expect(t.steps.length).toBeGreaterThan(0);
    const saved = tablePieces(t);
    for (const p of saved) expect(Object.keys(p).filter((k) => !['at', 'kind', 'rot', 'to'].includes(k))).toEqual([]);
    const text = JSON.stringify({ done: 2, table: saved });
    expect(text).not.toMatch(/step|undo|was|byHand|line|path/i);
    const again = openTable(parseTrain(JSON.parse(text))!.table);
    expect(again.steps).toEqual([]);
    expect(again.byHand.size).toBe(0);
    expect(undo(again)).toBeUndefined();
    expect(tablePieces(again)).toEqual(saved);
    // A piece marked as a lesson's, or a lesson's stop, is not hers and is not saved with her railway.
    t.board.tiles[0] = { kind: 'straight', rot: 0, fixed: true };
    t.board.tiles[1] = { kind: 'bakery', rot: 0 };
    expect(tablePieces(t)).toEqual(saved);
  });
});

describe('Undo while the train is moving (ruling R21)', () => {
  it('a step that would change the square under the moving engine is refused whole: nothing changes and the step stays', () => {
    const t = openTable();
    taps(t, [8, 9, 10, 11]);
    press(t, 'turn', 9);
    const before = whole(t);
    // The engine is on the piece she turned.
    expect(undo(t, { at: 9, moving: true })).toEqual({ kind: 'turn', changes: [], refused: true });
    expect(whole(t)).toBe(before);
    expect(t.steps).toHaveLength(5);
    // Asked again it is refused again; once the engine has moved on it is done.
    expect(undo(t, { at: 9, moving: true })).toMatchObject({ refused: true });
    expect(undo(t, { at: 10, moving: true })).toMatchObject({ kind: 'turn', refused: false, changes: [{ at: 9, how: 'turned' }] });
    expect(t.steps).toHaveLength(4);
    // The piece laid last, with the engine on it: it is not lifted from under the engine.
    expect(undo(t, { at: 11, moving: true })).toMatchObject({ kind: 'press', refused: true, changes: [] });
    expect(t.board.tiles[11]).not.toBeNull();
    // A standing engine refuses nothing, and neither does Undo given no engine.
    expect(undo(t, { at: 11, moving: false })).toMatchObject({ refused: false });
    expect(t.board.tiles[11]).toBeNull();
    expect(undo(t)).toMatchObject({ refused: false });
    expect(t.board.tiles[10]).toBeNull();
  });

  it('is refused whole: no other square of the step changes either', () => {
    // A drawn line of five; the engine is on its third square.
    const t = openTable([piece(sq(6, 4), 'chime')]);
    slide(t, row(2, 1, 5));
    const before = whole(t);
    expect(undo(t, { at: sq(3, 2), moving: true })).toEqual({ kind: 'line', changes: [], refused: true });
    expect(whole(t)).toBe(before);
    // A step that only bent the engine's piece as a neighbour is refused too.
    const o = openTable();
    taps(o, row(1, 1, 3));
    press(o, 'track', sq(3, 2));
    expect(o.board.tiles[sq(3, 1)]).toEqual({ kind: 'curve', rot: 2 });
    expect(undo(o, { at: sq(3, 1), moving: true })).toMatchObject({ refused: true });
    expect(o.board.tiles[sq(3, 2)]).not.toBeNull();
    // A click-together and a rubbed line are steps like any other.
    const c = openTable(row(2, 0, 2).map((at) => piece(at, 'straight', 1)));
    clickTogether(c);
    expect(undo(c, { at: sq(1, 2), moving: true })).toMatchObject({ kind: 'click', refused: true });
    expect(look(c, row(2, 0, 2))).toEqual(['straight0', 'straight0', 'straight0']);
  });

  it('a step that would not change that square is done, and a flip may be taken back under the engine', () => {
    const t = openTable([piece(X, 'switch', 0, 0)]);
    taps(t, [X - 1, X + 1]);
    press(t, 'track', sq(6, 4));
    // Her last press was elsewhere.
    expect(undo(t, { at: X, moving: true })).toMatchObject({ kind: 'press', refused: false });
    expect(t.board.tiles[sq(6, 4)]).toBeNull();
    // A flip changes no rail the engine is on (ruling R22), so taking a flip back is allowed as the flip is.
    press(t, 'track', X, { at: X, moving: true });
    expect(t.board.tiles[X]!.to).toBe(1);
    expect(undo(t, { at: X, moving: true })).toMatchObject({ kind: 'flip', refused: false, changes: [{ at: X, how: 'flipped' }] });
    expect(t.board.tiles[X]!.to).toBe(0);
  });

  it('New table is not refused: it ends the ride, which is the screen\'s to do', () => {
    const t = openTable();
    taps(t, row(2, 0, 4));
    expect(sweep(t).changes).toHaveLength(5);
    expect(count(t)).toBe(0);
    // Its Undo is a step like any other: refused if it would put a piece back under an engine that moves again.
    taps(t, [sq(6, 4), sq(7, 4)]);
    expect(undo(t, { at: sq(7, 4), moving: true })).toMatchObject({ kind: 'press', refused: true });
    undo(t);
    undo(t);
    taps(t, [sq(2, 2), sq(3, 2)]);
    undo(t);
    undo(t);
    expect(undo(t, { at: sq(7, 4), moving: true })).toMatchObject({ kind: 'sweep', refused: false });
    expect(count(t)).toBe(5);
  });
});

describe('the laying rules and the ride agree about the square under the engine (ruling R22)', () => {
  /**
   * The ride's canChange() is the source of truth: it says no for the square under the engine while the
   * ride runs, and yes everywhere else. The laying rules are given that square as `engine` and must
   * refuse exactly there, and nowhere else. A flip is the one thing both allow on that square.
   */
  it('for every hand and every square, with a ride in progress, a press is refused exactly where canChange says no', () => {
    const tables: FreeTable[] = [];
    {
      // A ring with a switch, a chime, a bridge and a tunnel in it, a spur off the switch, a cottage beside it, loose pieces about.
      const t = openTable([piece(sq(0, 4), 'curve', 1), piece(sq(7, 0), 'straight', 1), piece(sq(6, 2), 'chime', 1)]);
      slide(t, [...round(1, 0, 5, 4), sq(1, 0)]);
      press(t, 'switch', sq(3, 0));
      press(t, 'chime', sq(5, 2));
      press(t, 'bridge', sq(2, 3));
      press(t, 'tunnel', sq(1, 1));
      press(t, 'cottage', sq(0, 2));
      press(t, 'turn', sq(7, 0));
      tables.push(t);
    }
    {
      // A line with a switch in it and a hand-turned piece beside it.
      const t = openTable([piece(sq(3, 0), 'straight', 0), piece(sq(5, 4), 'curve', 2)]);
      taps(t, row(2, 0, 7));
      press(t, 'switch', sq(4, 2));
      press(t, 'track', sq(4, 2));
      press(t, 'turn', sq(3, 0));
      tables.push(t);
    }
    {
      // Two rows hooked on at both ends, with every special piece, from a seeded hand.
      const rng = seededRng(20261226);
      const t = openTable();
      taps(t, [...row(1), ...row(2)]);
      for (const kind of ['switch', 'switch', 'bridge', 'tunnel', 'chime'] as const) press(t, kind, sq(1 + Math.floor(rng() * 6), 1 + Math.floor(rng() * 2)));
      for (let n = 0; n < 6; n++) press(t, n % 2 ? 'track' : 'cottage', [...row(0), ...row(3), ...row(4)][Math.floor(rng() * 24)]);
      tables.push(t);
    }
    let refused = 0, flipped = 0, places = 0;
    const faults: string[] = [];
    tables.forEach((t, n) => {
      const ride = new TrainRide(t.board, standsAt(t.board));
      expect(ride.state, `table ${n}`).toBe('running');
      const start = whole(t);
      for (let step = 0; step < 60 && ride.state === 'running'; step++) {
        const engine = { at: ride.at, moving: true };
        places++;
        for (const hand of hands) {
          for (let at = 0; at < 40; at++) {
            const free = copy(t), held = copy(t);
            const a = press(free, hand, at);
            const b = press(held, hand, at, engine);
            const where = `table ${n}, engine on ${engine.at}, ${hand} on ${at}`;
            // Nothing the ride forbids is changed, whichever square was pressed.
            for (const c of b.changes) if (!ride.canChange(c.at) && c.how !== 'flipped') faults.push(`${where}: square ${c.at} was ${c.how}`);
            if (ride.canChange(at)) {
              // Not refused: the press does what it does with no train about.
              if (b.did !== a.did || b.answer !== a.answer) faults.push(`${where}: did ${b.did} ${b.answer ?? ''}, with no train ${a.did} ${a.answer ?? ''}`);
            } else if (a.changes.some((c) => c.how !== 'flipped')) {
              refused++;
              if (b.did !== 'answer' || b.answer !== 'wobble' || b.changes.length || whole(held) !== start) faults.push(`${where}: not refused`);
            } else {
              if (a.changes.length) flipped++;
              if (b.did !== a.did || b.answer !== a.answer || whole(held) !== whole(free)) faults.push(`${where}: refused, though it changes no rail`);
            }
          }
        }
        ride.advance(0.5);
      }
      expect(whole(t), `table ${n}`).toBe(start);
    });
    expect(faults.slice(0, 10)).toEqual([]);
    expect(places).toBeGreaterThan(60);
    // The engine stood on plain track, on special pieces and on a switch along the way.
    expect(refused).toBeGreaterThan(300);
    expect(flipped).toBeGreaterThan(0);
  });
});

describe('clickTogether, for GO when nothing can run (AC9, ruling R16)', () => {
  const fence = () => openTable(row(2).map((at) => piece(at, 'straight', 1)));

  it('a row of eight upright, unjoined straights becomes one line of eight', () => {
    const t = fence();
    expect(journey(t.board)!.path).toHaveLength(1);
    expect(clickTogether(t)).toMatchObject({ turned: row(2), why: 'clicked' });
    expect(look(t, row(2))).toEqual(Array(8).fill('straight0'));
    expect(journey(t.board)).toEqual({ path: row(2), loop: false });
  });

  it('does nothing when some track is already two squares long, and says so', () => {
    const t = openTable([piece(0, 'straight', 0), piece(1, 'straight', 0), ...row(2).map((at) => piece(at, 'straight', 1))]);
    const before = whole(t);
    expect(clickTogether(t)).toEqual({ turned: [], why: 'runs', changes: [] });
    expect(whole(t)).toBe(before);
    expect(t.steps).toHaveLength(0);
  });

  it('does nothing with fewer than two pieces, and says so', () => {
    expect(clickTogether(openTable())).toEqual({ turned: [], why: 'too-few', changes: [] });
    const one = openTable([piece(X, 'curve', 2)]);
    expect(clickTogether(one)).toEqual({ turned: [], why: 'too-few', changes: [] });
    expect(one.board.tiles[X]).toEqual({ kind: 'curve', rot: 2 });
    // A second piece changes the reason: now it is that they are not beside each other.
    const two = openTable([piece(X, 'curve', 2), piece(sq(6, 0), 'straight')]);
    expect(clickTogether(two).why).toBe('none-meet');
  });

  it('says when no piece is beside another it can meet', () => {
    // Far apart, corner to corner, and a cottage beside track.
    const apart = openTable([piece(0, 'straight', 1), piece(9, 'curve', 3), piece(39, 'cottage'), piece(38, 'chime')]);
    const before = whole(apart);
    expect(clickTogether(apart)).toMatchObject({ turned: [], why: 'none-meet', changes: [] });
    expect(whole(apart)).toBe(before);
    expect(apart.steps).toHaveLength(0);
  });

  it('works in reading order: the first piece chooses its neighbour', () => {
    // A bridge with a loose piece on its right and another below it. The bridge comes first and lies flat,
    // so it takes the one on its right; the one below is left. Worked backwards, the one below would win.
    const t = openTable([piece(sq(3, 2), 'bridge', 0), piece(sq(4, 2), 'straight', 1), piece(sq(3, 3), 'straight', 0)]);
    expect(clickTogether(t)).toMatchObject({ turned: [sq(4, 2)], why: 'clicked' });
    expect(picture(t).slice(2, 4)).toEqual(['···B─···', '···─····']);
    // An upright piece with one beside it and one below: it is first, keeps the way it stands, and the one below turns.
    const o = openTable([piece(sq(2, 1), 'chime', 1), piece(sq(3, 1), 'straight', 1), piece(sq(2, 2), 'straight', 0)]);
    clickTogether(o);
    expect(picture(o).slice(1, 3)).toEqual(['··c│····', '··│·····']);
  });

  it('uses the bend where that lets two pieces meet', () => {
    // Three loose pieces in a corner: the first two click into a line, and its end bends to meet the third.
    const t = openTable([piece(sq(2, 1), 'straight', 0), piece(sq(3, 1), 'straight', 1), piece(sq(2, 2), 'straight', 0)]);
    const clicked = clickTogether(t);
    expect(picture(t).slice(1, 3)).toEqual(['··┌─····', '··│·····']);
    expect(hows(clicked)).toEqual([`${sq(2, 1)}:bent`, `${sq(3, 1)}:turned`, `${sq(2, 2)}:turned`]);
    expect(bits(t.board)).toEqual([3]);
  });

  it('hand-turned pieces are not changed', () => {
    const t = openTable(row(2, 2, 4).map((at) => piece(at, 'straight', 1)));
    press(t, 'turn', sq(3, 2));
    press(t, 'turn', sq(3, 2));
    const before = whole(t);
    // The middle piece is hers and upright; the two beside it have nothing to meet.
    expect(clickTogether(t)).toMatchObject({ turned: [], why: 'none-meet' });
    expect(whole(t)).toBe(before);
    // Turned flat by her hand, it stays as she set it and the others turn to meet it.
    press(t, 'turn', sq(3, 2));
    expect(clickTogether(t).turned).toEqual([sq(2, 2), sq(4, 2)]);
    expect(look(t, row(2, 2, 4))).toEqual(['straight0', 'straight0', 'straight0']);
    expect(t.byHand.has(sq(3, 2))).toBe(true);
  });

  it('a loose bridge, tunnel, chime or switch turns to meet as plain track does (ruling R4)', () => {
    const t = openTable([piece(sq(1, 2), 'straight', 1), piece(sq(2, 2), 'bridge', 1), piece(sq(3, 2), 'tunnel', 1), piece(sq(4, 2), 'chime', 1), piece(sq(5, 2), 'switch', 1, 1), piece(sq(6, 2), 'straight', 1)]);
    clickTogether(t);
    expect(journey(t.board)!.path).toEqual(row(2, 1, 6));
    // A special piece is turned, never swapped for another.
    expect(tablePieces(t).map((p) => p.kind)).toEqual(['straight', 'bridge', 'tunnel', 'chime', 'switch', 'straight']);
    expect(t.board.tiles[sq(5, 2)]!.to).toBe(1);
  });

  it('is an Undo step of its own kind: Undo takes the click back, then her own press', () => {
    const t = fence();
    press(t, 'chime', sq(7, 0));
    const before = whole(t);
    const clicked = clickTogether(t);
    expect(clicked.step).toBe(t.steps.at(-1));
    expect(t.steps.map((s) => s.kind)).toEqual(['press', 'click']);
    expect(undo(t)).toMatchObject({ kind: 'click' });
    expect(whole(t)).toBe(before);
    undo(t);
    expect(t.board.tiles[sq(7, 0)]).toBeNull();
    expect(look(t, row(2))).toEqual(Array(8).fill('straight1'));
  });
});

describe('the save form is unchanged (AC10)', () => {
  /** Strings as today's build writes the train field: pieces in reading order, each with at, kind, rot, and to for a switch. */
  const savedByTodaysBuild = [
    // The old fence: a row laid before first aid, every piece upright.
    '{"done":2,"table":[{"at":16,"kind":"straight","rot":1},{"at":17,"kind":"straight","rot":1},{"at":18,"kind":"straight","rot":1},{"at":19,"kind":"bridge","rot":1},{"at":20,"kind":"straight","rot":1},{"at":21,"kind":"straight","rot":1},{"at":22,"kind":"straight","rot":1},{"at":23,"kind":"straight","rot":1}]}',
    // A loop of four curves, a switch set to its side branch, and one of every other piece, on river and hill too.
    '{"done":1,"table":[{"at":0,"kind":"curve","rot":1},{"at":1,"kind":"curve","rot":2},{"at":8,"kind":"curve","rot":0},{"at":9,"kind":"curve","rot":3},{"at":12,"kind":"switch","rot":2,"to":1},{"at":13,"kind":"chime","rot":0},{"at":29,"kind":"tunnel","rot":1},{"at":32,"kind":"straight","rot":3},{"at":35,"kind":"bridge","rot":0},{"at":39,"kind":"cottage","rot":0}]}',
    // Lessons not begun, a few pieces, straight pieces turned past their second way round.
    '{"done":0,"table":[{"at":3,"kind":"straight","rot":2},{"at":20,"kind":"switch","rot":0,"to":0},{"at":33,"kind":"curve","rot":3}]}',
  ];

  it('a fixture of strings saved by today\'s build loads piece for piece', () => {
    for (const text of savedByTodaysBuild) {
      const save = parseTrain(JSON.parse(text))!;
      // The fixture is in today's form: today's table reads it and writes the same string.
      expect(JSON.stringify(new TrainTable(save).save())).toBe(text);
      const t = openTable(save.table);
      expect(tablePieces(t)).toEqual(save.table);
      expect(JSON.stringify({ done: save.done, table: tablePieces(t) })).toBe(text);
      expect(t.board.tiles).toEqual(new TrainTable(save).board.tiles);
    }
  });

  it('a table built with these rules is read by today\'s parseTrain and today\'s table, piece for piece', () => {
    const t = openTable();
    slide(t, [0, 1, 9, 8, 0]);
    taps(t, row(3, 1, 6));
    press(t, 'switch', sq(3, 3));
    press(t, 'track', sq(3, 3));
    press(t, 'turn', sq(3, 3));
    press(t, 'bridge', sq(4, 3));
    press(t, 'tunnel', 32);
    press(t, 'chime', 39);
    press(t, 'cottage', 7);
    press(t, 'turn', sq(6, 3));
    press(t, 'track', sq(6, 4));
    const text = JSON.stringify({ done: 2, table: tablePieces(t) });
    const read = parseTrain(JSON.parse(text))!;
    expect(read.table).toEqual(tablePieces(t));
    expect(new TrainTable(read).save()).toEqual({ done: 2, table: tablePieces(t) });
    expect(new TrainTable(read).board.tiles).toEqual(t.board.tiles);
  });
});

describe('beside today\'s rules, with no screen (AC11)', () => {
  const source = readFileSync(new URL('../../src/core/lantern/trainPress.ts', import.meta.url), 'utf8');
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

  it('imports today\'s train rules and nothing else: no Phaser, no DOM', () => {
    expect([...code.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1])).toEqual(['./train']);
    expect(code).not.toMatch(/\bimport\s*\(|\brequire\s*\(/);
    expect(code).not.toMatch(/\b(document|window|navigator|localStorage|HTMLElement|Phaser)\b/);
  });

  it('has no timer, no clock and no dice: a press acts when the finger lands, and the same press always does the same', () => {
    expect(code).not.toMatch(/\b(setTimeout|setInterval|requestAnimationFrame|performance|Date)\b/);
    expect(code).not.toMatch(/Math\s*\.\s*random|\bcrypto\b/);
  });

  it('never changes a lesson\'s pieces, and leaves the lessons\' own data alone', () => {
    const levels = JSON.stringify(LEVELS);
    for (const done of [0, 1]) {
      const lesson = new TrainTable({ done, table: [] }).board;
      const byHand = new Set<number>();
      const t: FreeTable = { board: { ...lesson, tiles: lesson.tiles.map((c) => c && { ...c }), byHand }, byHand, steps: [] };
      const fixed = () => JSON.stringify(t.board.tiles.map((c) => (c?.fixed ? c : null)));
      const before = fixed();
      const all = t.board.tiles.map((_, at) => at);
      for (const hand of hands) for (const at of all) if (t.board.tiles[at]?.fixed) expect(press(t, hand, at)).toMatchObject({ did: 'answer', answer: 'wobble' });
      slide(t, all);
      slide(t, all.slice().reverse());
      const rubbed = rubPath(t, all);
      expect(rubbed.skipped.every((s) => s.why === 'held')).toBe(true);
      expect(rubbed.skipped.length).toBeGreaterThan(0);
      taps(t, all);
      sweep(t);
      expect(fixed()).toBe(before);
      for (let step = undo(t); step; step = undo(t)) expect(fixed()).toBe(before);
    }
    expect(JSON.stringify(LEVELS)).toBe(levels);
  });

  it('a lesson\'s stop is never turned, bent, clicked or carried, with or without its fixed mark', () => {
    for (const fixed of [true, false]) {
      // A cabin standing upright, joined to nothing, with loose track about.
      const make = () => {
        const t = openTable([piece(sq(1, 2), 'straight', 1)]);
        t.board.tiles[sq(3, 2)] = fixed ? { kind: 'cabin', rot: 1, fixed: true } : { kind: 'cabin', rot: 1 };
        return t;
      };
      const cabin = (t: FreeTable) => JSON.stringify(t.board.tiles[sq(3, 2)]);
      const was = cabin(make());
      // Track tapped beside it lies as a lone piece lies: the cabin is not counted on to turn.
      const tap = make();
      press(tap, 'track', sq(4, 2));
      expect(cabin(tap)).toBe(was);
      expect(tap.board.tiles[sq(4, 2)]).toEqual({ kind: 'straight', rot: 0 });
      // A line drawn across it and lifted beside it.
      const line = make();
      slide(line, row(2, 2, 5));
      slide(line, [sq(3, 0), sq(3, 1)]);
      expect(cabin(line)).toBe(was);
      // Click-together: only her own pieces turn.
      const click = make();
      click.board.tiles[sq(2, 2)] = { kind: 'straight', rot: 1 };
      expect(clickTogether(click).turned).toEqual([sq(1, 2), sq(2, 2)]);
      expect(cabin(click)).toBe(was);
      expect(tablePieces(click).map((p) => p.at)).toEqual([sq(1, 2), sq(2, 2)]);
    }
  });
});

describe('300 random press sequences (the story\'s risk)', () => {
  it('never throw, never leave two pieces on one square, never change a piece with two joins except by the Turn tool, the Rubber or a replacement, never change the square under a moving engine or a hand-turned piece, and always save in today\'s form', () => {
    const faults: string[] = [];
    for (let seed = 1; seed <= 300; seed++) {
      const rng = seededRng(seed);
      const int = (n: number) => Math.floor(rng() * n);
      // Every third child comes back to a table an older build saved, laid any way round.
      const t = seed % 3 === 0 ? anyTable(rng) : openTable();
      const walk = () => {
        const path = [int(40)];
        for (let n = int(9); n > 0; n--) path.push(rng() < 0.1 ? int(44) - 2 : neighbour(t.board, path.at(-1)!, dirs[int(4)]) ?? path.at(-1)!);
        return path;
      };
      let line: { step: UndoStep; path: number[] } | undefined;
      for (let n = 0; n < 60; n++) {
        const where = `seed ${seed}, action ${n}`;
        const before = t.board.tiles.map((tile) => (tile ? tile.kind + tile.rot + (tile.to ?? '') : '-'));
        /** A square's piece and its turn, without the way a switch is set: a flip is allowed under the engine. */
        const rails = (at: number) => { const tile = t.board.tiles[at]; return tile ? tile.kind + tile.rot : '-'; };
        const firm = new Set<number>();
        t.board.tiles.forEach((tile, at) => { if (tile && joins(t.board, at) >= 2) firm.add(at); });
        const marked = new Set(t.byHand);
        /** Squares this action may change though the piece there has two joins, or is hers. */
        const hers = new Set<number>();
        let all = false;
        const r = rng();
        const engine = r < 0.1 ? { at: int(40), moving: false } : r < 0.3 ? { at: int(40), moving: true } : undefined;
        const under = engine?.moving ? rails(engine.at) : '';
        const roll = rng();
        let what = '';
        try {
          if (roll < 0.5) {
            const hand = hands[int(hands.length)];
            const at = int(42) - 1;
            what = `press ${hand} on ${at}`;
            // The square she presses is hers to turn, lift, replace or flip. (Track on track changes nothing: a test above.)
            hers.add(at);
            press(t, hand, at, engine);
          } else if (roll < 0.7) {
            // Half the time the finger carries on the line it drew last, and sometimes it lifts.
            const carry = rng() < 0.5 ? line : undefined;
            const more = walk();
            const path = carry ? [...carry.path, ...more.map((at) => neighbour(t.board, carry.path.at(-1)!, dirs[at % 4]) ?? carry.path.at(-1)!)] : more;
            const lift = rng() < 0.4;
            what = `${lift ? 'endPath' : 'layPath'} ${path.join()}${carry ? ' carried on' : ''}`;
            // A line still being drawn may re-shape its own last piece, when that piece is in the middle of
            // the line: the finger came onto it from the square beside it. Its landing piece has no such leave
            // (ruling R19): with two joins it must stay.
            const tip = carry?.step.line?.tip;
            if (carry && tip !== undefined) {
              const walked = carry.path.filter((at, i, list) => at >= 0 && at < 40 && at !== list[i - 1]);
              const i = walked.lastIndexOf(tip);
              if (i > 0 && dirs.some((d) => neighbour(t.board, tip, d) === walked[i - 1])) hers.add(tip);
            }
            const drawn = (lift ? endPath : layPath)(t, path, carry?.step, engine);
            line = drawn.step && !lift ? { step: drawn.step, path } : undefined;
          } else if (roll < 0.78) {
            const path = walk();
            what = `rubPath ${path.join()}`;
            path.forEach((at) => hers.add(at));
            rubPath(t, path, undefined, engine);
          } else if (roll < 0.82) {
            what = 'sweep';
            all = true;
            sweep(t);
          } else if (roll < 0.94) {
            what = 'undo';
            all = true;
            const steps = t.steps.length;
            const undone = undo(t, engine);
            if (undone?.refused && (t.steps.length !== steps || undone.changes.length)) faults.push(`${where}: a refused Undo changed something`);
            if (undone && !undone.refused && t.steps.length !== steps - 1) faults.push(`${where}: Undo did not take its step off the list`);
          } else {
            what = 'clickTogether';
            const had = t.board.tiles.some((tile, at) => tile && joins(t.board, at) > 0);
            const clicked = clickTogether(t);
            if (had !== (clicked.why === 'runs')) faults.push(`${where}: click-together said ${clicked.why} though ${had ? 'a' : 'no'} track was two squares long`);
            if ((clicked.why === 'clicked') !== clicked.turned.length > 0) faults.push(`${where}: click-together said ${clicked.why} and turned ${clicked.turned.length}`);
          }
        } catch (e) {
          faults.push(`${where}: ${what} threw ${String(e)}`);
          break;
        }
        const say = (fault: string) => faults.push(`${where}: ${what}: ${fault}`);
        const now = t.board.tiles.map((tile) => (tile ? tile.kind + tile.rot + (tile.to ?? '') : '-'));
        if (t.board.tiles.length !== 40) say('the table is not 40 squares');
        t.board.tiles.forEach((tile, at) => {
          if (!tile) return;
          if (!(pieces as readonly string[]).includes(tile.kind)) say(`square ${at} holds ${tile.kind}`);
          if (![0, 1, 2, 3].includes(tile.rot)) say(`square ${at} is turned ${tile.rot}`);
          if ((tile.kind === 'switch') !== (tile.to !== undefined)) say(`square ${at}: a ${tile.kind} set to ${tile.to}`);
        });
        for (const at of t.byHand) if (!t.board.tiles[at]) say(`a hand-turn mark on empty square ${at}`);
        if (t.steps.length > UNDO_STEPS) say(`${t.steps.length} Undo steps`);
        if (!all) {
          for (const at of firm) if (!hers.has(at) && now[at] !== before[at]) say(`square ${at} had two joins and changed from ${before[at]} to ${now[at]}`);
          for (const at of marked) if (!hers.has(at) && now[at] !== before[at]) say(`square ${at} was turned by her hand and changed from ${before[at]} to ${now[at]}`);
        }
        // Only New table may change the square under a moving engine (and a flip, which changes no rail). Undo may
        // not. (GO's click-together is called only when no train can run, so it is given no engine.)
        if (engine?.moving && what !== 'sweep' && what !== 'clickTogether' && rails(engine.at) !== under) say(`square ${engine.at} is under the moving engine and changed from ${before[engine.at]} to ${now[engine.at]}`);
        // One piece a square, in today's save form.
        const saved = tablePieces(t);
        if (new Set(saved.map((p) => p.at)).size !== saved.length) say('two pieces on one square');
        const read = parseTrain(JSON.parse(JSON.stringify({ done: 2, table: saved })));
        if (JSON.stringify(read?.table) !== JSON.stringify(saved)) say('parseTrain does not read the table back piece for piece');
        if (saved.length !== t.board.tiles.filter(Boolean).length) say('a piece is missing from the save');
        if (faults.length > 20) break;
      }
      if (faults.length > 20) break;
    }
    expect(faults).toEqual([]);
  });

  it('Undo all the way back gives the table she started with, whatever was done and with two fingers drawing', () => {
    let wrong = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const rng = seededRng(seed);
      const int = (n: number) => Math.floor(rng() * n);
      const t = seed % 2 ? anyTable(rng) : openTable();
      const start = whole(t);
      const fingers: { path: number[]; step?: UndoStep }[] = [{ path: [int(40)] }, { path: [int(40)] }];
      // Fewer things than the list keeps, so every one can be taken back.
      for (let n = 0; n < 60 && t.steps.length < UNDO_STEPS - 1; n++) {
        const roll = rng();
        if (roll < 0.6) {
          const f = fingers[int(2)];
          f.path.push(neighbour(t.board, f.path.at(-1)!, dirs[int(4)]) ?? f.path.at(-1)!);
          f.step = layPath(t, f.path, f.step).step ?? f.step;
        } else if (roll < 0.7) {
          const f = fingers[int(2)];
          endPath(t, f.path, f.step);
          f.path = [int(40)];
          f.step = undefined;
        } else if (roll < 0.95) press(t, hands[int(hands.length)], int(40));
        else clickTogether(t);
      }
      while (undo(t)) wrong += 0;
      if (whole(t) !== start) wrong++;
    }
    expect(wrong).toBe(0);
  });
});

describe('a child at the table: what joins up (seeded; the numbers are printed for the report)', () => {
  const SEED = 20261226;

  it('a ring tapped in order closes: 3 by 3, 2 by 2 and 4 by 3, anywhere on the table, from any square, either way round', () => {
    for (const [wide, high] of [[3, 3], [2, 2], [4, 3]]) {
      for (let x = 0; x + wide <= 8; x++) {
        for (let y = 0; y + high <= 5; y++) {
          const squares = round(x, y, wide, high);
          for (let from = 0; from < squares.length; from++) {
            for (const way of [squares, squares.slice().reverse()]) {
              const t = openTable();
              taps(t, [...way.slice(from), ...way.slice(0, from)]);
              expect(ring(t.board, squares.length), `${wide} by ${high} at ${x},${y} from square ${from}`).toBe(true);
            }
          }
        }
      }
    }
  });

  it('an L tapped along, then down, is one joined track at all four corners, in either order of its arms', () => {
    const arms: [number[], number[]][] = [
      [row(1, 1, 3), [sq(3, 2), sq(3, 3)]],
      [row(1, 3, 5).reverse(), [sq(3, 2), sq(3, 3)]],
      [row(3, 4, 6), [sq(6, 2), sq(6, 1)]],
      [row(3, 4, 6).reverse(), [sq(4, 2), sq(4, 1)]],
    ];
    for (const [along, down] of arms) {
      const t = openTable();
      taps(t, [...along, ...down]);
      expect(bits(t.board), picture(t).join('\n')).toEqual([5]);
      expect(journey(t.board)!.path).toHaveLength(5);
      // The arm that goes up or down first, toward the corner, then the row away from it.
      const o = openTable();
      taps(o, [...down.slice().reverse(), ...along.slice().reverse()]);
      expect(bits(o.board), picture(o).join('\n')).toEqual([5]);
    }
  });

  it('prints how a ring tapped in scrambled order, a covered table and twelve random taps join up', () => {
    const mean = (list: number[]) => Math.round((list.reduce((a, b) => a + b, 0) / list.length) * 10) / 10;
    const lines: string[] = [`child's-eye numbers, seed ${SEED}`];
    const rings: [string, number[]][] = [['3 by 3', round(4, 1, 3, 3)], ['2 by 2', round(5, 1, 2, 2)], ['4 by 3', round(3, 1, 4, 3)]];
    rings.forEach(([name, squares], n) => {
      const rng = seededRng(SEED + n);
      let closed = 0, one = 0;
      for (let i = 0; i < 200; i++) {
        const t = openTable();
        taps(t, shuffled(squares, rng));
        if (ring(t.board, squares.length)) closed++;
        if (bits(t.board).length === 1) one++;
      }
      lines.push(`a ring ${name} tapped in scrambled order, 200 tries (seed ${SEED + n}): ${closed} close; ${one} are one joined track`);
      // Every square of these rings has only its two ring neighbours beside it, so any order closes.
      expect(closed, name).toBe(200);
    });
    {
      const rng = seededRng(SEED + 10);
      const all = Array.from({ length: 40 }, (_, at) => at);
      const count: number[] = [], biggest: number[] = [], alone: number[] = [];
      for (let i = 0; i < 300; i++) {
        const t = openTable();
        taps(t, shuffled(all, rng));
        const b = bits(t.board);
        count.push(b.length);
        biggest.push(b[0]);
        alone.push(b.filter((size) => size === 1).length);
      }
      lines.push(`the table covered in random order, 300 tries (seed ${SEED + 10}): ${mean(count)} separate bits; the biggest is ${mean(biggest)} of 40; ${mean(alone)} pieces joined to nothing`);
      expect(mean(biggest)).toBeGreaterThan(10);
    }
    {
      const rng = seededRng(SEED + 20);
      const all = Array.from({ length: 40 }, (_, at) => at);
      const count: number[] = [], biggest: number[] = [], alone: number[] = [];
      for (let i = 0; i < 300; i++) {
        const t = openTable();
        taps(t, shuffled(all, rng).slice(0, 12));
        const b = bits(t.board);
        count.push(b.length);
        biggest.push(b[0]);
        alone.push(b.filter((size) => size === 1).length);
      }
      lines.push(`12 random taps, 300 tries (seed ${SEED + 20}): ${mean(count)} separate bits; the biggest is ${mean(biggest)}; ${mean(alone)} pieces joined to nothing`);
    }
    // Rings two squares high (ruling R23). Printed, not asserted. Tapped round, the first four squares of such
    // a ring are themselves a ring of four, and the game closes that; the rest then lie as a short line beside
    // it. The taps do not say which ring she meant. A drawn line closes every one of these.
    const low: [number, number][] = [[3, 2], [4, 2], [5, 2], [2, 3]];
    low.forEach(([wide, high], n) => {
      const squares = round(1, 1, wide, high);
      let inOrder = 0, orders = 0;
      for (let from = 0; from < squares.length; from++) {
        for (const way of [squares, squares.slice().reverse()]) {
          const t = openTable();
          taps(t, [...way.slice(from), ...way.slice(0, from)]);
          orders++;
          if (ring(t.board, squares.length)) inOrder++;
        }
      }
      const rng = seededRng(SEED + 30 + n);
      let scrambled = 0;
      for (let i = 0; i < 200; i++) {
        const t = openTable();
        taps(t, shuffled(squares, rng));
        if (ring(t.board, squares.length)) scrambled++;
      }
      const drawn = openTable();
      slide(drawn, squares);
      lines.push(`a ring ${wide} by ${high}: tapped round from each square, each way, ${inOrder} of ${orders} close; scrambled, 200 tries (seed ${SEED + 30 + n}), ${scrambled} close; drawn, it ${ring(drawn.board, squares.length) ? 'closes' : 'does not close'}`);
    });
    console.log(lines.join('\n'));
    expect(lines).toHaveLength(10);
  });
});
