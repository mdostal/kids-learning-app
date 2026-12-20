import { describe, expect, it } from 'vitest';
import { depot, edges, emptyTable, fit, LEVELS, looseEnds, parseTrain, ride, TrainTable, type Board } from '../../src/core/lantern/train';
import { Progress } from '../../src/core/progress';

const at = (x: number, y: number, cols = 6) => y * cols + x;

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
    const trip = ride(t.board, depot(t.board)!);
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
    const bakery = depot(t.board)!;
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
    expect(ride(t.board, depot(t.board)!)).toEqual({ path: [0, 1, 9, 8, 0], loop: true });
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
    const reopened = new TrainTable(parseTrain(JSON.parse(JSON.stringify(saved))));
    reopened.toggle();
    expect(reopened.board.tiles.filter(Boolean)).toHaveLength(5);
    t.clear();
    expect(t.board.tiles.some(Boolean)).toBe(false);
  });

  it('a straight piece turns between its two ways round', () => {
    const t = new TrainTable({ done: 2, table: [] });
    t.place('bridge', 10);
    const first = t.board.tiles[10]!.rot;
    t.place('bridge', 10);
    t.place('bridge', 10);
    expect(t.board.tiles[10]!.rot).toBe(first);
  });

  it('a train with no way out stops, and an empty table has no depot', () => {
    const b: Board = emptyTable();
    expect(depot(b)).toBeUndefined();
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
