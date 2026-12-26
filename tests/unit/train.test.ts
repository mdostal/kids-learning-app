import { describe, expect, it } from 'vitest';
import { edges, emptyTable, fit, journey, LEVELS, loose, looseEnds, parseTrain, ride, settle, TrainTable, type Board } from '../../src/core/lantern/train';
import { Progress } from '../../src/core/progress';

const at = (x: number, y: number, cols = 6) => y * cols + x;
/** A square of the free table (8 by 5). */
const free = (x: number, y: number) => at(x, y, 8);

/** Play the lesson steps in order: lay each gap's piece, then set each switch. */
function finishLevel(t: TrainTable) {
  for (let g = t.goal; g; g = t.goal) {
    if (g.kind === 'flip') expect(t.flip(g.at)).toBe(true);
    else expect(t.place(g.kind, g.at)).toBe('laid');
  }
}

describe('track pieces', () => {
  it('turns its ends with the piece, and a switch keeps its trunk first', () => {
    expect(edges({ kind: 'curve', rot: 0 })).toEqual(['n', 'e']);
    expect(edges({ kind: 'curve', rot: 2 })).toEqual(['s', 'w']);
    expect(edges({ kind: 'straight', rot: 1 })).toEqual(['n', 's']);
    expect(edges({ kind: 'switch', rot: 1 })).toEqual(['n', 's', 'e']);
    expect(edges({ kind: 'cottage', rot: 0 })).toEqual([]);
  });

  it('fits a laid piece to its neighbours so a child never has to turn it', () => {
    const b = emptyTable();
    b.tiles[at(1, 1, 8)] = { kind: 'straight', rot: 1 };
    b.tiles[at(2, 2, 8)] = { kind: 'straight', rot: 0 };
    // Below the vertical piece and left of the horizontal one: the curve joins north and east.
    expect(fit(b, at(1, 2, 8), 'curve')).toBe(0);
    expect(fit(b, at(3, 2, 8), 'straight')).toBe(0);
    expect(fit(b, at(1, 0, 8), 'straight')).toBe(1);
  });
});

