// @vitest-environment node
// These rules have no screen, so their tests run without a page.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { seededRng } from '../../src/core/activities/rules';
import { dirs, edges, fit, joined, journey, LEVELS, looseEnds, neighbour, parseTrain, pieces, TrainTable, type Board, type SavedPiece } from '../../src/core/lantern/train';
import { clickTogether, hands, layPath, openTable, press, rubPath, specials, sweep, tablePieces, undo, UNDO_STEPS, withCorners, type FreeTable, type Hand, type UndoStep } from '../../src/core/lantern/trainPress';

/** A square of the free table (8 by 5): column x, row y, both from 0. */
const sq = (x: number, y: number) => y * 8 + x;
/** The squares of row y from column `from` to column `to`. */
const row = (y: number, from = 0, to = 7) => Array.from({ length: to - from + 1 }, (_, n) => sq(from + n, y));
const piece = (at: number, kind: SavedPiece['kind'], rot = 0, to?: 0 | 1): SavedPiece => (to === undefined ? { at, kind, rot } : { at, kind, rot, to });
/** What lies on each square, as kind and turn: 'straight0', 'curve2', or '-' for nothing. */
const look = (t: FreeTable, squares: number[]) => squares.map((i) => { const p = t.board.tiles[i]; return p ? `${p.kind}${p.rot}` : '-'; });
/** The whole table and its hand-turn marks as one string, to see that nothing changed. */
const whole = (t: FreeTable) => JSON.stringify([t.board.tiles, [...t.byHand].sort((a, b) => a - b)]);
const count = (t: FreeTable) => t.board.tiles.filter(Boolean).length;
/** How many of a piece's ends meet another piece's end. */
const joins = (b: Board, at: number) => edges(b.tiles[at]!).filter((d) => joined(b, at, d)).length;

const X = sq(2, 2);

