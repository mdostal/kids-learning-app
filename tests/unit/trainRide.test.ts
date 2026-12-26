import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { seededRng, type Rng } from '../../src/core/activities/rules';
import { dirs, emptyTable, fit, isTrack, joined, loose, pieces, settle, TrainTable, type Board, type Dir, type Kind, type Tile } from '../../src/core/lantern/train';
import {
  COTTAGE_STOP,
  distanceFor,
  go,
  herTrack,
  homeMark,
  MAX_FRIENDS,
  nextFriends,
  SQUARES_PER_SECOND,
  standsAt,
  stops,
  tracks,
  TrainRide,
  type RideEvent,
  type Standing,
} from '../../src/core/lantern/trainRide';

/** A square of the free table (8 by 5), counted from 0: sq(0, 2) is column 1, row 3. */
const sq = (x: number, y: number) => y * 8 + x;

function put(b: Board, x: number, y: number, kind: Kind, rot = 0, to?: 0 | 1): number {
  const tile: Tile = { kind, rot };
  if (kind === 'switch') tile.to = to ?? 0;
  b.tiles[sq(x, y)] = tile;
  return sq(x, y);
}

/** A line of straight pieces along row y, from column x0 to column x1. */
function row(b: Board, y: number, x0: number, x1: number): Board {
  for (let x = x0; x <= x1; x++) put(b, x, y, 'straight', 0);
  return b;
}

/** A closed loop round the rectangle with corners (x0, y0) and (x1, y1). */
function ring(b: Board, x0: number, y0: number, x1: number, y1: number): Board {
  put(b, x0, y0, 'curve', 1);
  put(b, x1, y0, 'curve', 2);
  put(b, x1, y1, 'curve', 3);
  put(b, x0, y1, 'curve', 0);
  for (let x = x0 + 1; x < x1; x++) {
    put(b, x, y0, 'straight', 0);
    put(b, x, y1, 'straight', 0);
  }
  for (let y = y0 + 1; y < y1; y++) {
    put(b, x0, y, 'straight', 1);
    put(b, x1, y, 'straight', 1);
  }
  return b;
}

const kinds = (events: RideEvent[]) => events.map((e) => e.kind);
const of = (events: RideEvent[], kind: RideEvent['kind']) => events.filter((e) => e.kind === kind);

/** Step a ride until it is over (or the clock has run `most` squares), in steps of `step`. */
function runOut(ride: TrainRide, most = 400, step = 0.5): RideEvent[] {
  const events: RideEvent[] = [];
  for (let clock = 0; clock < most && ride.state === 'running'; clock += step) events.push(...ride.advance(step));
  return events;
}

/**
 * A stand-in for story tt-03's clickTogether, which is built in another checkout: each loose
 * piece, in reading order, turns to meet a neighbour by first aid's own fit.
 */
function clickStandIn(b: Board): void {
  b.tiles.forEach((tile, at) => {
    if (!tile || !loose(b, at)) return;
    tile.rot = fit(b, at, tile.kind, tile.rot);
    settle(b, at);
  });
}

/**
 * One table for the whole ride: hill, hill, chime, river and a bend along the bottom row, then
 * up one square to a loose end with a cottage beside it.
 */
function tour(): Board {
  const b = emptyTable();
  put(b, 0, 4, 'straight');
  put(b, 1, 4, 'straight');
  put(b, 2, 4, 'chime');
  put(b, 3, 4, 'straight');
  put(b, 4, 4, 'curve', 3);
  put(b, 4, 3, 'straight', 1);
  put(b, 5, 3, 'cottage');
  return b;
}
const tourStart: Standing = { at: sq(0, 4), heading: 'e' };

/** A switch at (2, 2): trunk to the west, straight on to the east, the side branch to the north. */
function junction(to: 0 | 1): Board {
  const b = emptyTable();
  row(b, 2, 0, 1);
  put(b, 2, 2, 'switch', 0, to);
  row(b, 2, 3, 5);
  put(b, 2, 1, 'straight', 1);
  put(b, 2, 0, 'straight', 1);
  return b;
}

describe('AC1 tracks: every joined run of track, and hers', () => {
  it('a row of five is one line of five, a lone piece is a track of one, a cottage is no track', () => {
    const b = row(emptyTable(), 1, 2, 6);
    put(b, 0, 3, 'straight');
    put(b, 6, 4, 'cottage');
    expect(tracks(b)).toEqual([
      { squares: [sq(2, 1), sq(3, 1), sq(4, 1), sq(5, 1), sq(6, 1)], length: 5, loop: false },
      { squares: [sq(0, 3)], length: 1, loop: false },
    ]);
  });

  it('a line is listed from its end that comes first in reading order', () => {
    // An arch: up the left side, across the top, down the right side. Its ends are at the bottom.
    const b = emptyTable();
    put(b, 1, 1, 'curve', 1);
    put(b, 2, 1, 'curve', 2);
    put(b, 1, 2, 'straight', 1);
    put(b, 2, 2, 'straight', 1);
    expect(tracks(b)).toEqual([{ squares: [sq(1, 2), sq(1, 1), sq(2, 1), sq(2, 2)], length: 4, loop: false }]);
  });

  it('a ring is a loop, with every square counted once', () => {
    const b = ring(emptyTable(), 1, 0, 3, 2);
    const all = tracks(b);
    expect(all).toHaveLength(1);
    expect(all[0].loop).toBe(true);
    expect(all[0].length).toBe(8);
    expect(all[0].squares[0]).toBe(sq(1, 0));
    expect(new Set(all[0].squares).size).toBe(8);
  });

  it('counts through a switch the way the switch is set', () => {
    // Straight on: two of trunk, the switch, three ahead. The side branch is a track of its own.
    expect(tracks(junction(0)).map((t) => t.length)).toEqual([2, 6]);
    // Set to the side: two of trunk, the switch, two up the side. The three ahead are their own track.
    expect(tracks(junction(1)).map((t) => t.length)).toEqual([5, 3]);
  });

  it('her track is the run that holds the square she changed last', () => {
    const b = row(emptyTable(), 0, 0, 2);
    row(b, 3, 4, 7);
    put(b, 6, 1, 'cottage');
    expect(herTrack(b, sq(6, 3))?.squares).toEqual([sq(4, 3), sq(5, 3), sq(6, 3), sq(7, 3)]);
    expect(herTrack(b, sq(0, 0))?.length).toBe(3);
    // A square she emptied, a cottage, or nothing changed yet: no track is hers.
    expect(herTrack(b, sq(5, 0))).toBeUndefined();
    expect(herTrack(b, sq(6, 1))).toBeUndefined();
    expect(herTrack(b, undefined)).toBeUndefined();
  });
});