describe('the auto-turn', () => {
  const rots = (b: Board, squares: number[]) => squares.map((i) => b.tiles[i]!.rot);
  const row = (y: number) => Array.from({ length: 8 }, (_, x) => free(x, y));

  it('a row of straight pieces tapped from the table edge lies as one line', () => {
    for (const y of [0, 2, 4]) {
      const t = new TrainTable({ done: 2, table: [] });
      for (const i of row(y)) expect(t.place('straight', i)).toBe('laid');
      expect(rots(t.board, row(y))).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
      // Only the two ends of the line are loose.
      expect(looseEnds(t.board)).toBe(2);
    }
    // From the right edge inward, too.
    const t = new TrainTable({ done: 2, table: [] });
    for (const i of row(1).reverse()) t.place('straight', i);
    expect(looseEnds(t.board)).toBe(2);
  });

  it('a column tapped from the top edge stands as one line', () => {
    const t = new TrainTable({ done: 2, table: [] });
    const col = [0, 1, 2, 3, 4].map((y) => free(5, y));
    for (const i of col) t.place('straight', i);
    expect(rots(t.board, col)).toEqual([1, 1, 1, 1, 1]);
    expect(looseEnds(t.board)).toBe(2);
  });

  it('a piece that joins nothing is laid the way the rack shows it, at the edge or not', () => {
    const b = emptyTable();
    for (const i of [free(0, 2), free(7, 2), free(3, 0), free(3, 4), free(4, 2)]) {
      expect(fit(b, i, 'straight')).toBe(0);
      expect(fit(b, i, 'curve')).toBe(0);
    }
    // And it keeps the turn it has when it is fitted again with nothing to join.
    expect(fit(b, free(4, 2), 'curve', 3)).toBe(3);
  });

  it('turns a loose piece laid earlier to join the new neighbour', () => {
    const t = new TrainTable({ done: 2, table: [] });
    // A lone curve faces up and right. A straight laid below it: both turn to meet.
    t.place('curve', free(2, 1));
    expect(t.board.tiles[free(2, 1)]!.rot).toBe(0);
    t.place('straight', free(2, 2));
    expect(t.board.tiles[free(2, 2)]!.rot).toBe(1);
    expect(edges(t.board.tiles[free(2, 1)]!)).toContain('s');
    expect(looseEnds(t.board)).toBe(2);
  });

  it('never turns a piece that already joins something', () => {
    const t = new TrainTable({ done: 2, table: [] });
    t.place('straight', free(1, 1));
    t.place('straight', free(2, 1));
    // Below the joined pair: the new piece cannot join them, and they stay as they are.
    t.place('straight', free(1, 2));
    t.place('curve', free(2, 2));
    expect(rots(t.board, [free(1, 1), free(2, 1)])).toEqual([0, 0]);
    // The two new pieces joined each other instead.
    expect(edges(t.board.tiles[free(1, 2)]!)).toContain('e');
    expect(edges(t.board.tiles[free(2, 2)]!)).toContain('w');
  });

  it('a fence of upright pieces from an old save falls into line when a piece arrives at its end', () => {
    const fence = [0, 1, 2, 3].map((x) => ({ at: free(x, 2), kind: 'straight' as const, rot: 1 }));
    const t = new TrainTable({ done: 2, table: fence });
    expect(looseEnds(t.board)).toBe(8);
    t.place('straight', free(4, 2));
    expect(rots(t.board, [0, 1, 2, 3, 4].map((x) => free(x, 2)))).toEqual([0, 0, 0, 0, 0]);
    expect(looseEnds(t.board)).toBe(2);
  });

  it('a turn by hand is the child\'s own: the neighbours stay', () => {
    const t = new TrainTable({ done: 2, table: [] });
    t.place('straight', free(1, 1));
    t.place('straight', free(2, 1));
    expect(t.place('straight', free(2, 1))).toBe('turned');
    expect(rots(t.board, [free(1, 1), free(2, 1)])).toEqual([0, 1]);
  });

  it('a real join beats loose neighbours: a piece laid at the end of her line carries the line on', () => {
    // A line on 16, 17, 18 and lone pieces above and below the next square.
    const t = new TrainTable({ done: 2, table: [] });
    for (const i of [11, 27, 16, 17, 18]) t.place('straight', i);
    expect(t.place('straight', 19)).toBe('laid');
    expect(rots(t.board, [16, 17, 18, 19])).toEqual([0, 0, 0, 0]);
    // The strays were not turned to meet it, and the train runs her row.
    expect(rots(t.board, [11, 27])).toEqual([0, 0]);
    expect(journey(t.board)).toEqual({ path: [16, 17, 18, 19], loop: false });
    // The next piece joins the row as well.
    t.place('straight', 20);
    expect(journey(t.board)!.path).toEqual([16, 17, 18, 19, 20]);
    // The same with a bridge, a tunnel and a chime, which lie as a straight does.
    for (const kind of ['bridge', 'tunnel', 'chime'] as const) {
      const b = new TrainTable({ done: 2, table: [] });
      for (const i of [11, 27, 16, 17, 18]) b.place('straight', i);
      b.place(kind, 19);
      expect(journey(b.board)!.path).toEqual([16, 17, 18, 19]);
    }
  });

  it('with no real join to make, the turn that meets the most loose pieces still wins', () => {
    const t = new TrainTable({ done: 2, table: [] });
    for (const i of [11, 27]) t.place('straight', i);
    t.place('straight', 19);
    expect(rots(t.board, [11, 19, 27])).toEqual([1, 1, 1]);
    expect(journey(t.board)!.path).toEqual([11, 19, 27]);
  });

  it('a piece she turned by hand stays turned when a piece is laid beside it', () => {
    const t = new TrainTable({ done: 2, table: [] });
    t.place('straight', free(2, 2));
    expect(t.turn(free(2, 2))).toBe(true);
    expect(loose(t.board, free(2, 2))).toBe(false);
    t.place('straight', free(3, 2));
    expect(rots(t.board, [free(2, 2), free(3, 2)])).toEqual([1, 0]);
    // Turned with the same piece in hand counts as her own turn, too.
    t.place('curve', free(6, 0));
    expect(t.place('curve', free(6, 0))).toBe('turned');
    t.place('straight', free(5, 0));
    expect(t.board.tiles[free(6, 0)]!.rot).toBe(1);
  });

  it('a hand turn is forgotten when the piece is lifted, replaced or swept away', () => {
    // A straight laid above a lone straight turns it upright to join, unless she turned it herself.
    const below = free(2, 2), above = free(2, 1);
    const joins = (t: TrainTable) => {
      t.place('straight', above);
      return rots(t.board, [above, below]).join() === '1,1';
    };
    const turned = () => {
      const t = new TrainTable({ done: 2, table: [] });
      t.place('straight', below);
      t.turn(below);
      t.turn(below);
      return t;
    };
    expect(joins(turned())).toBe(false);
    const lifted = turned();
    lifted.lift(below);
    lifted.place('straight', below);
    expect(joins(lifted)).toBe(true);
    const replaced = turned();
    replaced.place('bridge', below);
    expect(joins(replaced)).toBe(true);
    const swept = turned();
    swept.clear();
    swept.place('straight', below);
    expect(joins(swept)).toBe(true);
    // It is not saved: the table opens again with every lone piece free to be turned.
    const saved = turned().save();
    expect(saved.table).toEqual([{ at: below, kind: 'straight', rot: 0 }]);
    expect(joins(new TrainTable(saved))).toBe(true);
  });

  it('never turns a lesson piece', () => {
    const t = new TrainTable();
    const before = JSON.stringify(t.board.tiles);
    expect(t.board.tiles.every((tile, i) => !tile || !loose(t.board, i))).toBe(true);
    settle(t.board, at(1, 0));
    expect(JSON.stringify(t.board.tiles)).toBe(before);
    // A loose lesson-style piece beside a newcomer is left alone as well.
    const b = emptyTable();
    b.tiles[free(0, 0)] = { kind: 'straight', rot: 1, fixed: true };
    b.tiles[free(1, 0)] = { kind: 'straight', rot: fit(b, free(1, 0), 'straight') };
    settle(b, free(1, 0));
    expect(b.tiles[free(0, 0)]).toEqual({ kind: 'straight', rot: 1, fixed: true });
  });
});