describe('the press table (design 3.2): what is on the square by what is in her hand', () => {
  it('nothing on the square, Track in hand: lays track', () => {
    const t = openTable();
    expect(press(t, 'track', X)).toMatchObject({ did: 'laid', at: X, kind: 'straight', changed: [X] });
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
    expect(press(t, 'turn', X)).toMatchObject({ did: 'no-piece', at: X, tool: 'turn', changed: [] });
    expect(whole(t)).toBe(before);
    expect(t.steps).toHaveLength(0);
  });

  it('nothing on the square, Rubber in hand: the Rubber picture blinks at her finger and nothing changes', () => {
    const t = openTable([piece(sq(5, 1), 'chime')]);
    const before = whole(t);
    expect(press(t, 'rubber', X)).toMatchObject({ did: 'no-piece', at: X, tool: 'rubber', changed: [] });
    expect(whole(t)).toBe(before);
    expect(t.steps).toHaveLength(0);
  });

  it('plain track on the square, Track in hand: it wobbles; nothing changes', () => {
    for (const kind of ['straight', 'curve'] as const) {
      const t = openTable([piece(X, kind, 1)]);
      const before = whole(t);
      // A second, third and fourth tap never turn it or lay over it.
      for (let n = 0; n < 4; n++) expect(press(t, 'track', X)).toMatchObject({ did: 'answer', answer: 'wobble', at: X, changed: [] });
      expect(whole(t)).toBe(before);
      expect(t.steps).toHaveLength(0);
    }
  });

  it('plain track on the square, a special piece in hand: the piece takes its place (a cottage does not: the track wobbles)', () => {
    for (const kind of ['switch', 'bridge', 'tunnel', 'chime'] as const) {
      for (const under of ['straight', 'curve'] as const) {
        const t = openTable([piece(X, under)]);
        expect(press(t, kind, X)).toMatchObject({ did: 'laid', at: X, kind, over: under });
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
    expect(press(t, 'cottage', X)).toMatchObject({ did: 'answer', answer: 'wobble', at: X, changed: [] });
    expect(whole(t)).toBe(before);
    expect(t.steps).toHaveLength(0);
  });

  it('plain track on the square, Turn in hand: a quarter turn', () => {
    const t = openTable([piece(X, 'curve', 0)]);
    expect(press(t, 'turn', X)).toMatchObject({ did: 'turned', at: X, changed: [X] });
    expect(t.board.tiles[X]).toEqual({ kind: 'curve', rot: 1 });
    expect(t.steps).toHaveLength(1);
  });

  it('plain track on the square, Rubber in hand: lifts it', () => {
    const t = openTable([piece(X, 'straight', 1), piece(sq(5, 1), 'chime')]);
    expect(press(t, 'rubber', X)).toMatchObject({ did: 'lifted', at: X, kind: 'straight', changed: [X] });
    expect(t.board.tiles[X]).toBeNull();
    expect(count(t)).toBe(1);
    expect(t.steps).toHaveLength(1);
  });

  it('a special piece on the square, Track in hand: its own answer', () => {
    const t = openTable([piece(10, 'switch', 0, 0), piece(12, 'chime'), piece(14, 'cottage'), piece(26, 'bridge'), piece(28, 'tunnel')]);
    const before = whole(t);
    expect(press(t, 'track', 10)).toMatchObject({ did: 'answer', answer: 'flip', at: 10, changed: [10] });
    expect(t.board.tiles[10]).toEqual({ kind: 'switch', rot: 0, to: 1 });
    expect(press(t, 'track', 12)).toMatchObject({ did: 'answer', answer: 'ring', changed: [] });
    expect(press(t, 'track', 14)).toMatchObject({ did: 'answer', answer: 'door', changed: [] });
    expect(press(t, 'track', 26)).toMatchObject({ did: 'answer', answer: 'wobble', changed: [] });
    expect(press(t, 'track', 28)).toMatchObject({ did: 'answer', answer: 'wobble', changed: [] });
    // Track never takes a special piece's place.
    expect(look(t, [10, 12, 14, 26, 28])).toEqual(['switch0', 'chime0', 'cottage0', 'bridge0', 'tunnel0']);
    expect(press(t, 'track', 10)).toMatchObject({ did: 'answer', answer: 'flip' });
    expect(whole(t)).toBe(before);
    // Only the two flips changed anything.
    expect(t.steps.map((s) => s.kind)).toEqual(['flip', 'flip']);
  });

  it('a special piece on the square, a special piece in hand: the same kind gives its own answer, another kind takes its place', () => {
    const answers = { switch: 'flip', chime: 'ring', cottage: 'door', bridge: 'wobble', tunnel: 'wobble' } as const;
    for (const kind of specials) {
      const t = openTable([piece(X, kind, 0, kind === 'switch' ? 0 : undefined)]);
      expect(press(t, kind, X)).toMatchObject({ did: 'answer', answer: answers[kind], at: X });
      expect(t.board.tiles[X]!.kind).toBe(kind);
      expect(count(t)).toBe(1);
      for (const other of specials.filter((k) => k !== kind)) {
        const o = openTable([piece(X, kind, 0, kind === 'switch' ? 1 : undefined)]);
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
    expect(press(t, 'turn', 14)).toMatchObject({ did: 'answer', answer: 'door', changed: [] });
    expect(t.board.tiles[14]).toEqual({ kind: 'cottage', rot: 0 });
    expect(t.byHand.has(14)).toBe(false);
    expect(t.steps).toHaveLength(4);
  });

  it('a special piece on the square, Rubber in hand: lifts it', () => {
    for (const kind of specials) {
      const t = openTable([piece(X, kind, 0, kind === 'switch' ? 1 : undefined)]);
      expect(press(t, 'rubber', X)).toMatchObject({ did: 'lifted', at: X, kind, changed: [X] });
      expect(count(t)).toBe(0);
      expect(t.steps).toHaveLength(1);
    }
  });

  /** The engine stands on the square: whatever lies under it, the press starts the train and changes nothing. */
  const standing = (hand: Hand) => {
    for (const under of [[], [piece(X, 'straight')], [piece(X, 'curve', 2)], [piece(X, 'switch', 0, 0)], [piece(X, 'chime')]]) {
      const t = openTable(under);
      const before = whole(t);
      expect(press(t, hand, X, { at: X, moving: false })).toMatchObject({ did: 'go', at: X, changed: [] });
      expect(whole(t)).toBe(before);
      expect(t.steps).toHaveLength(0);
    }
  };
  it('the engine, standing, Track in hand: the train goes', () => standing('track'));
  it('the engine, standing, a special piece in hand: the train goes', () => specials.forEach(standing));
  it('the engine, standing, Turn in hand: the train goes', () => standing('turn'));
  it('the engine, standing, Rubber in hand: the train goes', () => standing('rubber'));

  it('the moving engine is not a button: a press on its square acts on the square, but the Rubber cannot lift it', () => {
    const t = openTable([piece(X, 'switch', 0, 0), piece(X + 1, 'straight')]);
    const engine = { at: X, moving: true };
    expect(press(t, 'track', X, engine)).toMatchObject({ did: 'answer', answer: 'flip' });
    expect(press(t, 'turn', X, engine)).toMatchObject({ did: 'turned' });
    expect(press(t, 'track', sq(6, 4), { at: sq(6, 4), moving: true })).toMatchObject({ did: 'laid' });
    const before = whole(t);
    expect(press(t, 'rubber', X, engine)).toMatchObject({ did: 'answer', answer: 'wobble', at: X, changed: [] });
    expect(whole(t)).toBe(before);
    // A standing engine elsewhere, or a moving one that has passed, does not stop the Rubber.
    expect(press(t, 'rubber', X, { at: X + 1, moving: true })).toMatchObject({ did: 'lifted', kind: 'switch' });
  });

  it('a press off the table does nothing and does not throw', () => {
    const t = openTable([piece(X, 'straight')]);
    const before = whole(t);
    for (const at of [-1, 40, 99, 2.5, Number.NaN]) for (const hand of hands) expect(press(t, hand, at)).toMatchObject({ did: 'off', changed: [] });
    expect(whole(t)).toBe(before);
    expect(t.steps).toHaveLength(0);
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

  it('a cottage in hand never cuts a line of plain track; any other special piece joins the line in its place', () => {
    const line = () => {
      const t = openTable();
      for (const at of row(2, 1, 5)) press(t, 'track', at);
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
    }
  });
});

describe('the game gives track its shape, by first aid\'s fit (AC3)', () => {
  it('a tapped row is a line, at the table\'s edges too, and from either end', () => {
    for (const y of [0, 2, 4]) {
      const t = openTable();
      for (const at of row(y)) expect(press(t, 'track', at).did).toBe('laid');
      expect(look(t, row(y))).toEqual(Array(8).fill('straight0'));
      expect(looseEnds(t.board)).toBe(2);
      expect(journey(t.board)).toEqual({ path: row(y), loop: false });
    }
    const back = openTable();
    for (const at of row(1).reverse()) press(back, 'track', at);
    expect(look(back, row(1))).toEqual(Array(8).fill('straight0'));
    // A second row under the first is a line of its own.
    const two = openTable();
    for (const at of [...row(0), ...row(1)]) press(two, 'track', at);
    expect(look(two, [...row(0), ...row(1)])).toEqual(Array(16).fill('straight0'));
  });

  it('a tapped column stands as a line', () => {
    const t = openTable();
    const col = [0, 1, 2, 3, 4].map((y) => sq(5, y));
    for (const at of col) press(t, 'track', at);
    expect(look(t, col)).toEqual(Array(5).fill('straight1'));
    expect(journey(t.board)!.path).toEqual(col);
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

  it('a new piece joins the track ends beside it, and a real join beats a loose neighbour', () => {
    // Her line on 16, 17, 18, and lone pieces above and below the next square. An upright piece there
    // would meet both lone pieces and leave her line; the real join wins.
    const t = openTable();
    for (const at of [11, 27, 16, 17, 18]) press(t, 'track', at);
    press(t, 'track', 19);
    expect(joined(t.board, 19, 'w')).toBe(true);
    expect(journey(t.board)!.path.slice(0, 4)).toEqual([16, 17, 18, 19]);
    // Its other end then goes to a loose piece it can reach, so here the track is a curve; the other lone piece is left.
    expect(look(t, [19, 27, 11])).toEqual(['curve2', 'straight1', 'straight0']);
    // A straight special piece there carries the line straight on and turns neither lone piece (first aid's case).
    for (const kind of ['bridge', 'tunnel', 'chime'] as const) {
      const b = openTable();
      for (const at of [11, 27, 16, 17, 18]) press(b, 'track', at);
      press(b, kind, 19);
      expect(journey(b.board)!.path).toEqual([16, 17, 18, 19]);
      expect(look(b, [11, 27])).toEqual(['straight0', 'straight0']);
    }
    // With no real join to make, the turn that meets the most loose pieces wins.
    const o = openTable();
    for (const at of [11, 27]) press(o, 'track', at);
    press(o, 'track', 19);
    expect(look(o, [11, 19, 27])).toEqual(['straight1', 'straight1', 'straight1']);
    expect(journey(o.board)!.path).toEqual([11, 19, 27]);
  });

  it('a loose piece beside it turns to meet it', () => {
    const t = openTable([piece(sq(2, 1), 'curve', 0)]);
    press(t, 'track', sq(2, 2));
    expect(t.board.tiles[sq(2, 2)]).toEqual({ kind: 'straight', rot: 1 });
    expect(edges(t.board.tiles[sq(2, 1)]!)).toContain('s');
    expect(looseEnds(t.board)).toBe(2);
    // A fence of upright pieces from an old save falls into line when track arrives at its end.
    const fence = openTable(row(2, 0, 3).map((at) => piece(at, 'straight', 1)));
    press(fence, 'track', sq(4, 2));
    expect(look(fence, row(2, 0, 4))).toEqual(Array(5).fill('straight0'));
  });

  it('a piece with two joins is never changed, and a piece that joins something is never turned', () => {
    const t = openTable();
    for (const at of row(1, 1, 3)) press(t, 'track', at);
    // Under her line: the new pieces cannot join it, and it stays as it lies.
    for (const at of row(2, 1, 3)) press(t, 'track', at);
    expect(look(t, row(1, 1, 3))).toEqual(['straight0', 'straight0', 'straight0']);
    expect(look(t, row(2, 1, 3))).toEqual(['straight0', 'straight0', 'straight0']);
    // Above it too, with every special piece.
    for (const kind of ['switch', 'bridge', 'tunnel', 'chime', 'cottage'] as const) press(t, kind, sq(2, 0));
    expect(look(t, row(1, 1, 3))).toEqual(['straight0', 'straight0', 'straight0']);
  });

  it('the turn the game gives track is first aid\'s fit for that shape, on any table', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const rng = seededRng(seed);
      const saved: SavedPiece[] = [];
      for (let at = 0; at < 40; at++) {
        if (rng() < 0.4) saved.push(piece(at, pieces[Math.floor(rng() * pieces.length)], Math.floor(rng() * 4)));
      }
      const t = openTable(saved);
      const at = t.board.tiles.findIndex((tile, i) => !tile && i >= Math.floor(rng() * 40));
      if (at < 0) continue;
      const was: Board = { ...t.board, tiles: t.board.tiles.map((c) => c && { ...c }) };
      press(t, 'track', at);
      const laid = t.board.tiles[at]!;
      expect(['straight', 'curve'], `seed ${seed}`).toContain(laid.kind);
      expect(laid.rot, `seed ${seed}`).toBe(fit(was, at, laid.kind));
    }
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
    for (const at of row(1, 1, 3)) press(o, 'track', at);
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

  it('a piece turned by hand is left alone by the fit for the rest of the visit', () => {
    const t = turned();
    expect(t.byHand.has(below)).toBe(true);
    expect(meets(t)).toBe(false);
    expect(look(t, [above, below])).toEqual(['straight0', 'straight0']);
    // Track laid beside it, and a line drawn past it, leave it too.
    const o = openTable();
    press(o, 'track', X);
    press(o, 'turn', X);
    press(o, 'track', X + 1);
    layPath(o, [X - 2, X - 1, X, X + 1, X + 2]);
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

describe('laying along a finger\'s path and rubbing along it (AC6)', () => {
  const bend = [sq(1, 1), sq(2, 1), sq(3, 1), sq(3, 2), sq(3, 3), sq(2, 3)];

  it('layPath lays track on each empty square of a path, joined along the path', () => {
    const t = openTable();
    const drawn = layPath(t, bend);
    expect(drawn.laid).toEqual(bend);
    expect(look(t, bend)).toEqual(['straight0', 'straight0', 'curve2', 'straight1', 'curve3', 'straight0']);
    expect(journey(t.board)).toEqual({ path: bend, loop: false });
    expect(looseEnds(t.board)).toBe(2);
    // Round a small block and back to the start: a loop.
    const loop = openTable();
    layPath(loop, [0, 1, 9, 8, 0]);
    expect(looseEnds(loop.board)).toBe(0);
    expect(journey(loop.board)).toEqual({ path: [0, 1, 9, 8, 0], loop: true });
  });

  it('squares that hold something are unchanged', () => {
    // On row 1: a cottage, a piece she turned upright, and one of an upright joined pair.
    const t = openTable([piece(sq(3, 1), 'cottage'), piece(sq(4, 1), 'straight', 0), piece(sq(5, 0), 'straight', 1), piece(sq(5, 1), 'straight', 1)]);
    press(t, 'turn', sq(4, 1));
    const held = [sq(3, 1), sq(4, 1), sq(5, 0), sq(5, 1)];
    const before = JSON.stringify(held.map((at) => t.board.tiles[at]));
    const drawn = layPath(t, row(1));
    expect(JSON.stringify(held.map((at) => t.board.tiles[at]))).toBe(before);
    expect(drawn.laid).toEqual([sq(0, 1), sq(1, 1), sq(2, 1), sq(6, 1), sq(7, 1)]);
    expect(count(t)).toBe(9);
    expect(t.byHand.has(sq(4, 1))).toBe(true);
    // The part of the path that was empty is one joined line.
    expect(look(t, row(1, 0, 2))).toEqual(['straight0', 'straight0', 'straight0']);
  });

  it('a finger that lands on the end of her line and slides on carries the line on', () => {
    const t = openTable();
    for (const at of row(2, 0, 2)) press(t, 'track', at);
    // The landing is a press on plain track: a wobble. Then the slide.
    expect(press(t, 'track', sq(2, 2)).did).toBe('answer');
    layPath(t, row(2, 2, 5));
    expect(journey(t.board)).toEqual({ path: row(2, 0, 5), loop: false });
  });

  it('a loose piece lying on the path turns to meet the line, as the fit turns it', () => {
    const t = openTable([piece(sq(3, 2), 'straight', 1)]);
    layPath(t, row(2, 1, 5));
    expect(look(t, row(2, 1, 5))).toEqual(Array(5).fill('straight0'));
    expect(journey(t.board)!.path).toEqual(row(2, 1, 5));
    // Loose pieces beside the path are not turned by a line that passes them.
    const o = openTable([piece(sq(3, 1), 'straight', 0), piece(sq(3, 3), 'straight', 0)]);
    layPath(o, row(2, 1, 5));
    expect(look(o, [sq(3, 1), sq(3, 3)])).toEqual(['straight0', 'straight0']);
    expect(journey(o.board)!.path).toEqual(row(2, 1, 5));
  });

  it('a drawn line is one Undo step', () => {
    const t = openTable([piece(sq(6, 4), 'chime')]);
    const before = whole(t);
    const drawn = layPath(t, bend);
    expect(t.steps).toHaveLength(1);
    expect(drawn.step).toBe(t.steps[0]);
    expect(undo(t)).toMatchObject({ kind: 'line' });
    expect(whole(t)).toBe(before);
    // A path that lays nothing is no step.
    layPath(t, [sq(6, 4)]);
    layPath(t, []);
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
    // Finger one slides down onto it: the lone piece turns to meet the line.
    layPath(t, [sq(4, 0), sq(4, 1), sq(4, 2)], one);
    expect(look(t, [sq(4, 0), sq(4, 1), sq(4, 2)])).toEqual(['straight1', 'straight1', 'straight1']);
    expect(t.steps).toHaveLength(2);
    // Undo takes back finger two's piece, then finger one's line. Nothing is left.
    undo(t);
    expect(look(t, [sq(4, 0), sq(4, 1), sq(4, 2)])).toEqual(['straight1', 'straight1', '-']);
    undo(t);
    expect(count(t)).toBe(0);
  });

  it('a path with gaps, repeats or squares off the table does not throw', () => {
    const t = openTable();
    const drawn = layPath(t, [sq(1, 1), sq(1, 1), sq(2, 1), sq(1, 1), -4, sq(6, 3), 77, sq(7, 4), sq(6, 3)]);
    expect(drawn.laid).toEqual([sq(1, 1), sq(2, 1), sq(6, 3), sq(7, 4)]);
    expect(joined(t.board, sq(1, 1), 'e')).toBe(true);
    expect(count(t)).toBe(4);
  });

  it('a slide from corner to corner lays pieces that cannot join; withCorners puts the corner square into the path', () => {
    const slant = [sq(0, 0), sq(1, 1), sq(2, 2), sq(3, 1)];
    const bare = openTable();
    layPath(bare, slant);
    expect(count(bare)).toBe(4);
    expect(journey(bare.board)!.path).toHaveLength(1);
    // No way yet: along the row first. After that: carry on the way the finger was going.
    const path = withCorners(bare.board, slant);
    expect(path).toEqual([sq(0, 0), sq(1, 0), sq(1, 1), sq(1, 2), sq(2, 2), sq(3, 2), sq(3, 1)]);
    const t = openTable();
    layPath(t, path);
    expect(journey(t.board)).toEqual({ path, loop: false });
    // A longer path keeps the corners it had, so it can be laid as the finger moves.
    for (let n = 1; n <= slant.length; n++) expect(path.slice(0, withCorners(t.board, slant.slice(0, n)).length)).toEqual(withCorners(t.board, slant.slice(0, n)));
    // Squares side by side, far apart, off the table or across the table's edge get nothing put between them.
    for (const plain of [[0, 1, 2, 10], [0, 20], [7, 8], [15, 24], [-1, 8], [31, 40]]) expect(withCorners(t.board, plain)).toEqual(plain);
  });

  it('rubPath lifts each piece on a path, as one Undo step', () => {
    const t = openTable([piece(sq(4, 1), 'cottage'), piece(sq(6, 1), 'switch', 0, 1), piece(sq(4, 4), 'chime')]);
    layPath(t, row(1));
    press(t, 'turn', sq(2, 1));
    const before = whole(t);
    const steps = t.steps.length;
    const rubbed = rubPath(t, row(1));
    expect(rubbed.lifted).toEqual(row(1));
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

  it('a rubbed line passes over the square the moving engine is on', () => {
    const t = openTable();
    layPath(t, row(3, 1, 5));
    const rubbed = rubPath(t, row(3, 1, 5), undefined, { at: sq(3, 3), moving: true });
    expect(rubbed.lifted).toEqual([sq(1, 3), sq(2, 3), sq(4, 3), sq(5, 3)]);
    expect(look(t, row(3, 1, 5))).toEqual(['-', '-', 'straight0', '-', '-']);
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
    layPath(t, [sq(2, 3), sq(3, 3), sq(4, 3), sq(4, 4)]);
    layPath(t, [sq(0, 3), sq(0, 4), sq(1, 4), sq(1, 3)]);
    expect(tablePieces(t).map((p) => p.kind).sort()).toEqual(['curve', 'curve', 'curve', 'curve', 'straight', 'straight', 'straight', 'straight']);
    // The second line's last piece met the first line's loose end, so the two are one track of eight.
    expect(journey(t.board)!.path).toHaveLength(8);
    expect(t.board.tiles[sq(3, 3)]).toEqual({ kind: 'straight', rot: 0 });
  });

  it('every special piece may lie on any ground too', () => {
    for (const kind of specials) {
      const t = openTable();
      for (const at of [3, 32, 0]) expect(press(t, kind, at)).toMatchObject({ did: 'laid', kind });
    }
  });
});

describe('Undo\'s list (AC8)', () => {
  it('one press, one drawn line, one rubbed line, one turn, one flip and one sweep are one step each', () => {
    const t = openTable([piece(sq(6, 0), 'switch', 0, 0)]);
    const marks: string[] = [whole(t)];
    const did = (kind: string) => {
      expect(t.steps.at(-1)!.kind).toBe(kind);
      expect(t.steps).toHaveLength(marks.length);
      marks.push(whole(t));
    };
    press(t, 'track', sq(1, 1));
    did('press');
    layPath(t, row(3, 1, 4));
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
    // Back through each, newest first.
    for (const kind of ['sweep', 'flip', 'turn', 'rub', 'line', 'press']) {
      marks.pop();
      expect(undo(t)).toMatchObject({ kind });
      expect(whole(t)).toBe(marks.at(-1));
    }
    expect(undo(t)).toBeUndefined();
  });

  it('undoing a press also puts back the neighbours the game turned', () => {
    const t = openTable([piece(sq(2, 1), 'curve', 0)]);
    const before = whole(t);
    const pressed = press(t, 'track', sq(2, 2));
    expect(pressed.changed).toEqual([sq(2, 1), sq(2, 2)]);
    expect(undo(t)).toMatchObject({ kind: 'press', changed: [sq(2, 1), sq(2, 2)] });
    expect(whole(t)).toBe(before);
  });

  it('a press that changes nothing is not a step', () => {
    const t = openTable([piece(X, 'straight'), piece(12, 'chime'), piece(14, 'cottage')]);
    press(t, 'track', X);
    press(t, 'cottage', X);
    press(t, 'track', 12);
    press(t, 'turn', 14);
    press(t, 'turn', 0);
    press(t, 'rubber', 0);
    press(t, 'track', X, { at: X, moving: false });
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
    // The first press fell off the list, so its piece stays.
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
    expect(sweep(t).changed).toEqual([0]);
    expect(sweep(t)).toEqual({ changed: [] });
    expect(sweep(t)).toEqual({ changed: [] });
    expect(t.steps).toHaveLength(1);
    for (let at = 8; at < 38; at++) press(t, 'track', at);
    for (let n = 0; n < 20; n++) undo(t);
    expect(t.board.tiles[0]).toEqual({ kind: 'chime', rot: 0 });
  });

  it('undoing a sweep brings the old table back, turned and set as it was, with its hand turns', () => {
    const t = openTable();
    for (const at of row(2, 0, 2)) press(t, 'track', at);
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

  it('the list is never saved', () => {
    const t = openTable();
    for (const at of row(2, 0, 4)) press(t, 'track', at);
    press(t, 'switch', sq(2, 2));
    press(t, 'turn', sq(4, 2));
    sweep(t);
    undo(t);
    expect(t.steps.length).toBeGreaterThan(0);
    const saved = tablePieces(t);
    for (const p of saved) expect(Object.keys(p).filter((k) => !['at', 'kind', 'rot', 'to'].includes(k))).toEqual([]);
    const text = JSON.stringify({ done: 2, table: saved });
    expect(text).not.toMatch(/step|undo|was|byHand/i);
    const again = openTable(parseTrain(JSON.parse(text))!.table);
    expect(again.steps).toEqual([]);
    expect(again.byHand.size).toBe(0);
    expect(undo(again)).toBeUndefined();
    expect(tablePieces(again)).toEqual(saved);
  });
});

describe('clickTogether, for GO when nothing can run (AC9)', () => {
  const fence = () => openTable(row(2).map((at) => piece(at, 'straight', 1)));

  it('a row of eight upright, unjoined straights becomes one line of eight', () => {
    const t = fence();
    expect(journey(t.board)!.path).toHaveLength(1);
    expect(clickTogether(t)).toEqual(row(2));
    expect(look(t, row(2))).toEqual(Array(8).fill('straight0'));
    expect(journey(t.board)).toEqual({ path: row(2), loop: false });
  });

  it('does nothing when some track is already two squares long', () => {
    const t = openTable([piece(0, 'straight', 0), piece(1, 'straight', 0), ...row(2).map((at) => piece(at, 'straight', 1))]);
    const before = whole(t);
    expect(clickTogether(t)).toEqual([]);
    expect(whole(t)).toBe(before);
  });

  it('does nothing with fewer than two pieces', () => {
    const empty = openTable();
    expect(clickTogether(empty)).toEqual([]);
    const one = openTable([piece(X, 'curve', 2)]);
    expect(clickTogether(one)).toEqual([]);
    expect(one.board.tiles[X]).toEqual({ kind: 'curve', rot: 2 });
  });

  it('works in reading order: each loose piece turns to meet a neighbour', () => {
    // An upright piece with a flat one below it and an upright one to its right: the first in reading order chooses.
    const t = openTable([piece(sq(2, 1), 'straight', 1), piece(sq(3, 1), 'straight', 1), piece(sq(6, 3), 'curve', 0), piece(sq(6, 4), 'straight', 0)]);
    clickTogether(t);
    expect(look(t, [sq(2, 1), sq(3, 1)])).toEqual(['straight0', 'straight0']);
    expect(joined(t.board, sq(6, 3), 's')).toBe(true);
    // Pieces with nothing beside them stay as they lie.
    const apart = openTable([piece(0, 'straight', 1), piece(18, 'curve', 3), piece(39, 'cottage')]);
    const before = whole(apart);
    expect(clickTogether(apart)).toEqual([]);
    expect(whole(apart)).toBe(before);
  });

  it('hand-turned pieces are not changed', () => {
    const t = openTable(row(2, 2, 4).map((at) => piece(at, 'straight', 1)));
    press(t, 'turn', sq(3, 2));
    press(t, 'turn', sq(3, 2));
    const before = whole(t);
    // The middle piece is hers and upright; the two beside it have nothing to meet.
    expect(clickTogether(t)).toEqual([]);
    expect(whole(t)).toBe(before);
    // Turned flat by her hand, it stays as she set it and the others turn to meet it.
    press(t, 'turn', sq(3, 2));
    expect(clickTogether(t)).toEqual([sq(2, 2), sq(4, 2)]);
    expect(look(t, row(2, 2, 4))).toEqual(['straight0', 'straight0', 'straight0']);
    expect(t.byHand.has(sq(3, 2))).toBe(true);
  });

  it('a loose bridge, tunnel, chime or switch turns to meet as plain track does (the design\'s "loose pieces")', () => {
    const t = openTable([piece(sq(1, 2), 'straight', 1), piece(sq(2, 2), 'bridge', 1), piece(sq(3, 2), 'tunnel', 1), piece(sq(4, 2), 'chime', 1), piece(sq(5, 2), 'straight', 1)]);
    clickTogether(t);
    expect(journey(t.board)!.path).toEqual(row(2, 1, 5));
    // Kinds never change: a piece is turned, not swapped.
    expect(tablePieces(t).map((p) => p.kind)).toEqual(['straight', 'bridge', 'tunnel', 'chime', 'straight']);
  });

  it('is not one of Undo\'s steps: a later Undo takes back her own press and leaves the line clicked', () => {
    const t = fence();
    press(t, 'chime', sq(7, 0));
    clickTogether(t);
    expect(t.steps).toHaveLength(1);
    undo(t);
    expect(t.board.tiles[sq(7, 0)]).toBeNull();
    expect(look(t, row(2))).toEqual(Array(8).fill('straight0'));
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
    layPath(t, [0, 1, 9, 8, 0]);
    for (const at of row(3, 1, 6)) press(t, 'track', at);
    press(t, 'switch', sq(3, 3));
    press(t, 'track', sq(3, 3));
    press(t, 'turn', sq(3, 3));
    press(t, 'bridge', sq(4, 3));
    press(t, 'tunnel', 32);
    press(t, 'chime', 39);
    press(t, 'cottage', 7);
    press(t, 'turn', sq(6, 3));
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

  it('has no timer and no clock: a press acts when the finger lands', () => {
    expect(code).not.toMatch(/\b(setTimeout|setInterval|requestAnimationFrame|performance|Date)\b/);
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
      layPath(t, all);
      clickTogether(t);
      rubPath(t, all);
      sweep(t);
      expect(fixed()).toBe(before);
      for (let step = undo(t); step; step = undo(t)) expect(fixed()).toBe(before);
    }
    expect(JSON.stringify(LEVELS)).toBe(levels);
  });
});

describe('300 random press sequences (the story\'s risk)', () => {
  it('never throw, never leave two pieces on one square, never change a piece with two joins except by the Turn tool, the Rubber or a replacement, and always save in today\'s form', () => {
    const faults: string[] = [];
    for (let seed = 1; seed <= 300; seed++) {
      const rng = seededRng(seed);
      const int = (n: number) => Math.floor(rng() * n);
      const start: SavedPiece[] = [];
      // Every third child comes back to a table an older build saved, laid any way round.
      if (seed % 3 === 0) for (let at = 0; at < 40; at++) if (rng() < 0.3) start.push(piece(at, pieces[int(pieces.length)], int(4)));
      const t = openTable(parseTrain({ done: 2, table: start })?.table ?? []);
      const walk = () => {
        const path = [int(40)];
        for (let n = int(9); n > 0; n--) path.push(rng() < 0.1 ? int(44) - 2 : neighbour(t.board, path.at(-1)!, dirs[int(4)]) ?? path.at(-1)!);
        return path;
      };
      let line: UndoStep | undefined;
      for (let n = 0; n < 60; n++) {
        const where = `seed ${seed}, action ${n}`;
        const firm = new Map<number, string>();
        t.board.tiles.forEach((tile, at) => { if (tile && joins(t.board, at) >= 2) firm.set(at, tile.kind + tile.rot); });
        /** Squares this action may change though the piece there has two joins. */
        const hers = new Set<number>();
        let all = false;
        const roll = rng();
        let what = '';
        try {
          if (roll < 0.55) {
            const hand = hands[int(hands.length)];
            const at = int(42) - 1;
            const r = rng();
            const engine = r < 0.1 ? { at: int(40), moving: false } : r < 0.2 ? { at: int(40), moving: true } : undefined;
            what = `press ${hand} on ${at}`;
            if (hand !== 'track') hers.add(at);
            press(t, hand, at, engine);
          } else if (roll < 0.72) {
            // Half the time the finger carries on the line it drew last.
            const into = rng() < 0.5 ? line : undefined;
            const path = walk();
            what = `layPath ${path.join()}${into ? ' carried on' : ''}`;
            // A line still being drawn may re-shape the pieces it laid itself.
            if (into) for (const [at, was] of into.was) if (!was.tile) hers.add(at);
            line = layPath(t, path, into).step ?? line;
          } else if (roll < 0.8) {
            const path = walk();
            what = `rubPath ${path.join()}`;
            path.forEach((at) => hers.add(at));
            rubPath(t, path, undefined, rng() < 0.3 ? { at: int(40), moving: true } : undefined);
          } else if (roll < 0.84) {
            what = 'sweep';
            all = true;
            sweep(t);
          } else if (roll < 0.95) {
            what = 'undo';
            all = true;
            undo(t);
          } else {
            what = 'clickTogether';
            const had = t.board.tiles.some((tile, at) => tile && joins(t.board, at) > 0);
            const turned = clickTogether(t);
            if (had && turned.length) faults.push(`${where}: clicked together though a track was two squares long`);
          }
        } catch (e) {
          faults.push(`${where}: ${what} threw ${String(e)}`);
          break;
        }
        const say = (fault: string) => faults.push(`${where}: ${what}: ${fault}`);
        if (t.board.tiles.length !== 40) say('the table is not 40 squares');
        t.board.tiles.forEach((tile, at) => {
          if (!tile) return;
          if (!(pieces as readonly string[]).includes(tile.kind)) say(`square ${at} holds ${tile.kind}`);
          if (![0, 1, 2, 3].includes(tile.rot)) say(`square ${at} is turned ${tile.rot}`);
          if ((tile.kind === 'switch') !== (tile.to !== undefined)) say(`square ${at}: a ${tile.kind} set to ${tile.to}`);
        });
        for (const at of t.byHand) if (!t.board.tiles[at]) say(`a hand-turn mark on empty square ${at}`);
        if (t.steps.length > UNDO_STEPS) say(`${t.steps.length} Undo steps`);
        if (!all) for (const [at, was] of firm) {
          const tile = t.board.tiles[at];
          if (!hers.has(at) && (tile ? tile.kind + tile.rot : '-') !== was) say(`square ${at} had two joins and changed from ${was}`);
        }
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
});