describe('AC2 where the engine stands', () => {
  it('on the home mark (column 1, row 3) when no track is two squares long', () => {
    const b = emptyTable();
    expect(homeMark(b)).toBe(sq(0, 2));
    expect(standsAt(b)).toEqual({ at: sq(0, 2), heading: 'e' });
    // One piece is not a track to stand on.
    const first = put(b, 4, 1, 'straight');
    expect(standsAt(b, standsAt(b), first).at).toBe(sq(0, 2));
  });

  it('goes to her track as soon as it is two squares long, on the end farther from her finger', () => {
    const b = emptyTable();
    let engine = standsAt(b);
    engine = standsAt(b, engine, put(b, 4, 1, 'straight'));
    engine = standsAt(b, engine, put(b, 5, 1, 'straight'));
    expect(engine).toEqual({ at: sq(4, 1), heading: 'e' });
  });

  it('does not move while she builds on the track it is on', () => {
    const b = emptyTable();
    let engine = standsAt(b);
    for (const x of [4, 5, 6, 7, 3, 2]) engine = standsAt(b, engine, put(b, x, 1, 'straight'));
    // It was set down on (4, 1) and stays, though the line now runs past it on both sides.
    expect(engine).toEqual({ at: sq(4, 1), heading: 'e' });
  });

  it('moves again only when she starts a different track, once that one is two squares long', () => {
    const b = row(emptyTable(), 1, 4, 7);
    let engine = standsAt(b);
    expect(engine.at).toBe(sq(4, 1));
    engine = standsAt(b, engine, put(b, 0, 4, 'straight'));
    expect(engine.at).toBe(sq(4, 1));
    engine = standsAt(b, engine, put(b, 1, 4, 'straight'));
    expect(engine).toEqual({ at: sq(0, 4), heading: 'e' });
    // Back on the first track: it comes over again, to the end farther from her finger.
    engine = standsAt(b, engine, put(b, 3, 1, 'straight'));
    expect(engine).toEqual({ at: sq(7, 1), heading: 'w' });
  });

  it('on a loop it stands on the square farthest from the one she changed', () => {
    const b = ring(emptyTable(), 4, 1, 6, 3);
    const loop = tracks(b)[0];
    const engine = standsAt(b, standsAt(emptyTable()), loop.squares[1]);
    expect(engine.at).toBe(loop.squares[5]);
    expect(joined(b, engine.at, engine.heading)).toBe(true);
  });

  it('a saved table opens with the engine on the longest track; a tie goes to reading order', () => {
    const b = row(emptyTable(), 0, 5, 6);
    row(b, 3, 0, 3);
    expect(standsAt(b)).toEqual({ at: sq(0, 3), heading: 'e' });
    const tie = row(emptyTable(), 1, 4, 6);
    row(tie, 3, 0, 2);
    expect(standsAt(tie)).toEqual({ at: sq(4, 1), heading: 'e' });
  });

  it('when its own track is rubbed out it goes to the longest track left, or home', () => {
    const b = row(emptyTable(), 0, 0, 1);
    row(b, 3, 2, 5);
    const engine: Standing = { at: sq(0, 0), heading: 'e' };
    b.tiles[sq(1, 0)] = null;
    expect(standsAt(b, engine, sq(1, 0))).toEqual({ at: sq(2, 3), heading: 'e' });
    for (let x = 2; x <= 5; x++) b.tiles[sq(x, 3)] = null;
    expect(standsAt(b, engine, sq(5, 3))).toEqual({ at: sq(0, 2), heading: 'e' });
  });

  it('an engine left facing a loose end faces back along its track', () => {
    const b = row(emptyTable(), 0, 0, 3);
    expect(standsAt(b, { at: sq(3, 0), heading: 'e' })).toEqual({ at: sq(3, 0), heading: 'w' });
  });
});