describe('where the train sets off', () => {
  const build = (lay: (t: TrainTable) => void) => {
    const t = new TrainTable({ done: 2, table: [] });
    lay(t);
    return t.board;
  };
  /** Four curves turned into a closed loop with its top-left corner at (x, y). */
  const loopAt = (b: Board, x: number, y: number) => {
    b.tiles[free(x, y)] = { kind: 'curve', rot: 1 };
    b.tiles[free(x + 1, y)] = { kind: 'curve', rot: 2 };
    b.tiles[free(x + 1, y + 1)] = { kind: 'curve', rot: 3 };
    b.tiles[free(x, y + 1)] = { kind: 'curve', rot: 0 };
  };

  it('a plain line of track carries the train from one end to the other', () => {
    const b = build((t) => { for (let x = 0; x < 8; x++) t.place('straight', free(x, 2)); });
    expect(journey(b)).toEqual({ path: [16, 17, 18, 19, 20, 21, 22, 23], loop: false });
    // A line in the middle of the table, of mixed pieces, and an upright one.
    const mixed = build((t) => (['bridge', 'chime', 'tunnel', 'straight'] as const).forEach((k, n) => t.place(k, free(2 + n, 3))));
    expect(journey(mixed)!.path).toEqual([26, 27, 28, 29]);
    const upright = build((t) => { for (let y = 0; y < 5; y++) t.place('straight', free(6, y)); });
    expect(journey(upright)!.path).toEqual([6, 14, 22, 30, 38]);
  });

  it('follows the track round a corner to its far end', () => {
    const b = build((t) => {
      for (const x of [0, 1, 2]) t.place('straight', free(x, 0));
      t.place('curve', free(3, 0));
      for (const y of [1, 2, 3]) t.place('straight', free(3, y));
    });
    expect(journey(b)).toEqual({ path: [0, 1, 2, 3, 11, 19, 27], loop: false });
  });

  it('prefers a closed loop to a longer line', () => {
    const b = build((t) => { for (let x = 0; x < 8; x++) t.place('straight', free(x, 0)); });
    loopAt(b, 4, 2);
    const trip = journey(b)!;
    expect(trip.loop).toBe(true);
    expect(trip.path).toEqual([free(4, 2), free(5, 2), free(5, 3), free(4, 3), free(4, 2)]);
  });

  it('takes the longest of several tracks, not the one nearest the top left', () => {
    const b = build((t) => {
      // A stray piece and a short line up and left of the long one.
      t.place('straight', free(0, 0));
      t.place('straight', free(2, 0));
      t.place('straight', free(3, 0));
      for (let x = 1; x < 7; x++) t.place('straight', free(x, 3));
    });
    expect(journey(b)!.path).toEqual([25, 26, 27, 28, 29, 30]);
  });

  it('a lone piece still shows the train, and scenery alone has no ride', () => {
    const b = emptyTable();
    b.tiles[free(7, 4)] = { kind: 'cottage', rot: 0 };
    expect(journey(b)).toBeUndefined();
    b.tiles[free(4, 4)] = { kind: 'chime', rot: 0 };
    expect(journey(b)).toEqual({ path: [free(4, 4)], loop: false });
  });

  it('a lesson train still leaves the Bakery', () => {
    const t = new TrainTable({ done: 1, table: [] });
    expect(t.board.tiles[journey(t.board)!.path[0]]?.kind).toBe('bakery');
  });
});