describe('AC3 the ride is stepped and says what happened', () => {
  it('gives every kind of event in order, each with its square, how far along and which way it faces', () => {
    const ride = new TrainRide(tour(), tourStart);
    const events = runOut(ride);
    const e = (kind: RideEvent['kind'], x: number, y: number, along: number, heading: Dir) => ({ kind, at: sq(x, y), along, heading });
    expect(events).toEqual([
      e('entered', 1, 4, 0.5, 'e'),
      e('arch', 1, 4, 0.5, 'e'),
      e('entered', 2, 4, 1.5, 'e'),
      e('chime', 2, 4, 2, 'e'),
      e('entered', 3, 4, 2.5, 'e'),
      e('deck', 3, 4, 2.5, 'e'),
      e('entered', 4, 4, 3.5, 'e'),
      e('bend', 4, 4, 4, 'n'),
      e('entered', 4, 3, 4.5, 'n'),
      e('knock', 4, 3, 5, 'n'),
      { ...e('cottage', 4, 3, 5, 'n'), cottages: [sq(5, 3)] },
      e('turned', 4, 3, 5, 's'),
      e('entered', 4, 4, 5.5, 's'),
      e('bend', 4, 4, 6, 'w'),
      e('entered', 3, 4, 6.5, 'w'),
      e('deck', 3, 4, 6.5, 'w'),
      e('entered', 2, 4, 7.5, 'w'),
      e('chime', 2, 4, 8, 'w'),
      e('entered', 1, 4, 8.5, 'w'),
      e('arch', 1, 4, 8.5, 'w'),
      e('entered', 0, 4, 9.5, 'w'),
      e('arch', 0, 4, 9.5, 'w'),
      e('knock', 0, 4, 10, 'w'),
      e('parked', 0, 4, 10, 'w'),
    ]);
    expect(ride.state).toBe('parked');
    expect(ride.along).toBe(10);
  });

  it('the same table and the same steps always give the same events', () => {
    const steps = [0.3, 1.9, 0.01, 4, 0.75, 2.2, 0.5, 6];
    const play = () => {
      const ride = new TrainRide(tour(), tourStart);
      return steps.map((d) => ride.advance(d));
    };
    expect(play()).toEqual(play());
  });

  it('the same ride stepped in 1, 7 and 300 pieces gives the same events', () => {
    const inPieces = (make: () => TrainRide, total: number, n: number) => {
      const ride = make();
      const events: RideEvent[] = [];
      for (let i = 0; i < n; i++) events.push(...ride.advance(total / n));
      return { events, state: ride.state, pose: ride.pose };
    };
    // The whole line, there and back, with the cottage stop: ten squares and 1.5 seconds.
    const line = () => new TrainRide(tour(), tourStart);
    const whole = inPieces(line, 13.5, 1);
    expect(whole.state).toBe('parked');
    expect(whole.events).toHaveLength(24);
    expect(inPieces(line, 13.5, 7)).toEqual(whole);
    expect(inPieces(line, 13.5, 300)).toEqual(whole);
    // A total that ends right on the middle of a square, where a drifting sum could miss it.
    const loop = () => new TrainRide(ring(emptyTable(), 1, 0, 3, 2), { at: sq(1, 0), heading: 'e' });
    const laps = inPieces(loop, 24, 1);
    expect(of(laps.events, 'lap')).toHaveLength(3);
    expect(inPieces(loop, 24, 7).events).toEqual(laps.events);
    expect(inPieces(loop, 24, 300).events).toEqual(laps.events);
  });

  it('says where the engine is inside its square, for the one who draws it', () => {
    const ride = new TrainRide(row(emptyTable(), 0, 0, 3), { at: sq(0, 0), heading: 'e' });
    expect(ride.pose).toEqual({ at: sq(0, 0), from: 'w', heading: 'e', part: 0.5 });
    ride.advance(0.25);
    expect(ride.pose).toEqual({ at: sq(0, 0), from: 'w', heading: 'e', part: 0.75 });
    ride.advance(0.5);
    expect(ride.pose).toEqual({ at: sq(1, 0), from: 'w', heading: 'e', part: 0.25 });
    expect(ride.at).toBe(sq(1, 0));
    expect(ride.heading).toBe('e');
  });

  it('a step of nothing, less than nothing or not a number moves nothing', () => {
    const ride = new TrainRide(row(emptyTable(), 0, 0, 3), { at: sq(0, 0), heading: 'e' });
    for (const d of [0, -3, NaN, Infinity, -Infinity]) expect(ride.advance(d)).toEqual([]);
    expect(ride.pose.part).toBe(0.5);
    expect(ride.along).toBe(0);
  });
});

describe('AC4 on a line: to the end ahead, back to the other end, and it parks', () => {
  it('from the middle: knocks at the end ahead, runs back, knocks at the other end and parks there', () => {
    const b = row(emptyTable(), 1, 1, 6);
    const ride = new TrainRide(b, { at: sq(3, 1), heading: 'e' });
    const events = runOut(ride);
    expect(of(events, 'knock').map((e) => e.at)).toEqual([sq(6, 1), sq(1, 1)]);
    expect(of(events, 'turned').map((e) => e.at)).toEqual([sq(6, 1)]);
    expect(events.at(-1)).toEqual({ kind: 'parked', at: sq(1, 1), along: 8, heading: 'w' });
    expect(ride.state).toBe('parked');
    expect(ride.at).toBe(sq(1, 1));
  });

  it('from an end: runs to the far end and comes back to park where it began', () => {
    const b = row(emptyTable(), 1, 1, 6);
    const ride = new TrainRide(b, standsAt(b));
    const events = runOut(ride);
    expect(of(events, 'knock').map((e) => e.at)).toEqual([sq(6, 1), sq(1, 1)]);
    expect(ride.at).toBe(sq(1, 1));
    expect(ride.along).toBe(10);
  });

  it('never more than two knocks, and nothing more once it has parked', () => {
    const b = row(emptyTable(), 1, 1, 2);
    const ride = new TrainRide(b, standsAt(b));
    const events = runOut(ride);
    expect(kinds(events)).toEqual(['entered', 'knock', 'turned', 'entered', 'knock', 'parked']);
    expect(ride.advance(50)).toEqual([]);
    expect(ride.at).toBe(sq(1, 1));
  });

  it('a ride begun where no track goes on is parked at once and says nothing', () => {
    const b = emptyTable();
    put(b, 3, 3, 'straight');
    for (const start of [{ at: sq(3, 3), heading: 'e' }, { at: sq(0, 2), heading: 'e' }] as Standing[]) {
      const ride = new TrainRide(b, start);
      expect(ride.state).toBe('parked');
      expect(ride.advance(5)).toEqual([]);
      expect(ride.standing).toEqual(start);
    }
  });

  it('a stop at the end of a lesson line turns the train without a knock', () => {
    const b = emptyTable();
    put(b, 0, 1, 'bakery');
    row(b, 1, 1, 2);
    put(b, 3, 1, 'buffer');
    const ride = new TrainRide(b, { at: sq(0, 1), heading: 'e' });
    const events = runOut(ride);
    expect(of(events, 'knock')).toEqual([]);
    expect(of(events, 'turned').map((e) => e.at)).toEqual([sq(3, 1)]);
    expect(events.at(-1)?.kind).toBe('parked');
    expect(ride.at).toBe(sq(0, 1));
  });
});

describe('AC5 on a loop: laps until stop, then stops at the middle of the next square', () => {
  const start = (b: Board) => new TrainRide(b, standsAt(b));

  it('laps and laps, and never parks or knocks', () => {
    const ride = start(ring(emptyTable(), 1, 0, 3, 2));
    const events = ride.advance(80);
    expect(of(events, 'lap').map((e) => e.along)).toEqual([8, 16, 24, 32, 40, 48, 56, 64, 72, 80]);
    expect(of(events, 'lap').every((e) => e.at === sq(1, 0))).toBe(true);
    expect(of(events, 'bend')).toHaveLength(40);
    expect(of(events, 'knock')).toEqual([]);
    expect(ride.state).toBe('running');
  });

  it('stop() stops it at the middle of the next square', () => {
    const ride = start(ring(emptyTable(), 1, 0, 3, 2));
    ride.advance(8.2);
    expect(ride.at).toBe(sq(1, 0));
    ride.stop();
    const events = ride.advance(5);
    expect(events).toEqual([
      { kind: 'entered', at: sq(2, 0), along: 8.5, heading: 'e' },
      { kind: 'stopped', at: sq(2, 0), along: 9, heading: 'e' },
    ]);
    expect(ride.state).toBe('stopped');
    expect(ride.pose).toEqual({ at: sq(2, 0), from: 'w', heading: 'e', part: 0.5 });
    expect(ride.advance(5)).toEqual([]);
    expect(ride.standing).toEqual({ at: sq(2, 0), heading: 'e' });
  });

  it('stop() on a line stops it the same way, with no knock', () => {
    const b = row(emptyTable(), 1, 1, 6);
    const ride = new TrainRide(b, standsAt(b));
    ride.advance(4.9);
    ride.stop();
    expect(kinds(ride.advance(3))).toEqual(['stopped']);
    expect(ride.at).toBe(sq(6, 1));
  });
});