describe('guided light: the loop', () => {
  it('teaches straight, curve, bridge and tunnel in order, then closes a loop the train rides round', () => {
    const t = new TrainTable();
    expect(t.free).toBe(false);
    expect(t.goal).toEqual({ at: at(2, 0), kind: 'straight' });
    // The wrong piece or the wrong gap only repeats the cue: nothing is lost.
    expect(t.place('curve', at(2, 0))).toBe('wrong');
    expect(t.place('bridge', at(3, 2))).toBe('wrong');
    expect(t.place('straight', at(2, 1))).toBe('wrong');
    expect(t.place('straight', at(2, 0))).toBe('laid');
    expect(t.lesson?.cue).toBe('curve');
    expect(t.place('curve', at(5, 0))).toBe('laid');
    expect(t.board.tiles[at(5, 0)]?.rot).toBe(2);
    expect(t.lesson?.cue).toBe('bridge');
    expect(t.place('bridge', at(3, 2))).toBe('laid');
    expect(t.lesson?.cue).toBe('tunnel');
    expect(t.finished).toBe(false);
    expect(t.place('tunnel', at(0, 1))).toBe('laid');
    expect(t.finished).toBe(true);
    expect(looseEnds(t.board)).toBe(0);
    const trip = journey(t.board)!;
    expect(trip.loop).toBe(true);
    expect(trip.path).toHaveLength(15);
    expect(trip.path).toContain(at(3, 2));
    t.next();
    expect(t.done).toBe(1);
    expect(t.level).toBe(1);
    expect(t.free).toBe(false);
  });

  it('cannot move the lesson pieces', () => {
    const t = new TrainTable();
    expect(t.place('straight', at(1, 0))).toBe('wrong');
    expect(t.lift(at(1, 0))).toBe(false);
  });
});