describe('AC6 the table is read at every step', () => {
  it('a piece laid ahead joins in', () => {
    const b = row(emptyTable(), 0, 0, 2);
    const ride = new TrainRide(b, standsAt(b));
    ride.advance(1.2);
    put(b, 3, 0, 'straight');
    const events = ride.advance(2);
    expect(of(events, 'entered').map((e) => e.at)).toEqual([sq(2, 0), sq(3, 0)]);
    expect(of(events, 'knock').map((e) => e.at)).toEqual([sq(3, 0)]);
  });

  it('a piece lifted ahead makes a loose end', () => {
    const b = row(emptyTable(), 0, 0, 4);
    const ride = new TrainRide(b, standsAt(b));
    ride.advance(1.2);
    b.tiles[sq(3, 0)] = null;
    const events = ride.advance(2);
    expect(of(events, 'knock')).toEqual([{ kind: 'knock', at: sq(2, 0), along: 2, heading: 'e' }]);
    expect(ride.heading).toBe('w');
  });

  it('a piece lifted right in front of it: it knocks at the edge, never leaves the track and still parks', () => {
    const b = row(emptyTable(), 0, 0, 4);
    const ride = new TrainRide(b, standsAt(b));
    ride.advance(1.2);
    b.tiles[sq(2, 0)] = null;
    const events = runOut(ride);
    expect(events).toEqual([
      { kind: 'knock', at: sq(1, 0), along: 1.5, heading: 'e' },
      { kind: 'turned', at: sq(1, 0), along: 1.5, heading: 'w' },
      { kind: 'entered', at: sq(0, 0), along: 2.5, heading: 'w' },
      { kind: 'knock', at: sq(0, 0), along: 3, heading: 'w' },
      { kind: 'parked', at: sq(0, 0), along: 3, heading: 'w' },
    ]);
  });

  it('a switch flipped ahead changes the way', () => {
    const ahead = junction(0);
    const straightOn = new TrainRide(ahead, standsAt(ahead, undefined, sq(5, 2)));
    expect(straightOn.at).toBe(sq(0, 2));
    expect(of(straightOn.advance(4), 'entered').map((e) => e.at)).toEqual([sq(1, 2), sq(2, 2), sq(3, 2), sq(4, 2)]);

    const b = junction(0);
    const ride = new TrainRide(b, { at: sq(0, 2), heading: 'e' });
    const events = ride.advance(0.7);
    b.tiles[sq(2, 2)]!.to = 1;
    events.push(...ride.advance(3.3));
    expect(of(events, 'entered').map((e) => e.at)).toEqual([sq(1, 2), sq(2, 2), sq(2, 1), sq(2, 0)]);
    expect(of(events, 'bend')).toEqual([{ kind: 'bend', at: sq(2, 2), along: 2, heading: 'n' }]);
  });

  it('a switch flipped when the engine is already leaving for it is too late: it runs on through', () => {
    // Coming back along the straight-on branch, half a square from the switch.
    const b = junction(0);
    const ride = new TrainRide(b, { at: sq(4, 2), heading: 'w' });
    ride.advance(1.2);
    expect(ride.at).toBe(sq(3, 2));
    b.tiles[sq(2, 2)]!.to = 1;
    const events = ride.advance(3);
    expect(of(events, 'entered').map((e) => e.at)).toEqual([sq(2, 2), sq(1, 2), sq(0, 2)]);
    expect(of(events, 'knock').map((e) => e.at)).toEqual([sq(0, 2)]);
  });

  it('a switch set against the train is a loose end until she flips it', () => {
    // On the side branch, with the switch set straight on: the branch is a line of two.
    const b = junction(0);
    const ride = new TrainRide(b, { at: sq(2, 0), heading: 's' });
    expect(kinds(ride.advance(1))).toEqual(['entered', 'knock', 'turned']);
    runOut(ride);
    expect(ride.state).toBe('parked');
    expect(ride.at).toBe(sq(2, 0));
    // She flips it: the next ride goes down the branch, through the switch and along the trunk.
    b.tiles[sq(2, 2)]!.to = 1;
    const again = new TrainRide(b, ride.standing);
    expect(of(again.advance(4), 'entered').map((e) => e.at)).toEqual([sq(2, 1), sq(2, 2), sq(1, 2), sq(0, 2)]);
  });

  it('a piece turned under the engine never throws it off the track', () => {
    const b = row(emptyTable(), 0, 0, 4);
    const ride = new TrainRide(b, standsAt(b));
    ride.advance(2.2);
    b.tiles[sq(2, 0)]!.rot = 1;
    const events = runOut(ride);
    expect(ride.state).toBe('parked');
    expect(ride.at).toBe(sq(2, 0));
    expect(of(events, 'entered')).toEqual([]);
  });

  it('a table swept from under the engine ends the ride where it is', () => {
    const b = row(emptyTable(), 0, 0, 4);
    const ride = new TrainRide(b, standsAt(b));
    ride.advance(1.7);
    b.tiles.fill(null);
    expect(ride.advance(3)).toEqual([{ kind: 'stopped', at: sq(2, 0), along: 2, heading: 'e' }]);
    expect(ride.state).toBe('stopped');
    expect(ride.advance(3)).toEqual([]);
  });

  it('the square under a moving engine cannot be lifted; every other square can', () => {
    const b = row(emptyTable(), 0, 0, 4);
    const ride = new TrainRide(b, standsAt(b));
    expect(ride.canLift(sq(0, 0))).toBe(false);
    ride.advance(1.7);
    expect(ride.at).toBe(sq(2, 0));
    expect(ride.canLift(sq(2, 0))).toBe(false);
    for (const at of [sq(0, 0), sq(1, 0), sq(3, 0), sq(4, 0), sq(6, 3)]) expect(ride.canLift(at)).toBe(true);
    // Standing still again, the engine holds no square down.
    runOut(ride);
    expect(ride.state).toBe('parked');
    expect(ride.canLift(ride.at)).toBe(true);
  });
});

describe('AC7 go()', () => {
  it("with fewer than two pieces it returns 'refused' and asks for nothing", () => {
    const click = vi.fn(clickStandIn);
    const b = emptyTable();
    expect(go(b, standsAt(b), click)).toBe('refused');
    put(b, 3, 3, 'straight');
    expect(go(b, standsAt(b), click)).toBe('refused');
    expect(click).not.toHaveBeenCalled();
  });

  it('with pieces but no track two squares long, it asks for the click-together and takes the longest track', () => {
    const b = emptyTable();
    // Four upright pieces side by side, as an older build could save them, and two more below.
    for (let x = 2; x <= 5; x++) put(b, x, 1, 'straight', 1);
    put(b, 0, 4, 'straight', 1);
    put(b, 1, 4, 'straight', 1);
    expect(tracks(b).every((t) => t.length === 1)).toBe(true);
    const click = vi.fn(clickStandIn);
    const started = go(b, standsAt(b), click);
    expect(click).toHaveBeenCalledTimes(1);
    expect(click).toHaveBeenCalledWith(b);
    if (started === 'refused') throw new Error('refused');
    expect(started.clicked).toBe(true);
    expect(started.ride.standing).toEqual({ at: sq(2, 1), heading: 'e' });
    expect(of(runOut(started.ride), 'knock').map((e) => e.at)).toEqual([sq(5, 1), sq(2, 1)]);
  });

  it("when the click-together joins nothing, it returns 'refused'", () => {
    const b = emptyTable();
    put(b, 1, 1, 'cottage');
    put(b, 6, 3, 'cottage');
    const click = vi.fn(clickStandIn);
    expect(go(b, standsAt(b), click)).toBe('refused');
    expect(click).toHaveBeenCalledTimes(1);
  });

  it('with a track on the table it clicks nothing and starts where the engine stands', () => {
    const b = row(emptyTable(), 0, 0, 5);
    row(b, 3, 0, 2);
    const click = vi.fn(clickStandIn);
    const started = go(b, { at: sq(1, 3), heading: 'e' }, click);
    if (started === 'refused') throw new Error('refused');
    expect(click).not.toHaveBeenCalled();
    expect(started.clicked).toBe(false);
    expect(started.ride.standing).toEqual({ at: sq(1, 3), heading: 'e' });
    expect(started.ride.state).toBe('running');
  });

  it('an engine that stands on no track takes the longest one', () => {
    const b = row(emptyTable(), 0, 0, 5);
    row(b, 4, 4, 6);
    const started = go(b, { at: homeMark(b), heading: 'e' }, clickStandIn);
    if (started === 'refused') throw new Error('refused');
    expect(started.ride.standing).toEqual({ at: sq(0, 0), heading: 'e' });
  });

  it('nothing moves until the ride is stepped: the train never starts by itself', () => {
    const b = row(emptyTable(), 0, 0, 5);
    const started = go(b, standsAt(b), clickStandIn);
    if (started === 'refused') throw new Error('refused');
    expect(started.ride.along).toBe(0);
    expect(started.ride.pose.part).toBe(0.5);
  });
});

describe('AC8 the cottage stop', () => {
  /** A line of five along the top row, with a cottage under its middle square. */
  const lane = () => {
    const b = row(emptyTable(), 0, 0, 4);
    put(b, 2, 1, 'cottage');
    return b;
  };

  it('is 1.5 seconds of the ride clock, which runs at two squares a second', () => {
    expect(SQUARES_PER_SECOND).toBe(2);
    expect(distanceFor(1000)).toBe(2);
    expect(COTTAGE_STOP).toBe(distanceFor(1500));
  });

  it('stops the train for 1.5 seconds beside the cottage, then lets it go on', () => {
    const b = lane();
    const ride = new TrainRide(b, standsAt(b));
    const events = ride.advance(2);
    expect(events.at(-1)).toEqual({ kind: 'cottage', at: sq(2, 0), along: 2, heading: 'e', cottages: [sq(2, 1)] });
    expect(ride.waiting).toBe(true);
    // 1.4 seconds later it has not moved.
    expect(ride.advance(distanceFor(1400))).toEqual([]);
    expect(ride.pose).toEqual({ at: sq(2, 0), from: 'w', heading: 'e', part: 0.5 });
    expect(ride.waiting).toBe(true);
    // At 1.5 seconds the stop is over, and the next step moves it.
    expect(ride.advance(distanceFor(100))).toEqual([]);
    expect(ride.waiting).toBe(false);
    ride.advance(0.25);
    expect(ride.pose.part).toBe(0.75);
    expect(ride.along).toBe(2.25);
  });

  it('once each time it passes: there and back is two stops', () => {
    const b = lane();
    const ride = new TrainRide(b, standsAt(b));
    const events = runOut(ride);
    expect(of(events, 'cottage').map((e) => [e.at, e.along])).toEqual([
      [sq(2, 0), 2],
      [sq(2, 0), 6],
    ]);
    expect(ride.state).toBe('parked');
  });

  it('two cottages beside one square are one stop', () => {
    const b = row(emptyTable(), 1, 0, 4);
    put(b, 2, 0, 'cottage');
    put(b, 2, 2, 'cottage');
    const ride = new TrainRide(b, standsAt(b));
    const events = ride.advance(2);
    expect(of(events, 'cottage')).toEqual([{ kind: 'cottage', at: sq(2, 1), along: 2, heading: 'e', cottages: [sq(2, 0), sq(2, 2)] }]);
    expect(ride.advance(COTTAGE_STOP + 0.25)).toEqual([]);
    expect(ride.pose.part).toBe(0.75);
  });

  it('a cottage that only touches the track at a corner does not stop the train', () => {
    const b = row(emptyTable(), 0, 0, 4);
    put(b, 5, 1, 'cottage');
    const ride = new TrainRide(b, standsAt(b));
    expect(of(runOut(ride), 'cottage')).toEqual([]);
  });

  it('stop() during a cottage stop ends the ride there at once', () => {
    const b = lane();
    const ride = new TrainRide(b, standsAt(b));
    ride.advance(2.5);
    ride.stop();
    expect(ride.advance(0)).toEqual([{ kind: 'stopped', at: sq(2, 0), along: 2, heading: 'e' }]);
    expect(ride.state).toBe('stopped');
  });
});

describe("AC9 friends: the count goes as today's Passenger button makes it go", () => {
  it('one more each press up to four, then all out', () => {
    expect(MAX_FRIENDS).toBe(4);
    const seen = [0];
    for (let i = 0; i < 7; i++) seen.push(nextFriends(seen.at(-1)!));
    expect(seen).toEqual([0, 1, 2, 3, 4, 0, 1, 2]);
  });
});