describe('guided deeper: three stops and a switch', () => {
  it('routes Bakery to Reading Cabin to Shell Shore without dead ends', () => {
    const t = new TrainTable({ done: 1, table: [] });
    expect(t.level).toBe(1);
    const bakery = journey(t.board)!.path[0];
    expect(t.board.tiles[bakery]?.kind).toBe('bakery');
    // The switch cannot be set before the cabin line is laid.
    expect(t.flip(at(4, 1))).toBe(false);
    t.place('straight', at(1, 1));
    t.place('straight', at(2, 1));
    expect(t.lesson?.cue).toBe('switch');
    // Set straight on, the train ends at the bumper.
    const dead = ride(t.board, bakery);
    expect(t.board.tiles[dead.path.at(-1)!]?.kind).toBe('buffer');
    expect(t.place('curve', at(4, 0))).toBe('wrong');
    expect(t.flip(at(4, 1))).toBe(true);
    expect(t.lesson?.cue).toBe('shore');
    expect(t.place('curve', at(4, 0))).toBe('laid');
    expect(t.finished).toBe(true);
    // The switch stays where the lesson set it.
    expect(t.flip(at(4, 1))).toBe(false);
    const trip = ride(t.board, bakery);
    const stops = trip.path.map((i) => t.board.tiles[i]?.kind).filter((k) => k === 'cabin' || k === 'shore' || k === 'buffer');
    expect(stops).toEqual(['cabin', 'shore']);
    expect(trip.loop).toBe(false);
    t.next();
    expect(t.done).toBe(2);
    expect(t.free).toBe(true);
  });
});

describe('free play', () => {
  it('lays, turns, lifts and runs any track, and switching mode keeps both tables', () => {
    const t = new TrainTable();
    t.place('straight', at(2, 0));
    t.toggle();
    expect(t.free).toBe(true);
    const c = 8;
    // A small loop: four curves.
    t.place('curve', at(0, 0, c));
    t.place('curve', at(1, 0, c));
    t.place('curve', at(1, 1, c));
    t.place('curve', at(0, 1, c));
    // Laying a curve next to nothing leaves it unturned, so fix each by tapping until it joins.
    const turnUntil = (i: number, rot: number) => {
      for (let n = 0; n < 4 && t.board.tiles[i]!.rot !== rot; n++) expect(t.place('curve', i)).toBe('turned');
    };
    turnUntil(at(0, 0, c), 1);
    turnUntil(at(1, 0, c), 2);
    turnUntil(at(1, 1, c), 3);
    turnUntil(at(0, 1, c), 0);
    expect(looseEnds(t.board)).toBe(0);
    expect(journey(t.board)).toEqual({ path: [0, 1, 9, 8, 0], loop: true });
    expect(t.place('cottage', at(5, 3, c))).toBe('laid');
    expect(t.place('switch', at(6, 3, c))).toBe('laid');
    expect(t.flip(at(6, 3, c))).toBe(true);
    expect(t.lift(at(5, 3, c))).toBe(true);
    t.toggle();
    expect(t.goal).toEqual({ at: at(5, 0), kind: 'curve' });
    t.toggle();
    expect(t.board.tiles.filter(Boolean)).toHaveLength(5);
    const saved = t.save();
    expect(saved.table).toContainEqual({ at: at(6, 3, c), kind: 'switch', rot: expect.any(Number), to: 1 });
    // A table that holds a railway opens on it, though the lessons are not finished.
    const reopened = new TrainTable(parseTrain(JSON.parse(JSON.stringify(saved))));
    expect(reopened.done).toBe(0);
    expect(reopened.free).toBe(true);
    expect(reopened.board.tiles.filter(Boolean)).toHaveLength(5);
    t.clear();
    expect(t.board.tiles.some(Boolean)).toBe(false);
  });

  it('clear can be taken back: restore puts every piece where it was, turned and set as it was', () => {
    const t = new TrainTable({ done: 2, table: [] });
    for (const col of [0, 1, 2]) t.place('straight', free(col, 2));
    t.place('switch', free(3, 2));
    t.flip(free(3, 2));
    t.place('curve', free(6, 4));
    t.turn(free(6, 4));
    t.place('cottage', free(7, 0));
    const before = t.save();
    const swept = t.clear();
    expect(t.save().table).toEqual([]);
    // A piece laid after the sweep, on a square the old table had a piece on, makes way for the old piece.
    t.place('chime', free(1, 2));
    t.restore(swept);
    expect(t.save()).toEqual(before);
  });

  it('restore keeps a piece laid since the sweep only where the old table had an empty square', () => {
    const t = new TrainTable({ done: 2, table: [{ at: free(1, 2), kind: 'curve', rot: 3 }, { at: free(5, 4), kind: 'cottage', rot: 0 }] });
    const swept = t.clear();
    t.place('chime', free(1, 2));
    t.place('bridge', free(6, 0));
    t.restore(swept);
    expect(t.save().table).toEqual([
      { at: free(6, 0), kind: 'bridge', rot: 0 },
      { at: free(1, 2), kind: 'curve', rot: 3 },
      { at: free(5, 4), kind: 'cottage', rot: 0 },
    ]);
    // What was swept is a copy: restoring twice, or changing the table after, does not change it.
    t.lift(free(1, 2));
    t.restore(swept);
    expect(t.board.tiles[free(1, 2)]).toEqual({ kind: 'curve', rot: 3 });
  });

  it('turn() turns any piece on the free table, and nothing in a lesson', () => {
    const t = new TrainTable({ done: 2, table: [{ at: 10, kind: 'curve', rot: 0 }] });
    expect(t.turn(10)).toBe(true);
    expect(t.board.tiles[10]!.rot).toBe(1);
    expect(t.turn(11)).toBe(false);
    t.toggle();
    expect(t.turn(at(1, 0))).toBe(false);
    expect(t.board.tiles[at(1, 0)]!.rot).toBe(0);
  });

  it('a straight piece turns between its two ways round', () => {
    const t = new TrainTable({ done: 2, table: [] });
    t.place('bridge', 10);
    const first = t.board.tiles[10]!.rot;
    t.place('bridge', 10);
    t.place('bridge', 10);
    expect(t.board.tiles[10]!.rot).toBe(first);
  });

  it('a train with no way out stops, and an empty table has no ride', () => {
    const b: Board = emptyTable();
    expect(journey(b)).toBeUndefined();
    b.tiles[0] = { kind: 'straight', rot: 0 };
    expect(ride(b, 0)).toEqual({ path: [0], loop: false });
  });
});