describe('AC10 Calm: the places the engine shows at', () => {
  it('on a line: each bend, each special piece and each end, for one pass', () => {
    const b = tour();
    const ride = new TrainRide(b, tourStart);
    expect(stops(ride)).toEqual([
      { at: sq(2, 4), heading: 'e', why: 'piece' },
      { at: sq(4, 4), heading: 'n', why: 'bend' },
      { at: sq(4, 3), heading: 's', why: 'end' },
      { at: sq(4, 4), heading: 'w', why: 'bend' },
      { at: sq(2, 4), heading: 'w', why: 'piece' },
      { at: sq(0, 4), heading: 'w', why: 'end' },
    ]);
    // Asking does not move the ride.
    expect(ride.along).toBe(0);
    expect(ride.state).toBe('running');
  });

  it('a switch, a bridge and a tunnel are places too; plain track on the river is not', () => {
    const b = emptyTable();
    put(b, 0, 0, 'straight');
    put(b, 1, 0, 'bridge');
    put(b, 2, 0, 'tunnel');
    put(b, 3, 0, 'straight');
    put(b, 4, 0, 'switch');
    put(b, 5, 0, 'straight');
    const ride = new TrainRide(b, { at: sq(5, 0), heading: 'w' });
    expect(stops(ride).map((s) => [s.at, s.why])).toEqual([
      [sq(4, 0), 'piece'],
      [sq(2, 0), 'piece'],
      [sq(1, 0), 'piece'],
      [sq(0, 0), 'end'],
      [sq(1, 0), 'piece'],
      [sq(2, 0), 'piece'],
      [sq(4, 0), 'piece'],
      [sq(5, 0), 'end'],
    ]);
  });

  it('on a loop: one lap, ending where it began', () => {
    const b = ring(emptyTable(), 1, 0, 3, 2);
    put(b, 2, 1, 'cottage');
    const ride = new TrainRide(b, standsAt(b));
    expect(stops(ride)).toEqual([
      { at: sq(2, 0), heading: 'e', why: 'piece' },
      { at: sq(3, 0), heading: 's', why: 'bend' },
      { at: sq(3, 1), heading: 's', why: 'piece' },
      { at: sq(3, 2), heading: 'w', why: 'bend' },
      { at: sq(2, 2), heading: 'w', why: 'piece' },
      { at: sq(1, 2), heading: 'n', why: 'bend' },
      { at: sq(1, 1), heading: 'n', why: 'piece' },
      { at: sq(1, 0), heading: 'e', why: 'lap' },
    ]);
  });

  it('asked half way out of a square whose next piece has just gone, it lists what the ride will then do', () => {
    const b = row(emptyTable(), 1, 1, 6);
    const ride = new TrainRide(b, standsAt(b));
    ride.advance(2.2);
    b.tiles[sq(4, 1)] = null;
    expect(stops(ride)).toEqual([{ at: sq(1, 1), heading: 'w', why: 'end' }]);
    // The ride itself then does the same.
    const events = runOut(ride);
    expect(of(events, 'knock').map((e) => e.at)).toEqual([sq(3, 1), sq(1, 1)]);
  });

  it('from the middle of a ride it lists what is left of it', () => {
    const b = row(emptyTable(), 1, 1, 6);
    const ride = new TrainRide(b, standsAt(b));
    ride.advance(7.3);
    expect(stops(ride)).toEqual([{ at: sq(1, 1), heading: 'w', why: 'end' }]);
    runOut(ride);
    expect(stops(ride)).toEqual([]);
  });
});

describe('AC11 300 random tables', () => {
  const pick = <T>(rng: Rng, list: readonly T[]) => list[Math.floor(rng() * list.length)];
  const cells = 40;

  /** Three kinds of table: pieces thrown down anywhere, a table tapped out by a child, and a ring with clutter. */
  function randomTable(rng: Rng): Board {
    const family = Math.floor(rng() * 3);
    if (family === 1) {
      const t = new TrainTable({ done: 2, table: [] });
      let at = Math.floor(rng() * cells);
      for (let n = 3 + Math.floor(rng() * 30); n > 0; n--) {
        const kind = rng() < 0.8 ? pick(rng, ['straight', 'curve'] as const) : pick(rng, pieces);
        if (!t.board.tiles[at]) t.place(kind, at);
        const x = (at % 8) + pick(rng, [-1, 0, 1]);
        const y = Math.floor(at / 8) + pick(rng, [-1, 0, 1]);
        at = rng() < 0.75 && x >= 0 && x < 8 && y >= 0 && y < 5 ? y * 8 + x : Math.floor(rng() * cells);
      }
      return t.board;
    }
    const b = emptyTable();
    if (family === 2) {
      const x0 = Math.floor(rng() * 5), y0 = Math.floor(rng() * 3);
      ring(b, x0, y0, x0 + 1 + Math.floor(rng() * (7 - x0)), y0 + 1 + Math.floor(rng() * (4 - y0)));
    }
    for (let n = family === 2 ? Math.floor(rng() * 6) : 3 + Math.floor(rng() * 30); n > 0; n--) {
      const at = Math.floor(rng() * cells);
      if (family === 2 && b.tiles[at]) continue;
      const kind = pick(rng, pieces);
      const tile: Tile = { kind, rot: Math.floor(rng() * 4) };
      if (kind === 'switch') tile.to = rng() < 0.5 ? 0 : 1;
      b.tiles[at] = tile;
    }
    return b;
  }

  const onTrack = (b: Board, at: number) => !!b.tiles[at] && isTrack(b.tiles[at]!.kind);

  /** Step a ride in uneven steps; after every step the engine is on track. Returns its events. */
  function drive(b: Board, ride: TrainRide, rng: Rng, until: () => boolean): RideEvent[] {
    const events: RideEvent[] = [];
    for (let n = 0; n < 5000 && ride.state === 'running' && !until(); n++) {
      events.push(...ride.advance(0.05 + rng() * 1.6));
      expect(onTrack(b, ride.at)).toBe(true);
    }
    for (const e of events) expect(onTrack(b, e.at)).toBe(true);
    return events;
  }

  it('a ride never throws, never leaves track, and a line always parks within twice its length plus two squares', () => {
    let lines = 0, loops = 0, refused = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const rng = seededRng(seed * 7919);
      const b = randomTable(rng);
      const all = tracks(b);
      // Every track square is in one track, once.
      const listed = all.flatMap((t) => t.squares);
      expect(new Set(listed).size).toBe(listed.length);
      expect(listed.length).toBe(b.tiles.filter((t) => t && isTrack(t.kind)).length);

      for (const track of all.filter((t) => t.length >= 2)) {
        // From where the engine would be set down, and from a square picked anywhere along it.
        const starts: Standing[] = [standsAt(b, undefined, track.squares[0]), { at: pick(rng, track.squares), heading: pick(rng, dirs) }];
        for (const start of starts) {
          const ride = new TrainRide(b, standsAt(b, start));
          expect(track.squares).toContain(ride.at);
          if (track.loop) {
            loops++;
            const events = drive(b, ride, rng, () => ride.along >= 2 * track.length + 1);
            expect(ride.state).toBe('running');
            expect(of(events, 'lap')).toHaveLength(2);
            expect(of(events, 'knock')).toEqual([]);
            ride.stop();
            const last = drive(b, ride, rng, () => false);
            expect(ride.state).toBe('stopped');
            expect(last.at(-1)?.kind).toBe('stopped');
            expect(ride.pose.part).toBe(0.5);
          } else {
            lines++;
            const events = drive(b, ride, rng, () => false);
            expect(ride.state).toBe('parked');
            expect(ride.along).toBeLessThanOrEqual(2 * track.length + 2);
            expect(of(events, 'knock').length).toBeLessThanOrEqual(2);
            expect(of(events, 'lap')).toEqual([]);
            expect(events.every((e) => track.squares.includes(e.at))).toBe(true);
            expect([track.squares[0], track.squares.at(-1)]).toContain(ride.at);
          }
          // Calm's list is made without moving anything, and ends.
          expect(stops(new TrainRide(b, standsAt(b, start))).length).toBeLessThanOrEqual(2 * track.length + 2);
        }
      }

      // GO on the table as it lies, with the stand-in for the click-together.
      const started = go(b, standsAt(b), clickStandIn);
      if (started === 'refused') refused++;
      else {
        drive(b, started.ride, rng, () => started.ride.along > 60);
        expect(onTrack(b, started.ride.at)).toBe(true);
      }
    }
    // The tables really did have lines and loops to ride.
    expect(lines).toBeGreaterThan(300);
    expect(loops).toBeGreaterThan(100);
    expect(refused).toBeLessThan(150);
  });

  it('a table changed under a running train never throws and never leaves track', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rng = seededRng(seed * 104729 + 3);
      const b = randomTable(rng);
      const started = go(b, standsAt(b), clickStandIn);
      if (started === 'refused') continue;
      const { ride } = started;
      let knocks = 0;
      for (let n = 0; n < 200 && ride.state === 'running'; n++) {
        const at = Math.floor(rng() * cells);
        const tile = b.tiles[at];
        const move = rng();
        // A child at the table: she lays, lifts (never the engine's own square), turns and flips.
        if (move < 0.3 && !tile) b.tiles[at] = { kind: pick(rng, ['straight', 'curve', 'switch', 'chime', 'cottage'] as const), rot: Math.floor(rng() * 4) };
        else if (move < 0.5 && tile && ride.canLift(at)) b.tiles[at] = null;
        else if (move < 0.7 && tile) tile.rot = (tile.rot + 1) % 4;
        else if (move < 0.8 && tile?.kind === 'switch') tile.to = tile.to ? 0 : 1;
        const events = ride.advance(0.05 + rng() * 1.2);
        knocks += of(events, 'knock').length;
        expect(onTrack(b, ride.at)).toBe(true);
        for (const e of events) expect(onTrack(b, e.at)).toBe(true);
      }
      expect(knocks).toBeLessThanOrEqual(2);
    }
  });
});

describe('AC12 plain rules', () => {
  it('imports nothing but the train rules: no Phaser, no DOM, no timers', () => {
    const src = readFileSync('src/core/lantern/trainRide.ts', 'utf8');
    const imports = [...src.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
    expect(imports).toEqual(['./train']);
    expect(src).not.toMatch(/phaser/i);
    expect(src).not.toMatch(/\b(document|window|navigator|setTimeout|setInterval|requestAnimationFrame|performance|Date)\b/);
  });
});