describe('saving', () => {
  it('keeps only valid pieces on the table, one per square', () => {
    expect(parseTrain(null)).toBeUndefined();
    expect(parseTrain({ done: 0, table: [] })).toBeUndefined();
    const v = parseTrain({
      done: 7,
      table: [
        { at: 0, kind: 'curve', rot: 1 },
        { at: 0, kind: 'straight', rot: 0 },
        { at: 1, kind: 'rocket', rot: 0 },
        { at: 2, kind: 'straight', rot: 9 },
        { at: 99, kind: 'straight', rot: 0 },
        { at: 3, kind: 'switch', rot: 0, to: 5 },
        { at: 4, kind: 'bakery', rot: 0 },
      ],
    });
    expect(v).toEqual({
      done: 0,
      table: [
        { at: 0, kind: 'curve', rot: 1 },
        { at: 3, kind: 'switch', rot: 0, to: 0 },
      ],
    });
    expect(LEVELS).toHaveLength(2);
  });

  it('is kept per child and forgotten by a progress reset', () => {
    let data = '';
    const store = { getItem: () => data, setItem: (_: string, value: string) => { data = value; } };
    const p = new Progress(store);
    expect(p.train).toBeUndefined();
    p.setTrain({ done: 1, table: [{ at: 2, kind: 'chime', rot: 0 }] });
    expect(new Progress(store).train).toEqual({ done: 1, table: [{ at: 2, kind: 'chime', rot: 0 }] });
    p.selectChild(p.addChild('owl')!);
    expect(p.train).toBeUndefined();
    p.setTrain({ done: 2, table: [] });
    p.reset();
    expect(new Progress(store).train).toBeUndefined();
  });

  it('finishing both levels opens free play the next time', () => {
    const t = new TrainTable();
    finishLevel(t);
    t.next();
    finishLevel(t);
    t.next();
    expect(new TrainTable(t.save()).free).toBe(true);
    // Back to the lessons from free play starts at the loop again.
    const again = new TrainTable(t.save());
    again.toggle();
    expect(again.level).toBe(0);
  });
});
