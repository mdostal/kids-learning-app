import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { seededRng, type Rng } from '../../src/core/activities/rules';
import { edges, emptyTable, fit, isTrack, joined, loose, pieces, settle, TrainTable, type Board, type Dir, type Kind, type Tile } from '../../src/core/lantern/train';
import {
  calmPlaces,
  COTTAGE_STOP,
  distanceFor,
  go,
  herTrack,
  homeMark,
  MAX_FRIENDS,
  nextFriends,
  SQUARES_PER_SECOND,
  standsAt,
  tracks,
  TrainRide,
  type RideEvent,
  type RideState,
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

/** An engine set down by a test on a square of its choosing, with no wagon. */
const alone = (x: number, y: number, heading: Dir): Standing => ({ at: sq(x, y), heading, wagon: undefined });

/** The square next to `at` on side `d` of the free table. */
function neighbourOn(b: Board, at: number, d: Dir): number {
  const x = (at % b.cols) + (d === 'e' ? 1 : d === 'w' ? -1 : 0);
  const y = Math.floor(at / b.cols) + (d === 's' ? 1 : d === 'n' ? -1 : 0);
  return y * b.cols + x;
}

/** The state of a ride, read fresh (a step may have changed it since the last look). */
const stateOf = (ride: TrainRide): RideState => ride.state;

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
 * piece, in reading order, turns to meet a neighbour by first aid's own fit. It returns the
 * squares whose piece it turned, as the screen's wrapper round the real one will.
 */
function clickStandIn(b: Board): number[] {
  const was = b.tiles.map((t) => t?.rot);
  b.tiles.forEach((tile, at) => {
    if (!tile || !loose(b, at)) return;
    tile.rot = fit(b, at, tile.kind, tile.rot);
    settle(b, at);
  });
  return b.tiles.flatMap((t, at) => (t && t.rot !== was[at] ? [at] : []));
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
const tourStart = alone(0, 4, 'e');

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

/** A balloon: a trunk of two, a switch, and both its branches joined round in a loop of five. One loose end. */
function balloon(to: 0 | 1 = 0): Board {
  const b = emptyTable();
  row(b, 2, 0, 1);
  put(b, 2, 2, 'switch', 0, to);
  put(b, 3, 2, 'straight');
  put(b, 4, 2, 'curve', 3);
  put(b, 4, 1, 'curve', 2);
  put(b, 3, 1, 'straight');
  put(b, 2, 1, 'curve', 1);
  return b;
}

/** A ring of eight with a switch in its top side, and a spur of one square up from the switch. */
function spurRing(to: 0 | 1): Board {
  const b = ring(emptyTable(), 4, 1, 6, 3);
  put(b, 5, 1, 'switch', 0, to);
  put(b, 5, 0, 'straight', 1);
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
    // A longer left leg: the right leg's end now comes first.
    put(b, 1, 3, 'straight', 1);
    expect(tracks(b)[0].squares).toEqual([sq(2, 2), sq(2, 1), sq(1, 1), sq(1, 2), sq(1, 3)]);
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

  it('a track is everything joined together, through all three legs of a switch, however it is set (R8)', () => {
    const all = [sq(2, 0), sq(2, 1), sq(0, 2), sq(1, 2), sq(2, 2), sq(3, 2), sq(4, 2), sq(5, 2)];
    for (const to of [0, 1] as const) expect(tracks(junction(to))).toEqual([{ squares: all, length: 8, loop: false }]);
  });

  it('only a plain ring is a loop: a ring with a switch in it is not (R8)', () => {
    expect(tracks(spurRing(0))).toEqual([expect.objectContaining({ length: 9, loop: false })]);
    const b = ring(emptyTable(), 4, 1, 6, 3);
    put(b, 5, 1, 'switch', 0, 0);
    expect(tracks(b)).toEqual([expect.objectContaining({ length: 8, loop: false })]);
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

  it('a flip never changes which track is hers (R8)', () => {
    for (const at of [sq(2, 0), sq(5, 2), sq(0, 2), sq(2, 2)]) expect(herTrack(junction(0), at)).toEqual(herTrack(junction(1), at));
  });
});

describe('AC2 where the engine stands, with its wagon (R9)', () => {
  const home: Standing = { at: sq(0, 2), heading: 'e', wagon: undefined };

  it('alone on the home mark (column 1, row 3) when no track is two squares long (R6)', () => {
    const b = emptyTable();
    expect(homeMark(b)).toBe(sq(0, 2));
    expect(standsAt(b)).toEqual(home);
    // One piece is not a track to stand on.
    const first = put(b, 4, 1, 'straight');
    expect(standsAt(b, standsAt(b), first)).toEqual(home);
  });

  it('a two-square track holds exactly the train: the wagon on the end farther from her finger', () => {
    const b = emptyTable();
    let engine = standsAt(b);
    engine = standsAt(b, engine, put(b, 4, 1, 'straight'));
    engine = standsAt(b, engine, put(b, 5, 1, 'straight'));
    expect(engine).toEqual({ at: sq(5, 1), heading: 'e', wagon: sq(4, 1) });
  });

  it('on a longer line: the engine on the second square from the end farther from her finger, facing away from it, the wagon on the end', () => {
    const b = row(emptyTable(), 3, 1, 6);
    expect(standsAt(b, home, sq(2, 3))).toEqual({ at: sq(5, 3), heading: 'w', wagon: sq(6, 3) });
    expect(standsAt(b, home, sq(5, 3))).toEqual({ at: sq(2, 3), heading: 'e', wagon: sq(1, 3) });
  });

  it('she changed the middle of an odd line: the tie goes to the end first in reading order', () => {
    const b = row(emptyTable(), 0, 0, 2);
    expect(standsAt(b, home, sq(1, 0))).toEqual({ at: sq(1, 0), heading: 'e', wagon: sq(0, 0) });
    const five = row(emptyTable(), 4, 2, 6);
    expect(standsAt(five, home, sq(4, 4))).toEqual({ at: sq(3, 4), heading: 'e', wagon: sq(2, 4) });
  });

  it('does not move while she builds on the track it is on', () => {
    const b = emptyTable();
    let engine = standsAt(b);
    for (const x of [4, 5, 6, 7, 3, 2]) engine = standsAt(b, engine, put(b, x, 1, 'straight'));
    // It was set down on (5, 1) with its wagon on (4, 1) and stays, though the line now runs past it on both sides.
    expect(engine).toEqual({ at: sq(5, 1), heading: 'e', wagon: sq(4, 1) });
  });

  it('moves again only when she starts a different track, once that one is two squares long', () => {
    const b = row(emptyTable(), 1, 4, 7);
    let engine = standsAt(b);
    expect(engine).toEqual({ at: sq(5, 1), heading: 'e', wagon: sq(4, 1) });
    engine = standsAt(b, engine, put(b, 0, 4, 'straight'));
    expect(engine.at).toBe(sq(5, 1));
    engine = standsAt(b, engine, put(b, 1, 4, 'straight'));
    expect(engine).toEqual({ at: sq(1, 4), heading: 'e', wagon: sq(0, 4) });
    // Back on the first track: it comes over again, to the end farther from her finger.
    engine = standsAt(b, engine, put(b, 3, 1, 'straight'));
    expect(engine).toEqual({ at: sq(6, 1), heading: 'w', wagon: sq(7, 1) });
  });

  it('on a plain ring: on the square half way round from the one she changed, the wagon on the square behind', () => {
    const b = ring(emptyTable(), 4, 1, 6, 3);
    const loop = tracks(b)[0];
    const engine = standsAt(b, home, loop.squares[1]);
    expect(engine.at).toBe(loop.squares[5]);
    expect(engine.wagon).toBe(loop.squares[4]);
    expect(neighbourOn(b, engine.at, engine.heading)).toBe(loop.squares[6]);
  });

  it('on a track with switches: the wagon on the loose end farthest along the rails, a tie going to reading order', () => {
    // From (5, 2) the ends (0, 2) and (2, 0) are both five squares away; (2, 0) comes first.
    const b = junction(0);
    expect(standsAt(b, undefined, sq(5, 2))).toEqual({ at: sq(2, 1), heading: 's', wagon: sq(2, 0) });
    expect(standsAt(b, undefined, sq(2, 0))).toEqual({ at: sq(4, 2), heading: 'w', wagon: sq(5, 2) });
    // An engine on the home mark is on this track already (the trunk begins there): it only sets itself down.
    expect(standsAt(b, home, sq(5, 2))).toEqual({ at: sq(1, 2), heading: 'e', wagon: sq(0, 2) });
  });

  it('on a track with switches the wagon stands on a loose end, even when other squares are farther away', () => {
    // A balloon has one loose end, at the foot of its trunk; the far side of the balloon is farther from (1, 2).
    expect(standsAt(balloon(), undefined, sq(1, 2))).toEqual({ at: sq(1, 2), heading: 'e', wagon: sq(0, 2) });
  });

  it('on a track with switches and no loose end: the wagon on the square farthest along the rails', () => {
    // A balloon whose trunk ends in a lesson bumper has no loose end at all.
    const b = balloon();
    put(b, 0, 2, 'buffer', 2);
    expect(standsAt(b, undefined, sq(3, 1))).toEqual({ at: sq(1, 2), heading: 'e', wagon: sq(0, 2) });
    expect(standsAt(b, undefined, sq(0, 2))).toEqual({ at: sq(4, 2), heading: 'w', wagon: sq(4, 1) });
  });

  it('a flip of a switch does not move the standing engine (R8)', () => {
    const b = junction(0);
    const engine = standsAt(b, undefined, sq(5, 2));
    expect(engine.at).toBe(sq(2, 1));
    b.tiles[sq(2, 2)]!.to = 1;
    expect(standsAt(b, engine, sq(2, 2))).toEqual(engine);
    b.tiles[sq(2, 2)]!.to = 0;
    expect(standsAt(b, engine, sq(2, 2))).toEqual(engine);
  });

  it('a saved table opens with the train on the longest track; a tie goes to reading order', () => {
    const b = row(emptyTable(), 0, 5, 6);
    row(b, 3, 0, 3);
    expect(standsAt(b)).toEqual({ at: sq(1, 3), heading: 'e', wagon: sq(0, 3) });
    const tie = row(emptyTable(), 1, 4, 6);
    row(tie, 3, 0, 2);
    expect(standsAt(tie)).toEqual({ at: sq(5, 1), heading: 'e', wagon: sq(4, 1) });
    const loop = ring(emptyTable(), 1, 0, 3, 2);
    expect(standsAt(loop)).toEqual({ at: sq(1, 0), heading: 'e', wagon: sq(1, 1) });
  });

  it('when its own track is rubbed out it goes to the longest track left, or home', () => {
    const b = row(emptyTable(), 0, 0, 1);
    row(b, 3, 2, 5);
    const engine: Standing = { at: sq(1, 0), heading: 'e', wagon: sq(0, 0) };
    b.tiles[sq(0, 0)] = null;
    expect(standsAt(b, engine, sq(0, 0))).toEqual({ at: sq(3, 3), heading: 'e', wagon: sq(2, 3) });
    for (let x = 2; x <= 5; x++) b.tiles[sq(x, 3)] = null;
    expect(standsAt(b, engine, sq(5, 3))).toEqual(home);
  });

  it('when only the square under its wagon is rubbed out, the train sets itself down again at the end nearest it', () => {
    const b = row(emptyTable(), 0, 0, 4);
    const engine: Standing = { at: sq(1, 0), heading: 'e', wagon: sq(0, 0) };
    b.tiles[sq(0, 0)] = null;
    expect(standsAt(b, engine, sq(0, 0))).toEqual({ at: sq(2, 0), heading: 'e', wagon: sq(1, 0) });
  });

  it('an engine facing a loose end with its wagon behind it stays as it is', () => {
    const b = row(emptyTable(), 0, 0, 3);
    const engine: Standing = { at: sq(3, 0), heading: 'e', wagon: sq(2, 0) };
    expect(standsAt(b, engine)).toEqual(engine);
    expect(standsAt(b, engine, sq(0, 0))).toEqual(engine);
  });

  it('after a ride parks at an end, the train stands by the same rule: engine and wagon have swapped places', () => {
    const b = row(emptyTable(), 1, 1, 6);
    const ride = new TrainRide(b, standsAt(b));
    expect(ride.standing).toEqual({ at: sq(2, 1), heading: 'e', wagon: sq(1, 1) });
    runOut(ride);
    // It parked on the end square (1, 1), facing the loose end, the wagon trailing on (2, 1).
    expect(ride.state).toBe('parked');
    expect(ride.at).toBe(sq(1, 1));
    expect(ride.trail(1)?.at).toBe(sq(2, 1));
    expect(ride.standing).toEqual({ at: sq(2, 1), heading: 'e', wagon: sq(1, 1) });
    expect(standsAt(b, ride.standing)).toEqual(ride.standing);
  });

  it('a ride stopped in mid track leaves the train where it is, wagon behind', () => {
    const b = row(emptyTable(), 1, 0, 7);
    const ride = new TrainRide(b, standsAt(b));
    ride.advance(2.2);
    ride.stop();
    runOut(ride);
    expect(ride.state).toBe('stopped');
    const standing = ride.standing;
    expect(standing.wagon).toBe(standing.at - 1);
    expect(standing.heading).toBe('e');
    expect(standsAt(b, standing)).toEqual(standing);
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
      e('cottageOver', 4, 3, 5, 'n'),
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
    expect(whole.events).toHaveLength(25);
    expect(inPieces(line, 13.5, 7)).toEqual(whole);
    expect(inPieces(line, 13.5, 300)).toEqual(whole);
    // A total that ends right on the middle of a square, where a drifting sum could miss it.
    const loop = () => new TrainRide(ring(emptyTable(), 1, 0, 3, 2), alone(1, 0, 'e'));
    const laps = inPieces(loop, 24, 1);
    expect(of(laps.events, 'lap')).toHaveLength(3);
    expect(inPieces(loop, 24, 7).events).toEqual(laps.events);
    expect(inPieces(loop, 24, 300).events).toEqual(laps.events);
  });

  it('says where the engine is inside its square, for the one who draws it', () => {
    const ride = new TrainRide(row(emptyTable(), 0, 0, 3), alone(0, 0, 'e'));
    expect(ride.pose).toEqual({ at: sq(0, 0), from: 'w', heading: 'e', part: 0.5 });
    ride.advance(0.25);
    expect(ride.pose).toEqual({ at: sq(0, 0), from: 'w', heading: 'e', part: 0.75 });
    ride.advance(0.5);
    expect(ride.pose).toEqual({ at: sq(1, 0), from: 'w', heading: 'e', part: 0.25 });
    expect(ride.at).toBe(sq(1, 0));
    expect(ride.heading).toBe('e');
  });

  it('one step is never more than 4096 squares, so a wild number cannot hang the page', () => {
    const ride = new TrainRide(ring(emptyTable(), 1, 0, 3, 2), alone(1, 0, 'e'));
    const events = ride.advance(1e9);
    expect(ride.along).toBe(4096);
    expect(of(events, 'lap')).toHaveLength(512);
    expect(ride.state).toBe('running');
  });

  it('the state can be read and not set from outside', () => {
    const ride = new TrainRide(row(emptyTable(), 0, 0, 3), alone(0, 0, 'e'));
    expect(() => {
      (ride as unknown as { state: string }).state = 'parked';
    }).toThrow(TypeError);
    expect(ride.state).toBe('running');
  });

  it('a step of nothing, less than nothing or not a number moves nothing', () => {
    const ride = new TrainRide(row(emptyTable(), 0, 0, 3), alone(0, 0, 'e'));
    for (const d of [0, -3, NaN, Infinity, -Infinity]) expect(ride.advance(d)).toEqual([]);
    expect(ride.pose.part).toBe(0.5);
    expect(ride.along).toBe(0);
  });
});

describe('AC4 on a line: to the end ahead, back to the other end, and it parks', () => {
  it('from the middle: knocks at the end ahead, runs back, knocks at the other end and parks there', () => {
    const b = row(emptyTable(), 1, 1, 6);
    const ride = new TrainRide(b, alone(3, 1, 'e'));
    const events = runOut(ride);
    expect(of(events, 'knock').map((e) => e.at)).toEqual([sq(6, 1), sq(1, 1)]);
    expect(of(events, 'turned').map((e) => e.at)).toEqual([sq(6, 1)]);
    expect(events.at(-1)).toEqual({ kind: 'parked', at: sq(1, 1), along: 8, heading: 'w' });
    expect(ride.state).toBe('parked');
    expect(ride.at).toBe(sq(1, 1));
  });

  it('from an end: runs to the far end and comes back to park where it began', () => {
    const b = row(emptyTable(), 1, 1, 6);
    const ride = new TrainRide(b, alone(1, 1, 'e'));
    const events = runOut(ride);
    expect(of(events, 'knock').map((e) => e.at)).toEqual([sq(6, 1), sq(1, 1)]);
    expect(ride.at).toBe(sq(1, 1));
    expect(ride.along).toBe(10);
  });

  it('never more than two knocks, and nothing more once it has parked', () => {
    const b = row(emptyTable(), 1, 1, 2);
    const ride = new TrainRide(b, alone(1, 1, 'e'));
    const events = runOut(ride);
    expect(kinds(events)).toEqual(['entered', 'knock', 'turned', 'entered', 'knock', 'parked']);
    expect(ride.advance(50)).toEqual([]);
    expect(ride.at).toBe(sq(1, 1));
  });

  it('the two-square train faces its loose end: it knocks at once, turns, and the two swap squares', () => {
    const b = row(emptyTable(), 0, 0, 1);
    const ride = new TrainRide(b, standsAt(b));
    expect(ride.standing).toEqual({ at: sq(1, 0), heading: 'e', wagon: sq(0, 0) });
    expect(ride.state).toBe('running');
    // Nothing happens until the ride is stepped.
    expect(ride.advance(0)).toEqual([]);
    expect(runOut(ride)).toEqual([
      { kind: 'knock', at: sq(1, 0), along: 0, heading: 'e' },
      { kind: 'turned', at: sq(1, 0), along: 0, heading: 'w' },
      { kind: 'entered', at: sq(0, 0), along: 0.5, heading: 'w' },
      { kind: 'knock', at: sq(0, 0), along: 1, heading: 'w' },
      { kind: 'parked', at: sq(0, 0), along: 1, heading: 'w' },
    ]);
    expect(ride.trail(1)?.at).toBe(sq(1, 0));
  });

  it('a ride begun where no track goes on is parked at once and says nothing', () => {
    const b = emptyTable();
    put(b, 3, 3, 'straight');
    for (const start of [alone(3, 3, 'e'), alone(0, 2, 'e')]) {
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
    const ride = new TrainRide(b, alone(0, 1, 'e'));
    const events = runOut(ride);
    expect(of(events, 'knock')).toEqual([]);
    // Arriving at a lesson stop is an event of its own.
    expect(of(events, 'atStop')).toEqual([
      { kind: 'atStop', at: sq(3, 1), along: 3, heading: 'e' },
      { kind: 'atStop', at: sq(0, 1), along: 6, heading: 'w' },
    ]);
    expect(of(events, 'turned').map((e) => e.at)).toEqual([sq(3, 1)]);
    expect(events.at(-1)?.kind).toBe('parked');
    expect(ride.at).toBe(sq(0, 1));
  });
});

describe('AC5 on a loop: laps until stop(), then halts at the middle of the next square it enters (R13)', () => {
  const start = (b: Board) => new TrainRide(b, alone(1, 0, 'e'));

  it('laps and laps, and never parks or knocks', () => {
    const ride = start(ring(emptyTable(), 1, 0, 3, 2));
    const events = ride.advance(80);
    expect(of(events, 'lap').map((e) => e.along)).toEqual([8, 16, 24, 32, 40, 48, 56, 64, 72, 80]);
    expect(of(events, 'lap').every((e) => e.at === sq(1, 0))).toBe(true);
    expect(of(events, 'bend')).toHaveLength(40);
    expect(of(events, 'knock')).toEqual([]);
    expect(ride.state).toBe('running');
  });

  it('asked on its way out of a square: it halts at the middle of the next one, and says how far that is', () => {
    const ride = start(ring(emptyTable(), 1, 0, 3, 2));
    ride.advance(8.2);
    expect(ride.at).toBe(sq(1, 0));
    expect(ride.haltIn).toBeUndefined();
    ride.stop();
    expect(ride.haltIn).toBeCloseTo(0.8, 9);
    ride.advance(0.3);
    expect(ride.haltIn).toBeCloseTo(0.5, 9);
    const events = ride.advance(5);
    expect(events).toEqual([{ kind: 'stopped', at: sq(2, 0), along: 9, heading: 'e' }]);
    expect(ride.state).toBe('stopped');
    expect(ride.haltIn).toBeUndefined();
    expect(ride.pose).toEqual({ at: sq(2, 0), from: 'w', heading: 'e', part: 0.5 });
    expect(ride.advance(5)).toEqual([]);
    expect(ride.standing).toEqual({ at: sq(2, 0), heading: 'e', wagon: sq(1, 0) });
  });

  it('asked on its way into a square: never the one it is in, but the next it enters', () => {
    const ride = start(ring(emptyTable(), 1, 0, 3, 2));
    ride.advance(8.7);
    expect(ride.at).toBe(sq(2, 0));
    ride.stop();
    expect(ride.haltIn).toBeCloseTo(1.3, 9);
    expect(ride.advance(5)).toEqual([
      { kind: 'entered', at: sq(3, 0), along: 9.5, heading: 'e' },
      { kind: 'deck', at: sq(3, 0), along: 9.5, heading: 'e' },
      { kind: 'stopped', at: sq(3, 0), along: 10, heading: 's' },
    ]);
  });

  it('asked before the first step: it runs one square and halts', () => {
    const ride = start(ring(emptyTable(), 1, 0, 3, 2));
    ride.stop();
    expect(ride.haltIn).toBe(1);
    expect(kinds(ride.advance(5))).toEqual(['entered', 'stopped']);
    expect(ride.at).toBe(sq(2, 0));
  });

  it('with no next square ahead, the end does what an end does: a first knock turns it, and it halts one square back', () => {
    const b = row(emptyTable(), 1, 1, 6);
    const ride = new TrainRide(b, alone(1, 1, 'e'));
    ride.advance(4.9);
    expect(ride.at).toBe(sq(6, 1));
    ride.stop();
    expect(ride.haltIn).toBeCloseTo(1.1, 9);
    expect(ride.advance(3)).toEqual([
      { kind: 'knock', at: sq(6, 1), along: 5, heading: 'e' },
      { kind: 'turned', at: sq(6, 1), along: 5, heading: 'w' },
      { kind: 'entered', at: sq(5, 1), along: 5.5, heading: 'w' },
      { kind: 'stopped', at: sq(5, 1), along: 6, heading: 'w' },
    ]);
  });

  it('with no next square ahead and one knock already had, it parks there', () => {
    const b = row(emptyTable(), 1, 1, 6);
    const ride = new TrainRide(b, alone(1, 1, 'e'));
    ride.advance(9.7);
    expect(ride.at).toBe(sq(1, 1));
    ride.stop();
    expect(ride.haltIn).toBeCloseTo(0.3, 9);
    expect(kinds(ride.advance(3))).toEqual(['knock', 'parked']);
    expect(ride.state).toBe('parked');
  });

  it('the square it halts on rings its chime, and gives no cottage stop', () => {
    const b = row(emptyTable(), 0, 0, 4);
    put(b, 2, 0, 'chime');
    put(b, 2, 1, 'cottage');
    const ride = new TrainRide(b, alone(0, 0, 'e'));
    ride.advance(1.2);
    ride.stop();
    expect(kinds(ride.advance(3))).toEqual(['entered', 'chime', 'stopped']);
    expect(ride.at).toBe(sq(2, 0));
  });
});

describe('AC6 the table is read at every step', () => {
  it('a piece laid ahead joins in', () => {
    const b = row(emptyTable(), 0, 0, 2);
    const ride = new TrainRide(b, alone(0, 0, 'e'));
    ride.advance(1.2);
    put(b, 3, 0, 'straight');
    const events = ride.advance(2);
    expect(of(events, 'entered').map((e) => e.at)).toEqual([sq(2, 0), sq(3, 0)]);
    expect(of(events, 'knock').map((e) => e.at)).toEqual([sq(3, 0)]);
  });

  it('a piece lifted ahead makes a loose end', () => {
    const b = row(emptyTable(), 0, 0, 4);
    const ride = new TrainRide(b, alone(0, 0, 'e'));
    ride.advance(1.2);
    b.tiles[sq(3, 0)] = null;
    const events = ride.advance(2);
    expect(of(events, 'knock')).toEqual([{ kind: 'knock', at: sq(2, 0), along: 2, heading: 'e' }]);
    expect(ride.heading).toBe('w');
  });

  it('a piece lifted right in front of it: it knocks at the edge, never leaves the track and still parks', () => {
    const b = row(emptyTable(), 0, 0, 4);
    const ride = new TrainRide(b, alone(0, 0, 'e'));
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
    const straightOn = new TrainRide(ahead, alone(0, 2, 'e'));
    expect(of(straightOn.advance(4), 'entered').map((e) => e.at)).toEqual([sq(1, 2), sq(2, 2), sq(3, 2), sq(4, 2)]);

    const b = junction(0);
    const ride = new TrainRide(b, alone(0, 2, 'e'));
    const events = ride.advance(0.7);
    b.tiles[sq(2, 2)]!.to = 1;
    events.push(...ride.advance(3.3));
    expect(of(events, 'entered').map((e) => e.at)).toEqual([sq(1, 2), sq(2, 2), sq(2, 1), sq(2, 0)]);
    expect(of(events, 'bend')).toEqual([{ kind: 'bend', at: sq(2, 2), along: 2, heading: 'n' }]);
  });

  it('a flip counts until the engine reaches the middle of the switch from the trunk side, and not after (R1)', () => {
    // Already on the switch square, not yet at its middle: the flip still counts.
    const b = junction(0);
    const ride = new TrainRide(b, alone(0, 2, 'e'));
    ride.advance(1.7);
    expect(ride.at).toBe(sq(2, 2));
    b.tiles[sq(2, 2)]!.to = 1;
    expect(of(ride.advance(1), 'entered').map((e) => e.at)).toEqual([sq(2, 1)]);
    // Past the middle, on its way out straight on: the flip comes too late.
    const late = junction(0);
    const past = new TrainRide(late, alone(0, 2, 'e'));
    past.advance(2.2);
    late.tiles[sq(2, 2)]!.to = 1;
    const events = past.advance(1);
    expect(of(events, 'entered').map((e) => e.at)).toEqual([sq(3, 2)]);
    expect(of(events, 'knock')).toEqual([]);
  });

  it('a train arriving on either branch runs out through the trunk, however the switch is set (R1)', () => {
    for (const to of [0, 1] as const) {
      const b = junction(to);
      const along = new TrainRide(b, alone(4, 2, 'w'));
      const ahead = along.advance(4);
      expect(of(ahead, 'entered').map((e) => e.at)).toEqual([sq(3, 2), sq(2, 2), sq(1, 2), sq(0, 2)]);
      expect(of(ahead, 'knock').map((e) => e.at)).toEqual([sq(0, 2)]);
      expect(of(ahead, 'bend')).toEqual([]);
      const down = new TrainRide(b, alone(2, 0, 's'));
      const side = down.advance(4);
      expect(of(side, 'entered').map((e) => e.at)).toEqual([sq(2, 1), sq(2, 2), sq(1, 2), sq(0, 2)]);
      expect(of(side, 'bend')).toEqual([{ kind: 'bend', at: sq(2, 2), along: 2, heading: 'w' }]);
      expect(of(side, 'knock').map((e) => e.at)).toEqual([sq(0, 2)]);
    }
  });

  it('coming back from the trunk it takes the branch the switch is set to (R1)', () => {
    // Down the side branch, out along the trunk, a knock, and back: now straight on, where the switch points.
    const b = junction(0);
    const ride = new TrainRide(b, alone(2, 0, 's'));
    const events = runOut(ride);
    expect(of(events, 'knock').map((e) => e.at)).toEqual([sq(0, 2), sq(5, 2)]);
    expect(ride.state).toBe('parked');
    expect(ride.at).toBe(sq(5, 2));
    expect(ride.along).toBe(9);
  });

  it('a piece that no longer carries the engine the way it is going ends the ride at once: no knock, no run across the sleepers', () => {
    // The screen never turns the square under a moving engine (canChange); the machine holds anyway.
    for (const far of [1.7, 2.2]) {
      const b = row(emptyTable(), 0, 0, 4);
      const ride = new TrainRide(b, alone(0, 0, 'e'));
      ride.advance(far);
      expect(ride.at).toBe(sq(2, 0));
      const pose = ride.pose;
      b.tiles[sq(2, 0)]!.rot = 1;
      expect(ride.advance(0.4)).toEqual([{ kind: 'stopped', at: sq(2, 0), along: expect.closeTo(far, 9), heading: 'e' }]);
      expect(ride.state).toBe('stopped');
      expect(ride.pose).toEqual(pose);
      expect(ride.advance(3)).toEqual([]);
    }
  });

  it('another piece laid on the square under it that carries it the same way changes nothing', () => {
    const b = row(emptyTable(), 0, 0, 4);
    const ride = new TrainRide(b, alone(0, 0, 'e'));
    ride.advance(1.7);
    put(b, 2, 0, 'bridge');
    expect(of(ride.advance(1), 'entered').map((e) => e.at)).toEqual([sq(3, 0)]);
    expect(ride.state).toBe('running');
  });

  it('a table swept from under the engine ends the ride where it is, on the next step', () => {
    const b = row(emptyTable(), 0, 0, 4);
    const ride = new TrainRide(b, alone(0, 0, 'e'));
    ride.advance(1.7);
    b.tiles.fill(null);
    expect(ride.advance(0)).toEqual([{ kind: 'stopped', at: sq(2, 0), along: expect.closeTo(1.7, 9), heading: 'e' }]);
    expect(ride.state).toBe('stopped');
    expect(ride.advance(3)).toEqual([]);
  });

  it('a sweep while it stands at a cottage ends the ride on the next step: in mid line, at the first end and at the second', () => {
    // In mid line.
    const mid = row(emptyTable(), 0, 0, 4);
    put(mid, 2, 1, 'cottage');
    // At the first end it reaches.
    const first = row(emptyTable(), 0, 0, 4);
    put(first, 4, 1, 'cottage');
    // At the second end, where it would have parked after the stop.
    const second = row(emptyTable(), 0, 0, 4);
    put(second, 0, 1, 'cottage');
    for (const [b, far, at, start] of [[mid, 2.5, sq(2, 0), alone(0, 0, 'e')], [first, 4.5, sq(4, 0), alone(0, 0, 'e')], [second, 6.5, sq(0, 0), alone(2, 0, 'e')]] as const) {
      const ride = new TrainRide(b, start);
      ride.advance(far);
      expect([ride.at, ride.waiting]).toEqual([at, true]);
      b.tiles.fill(null);
      expect(kinds(ride.advance(0.1))).toEqual(['stopped']);
      expect(ride.state).toBe('stopped');
      expect(ride.waiting).toBe(false);
    }
  });

  it('the square under a moving engine cannot be changed (lifted or turned); every other square can', () => {
    const b = row(emptyTable(), 0, 0, 4);
    const ride = new TrainRide(b, alone(0, 0, 'e'));
    expect(ride.canChange(sq(0, 0))).toBe(false);
    ride.advance(1.7);
    expect(ride.at).toBe(sq(2, 0));
    expect(ride.canChange(sq(2, 0))).toBe(false);
    for (const at of [sq(0, 0), sq(1, 0), sq(3, 0), sq(4, 0), sq(6, 3)]) expect(ride.canChange(at)).toBe(true);
    // Standing still again, the engine holds no square down.
    runOut(ride);
    expect(ride.state).toBe('parked');
    expect(ride.canChange(ride.at)).toBe(true);
  });
});

describe('R8 a ride is a walk along the rails', () => {
  it('a balloon is run twice, with two knocks at the trunk end, and no lap', () => {
    for (const to of [0, 1] as const) {
      const ride = new TrainRide(balloon(to), alone(0, 2, 'e'));
      const events = runOut(ride);
      expect(of(events, 'knock').map((e) => [e.at, e.along])).toEqual([
        [sq(0, 2), 10],
        [sq(0, 2), 20],
      ]);
      expect(of(events, 'lap')).toEqual([]);
      expect(events.at(-1)).toEqual({ kind: 'parked', at: sq(0, 2), along: 20, heading: 'w' });
      // Round the balloon one way, then the same way again: the switch sends it, not the train.
      const first = to === 0 ? sq(3, 2) : sq(2, 1);
      expect(of(events, 'entered').filter((e) => e.along === 2.5 || e.along === 12.5).map((e) => e.at)).toEqual([first, first]);
    }
  });

  it('a ring with a spur: one knock at the spur end, then it laps for ever', () => {
    const ride = new TrainRide(spurRing(1), alone(4, 2, 'n'));
    const events = ride.advance(40);
    expect(of(events, 'knock')).toEqual([{ kind: 'knock', at: sq(5, 0), along: 3, heading: 'n' }]);
    expect(of(events, 'lap').map((e) => [e.at, e.along])).toEqual([
      [sq(5, 1), 12],
      [sq(5, 1), 20],
      [sq(5, 1), 28],
      [sq(5, 1), 36],
    ]);
    expect(ride.state).toBe('running');
  });

  it('a ring with a spur, the other way round: it never meets the spur and laps from the start', () => {
    const ride = new TrainRide(spurRing(1), alone(4, 2, 's'));
    const events = ride.advance(40);
    expect(of(events, 'knock')).toEqual([]);
    expect(of(events, 'lap').map((e) => e.along)).toEqual([8, 16, 24, 32, 40]);
  });

  it('a lap gives the train its two knocks back: knock, close the line into a ring, lap, open it again, and it is a fresh there and back', () => {
    const b = ring(emptyTable(), 1, 0, 3, 2);
    b.tiles[sq(2, 0)] = null;
    const ride = new TrainRide(b, alone(3, 0, 's'));
    const first = ride.advance(6.2);
    expect(of(first, 'knock')).toEqual([{ kind: 'knock', at: sq(1, 0), along: 6, heading: 'e' }]);
    // She closes the gap behind it.
    put(b, 2, 0, 'straight');
    const round = ride.advance(8);
    expect(of(round, 'knock')).toEqual([]);
    expect(of(round, 'lap')).toEqual([{ kind: 'lap', at: sq(1, 0), along: 14, heading: 's' }]);
    // She opens it again: a knock at each end before it parks.
    b.tiles[sq(2, 0)] = null;
    const last = runOut(ride);
    expect(of(last, 'knock').map((e) => [e.at, e.along])).toEqual([
      [sq(3, 0), 20],
      [sq(1, 0), 26],
    ]);
    expect(last.at(-1)?.kind).toBe('parked');
  });

  it('a knock at the edge clears the lap memory too: no false lap on the way back up a balloon trunk', () => {
    // Out along the trunk, round the balloon, and back down the trunk; then the piece ahead is lifted.
    const b = balloon();
    const ride = new TrainRide(b, alone(1, 2, 'e'));
    ride.advance(8.2);
    expect([ride.at, ride.heading]).toEqual([sq(1, 2), 'w']);
    b.tiles[sq(0, 2)] = null;
    const events = ride.advance(3);
    expect(kinds(events).slice(0, 2)).toEqual(['knock', 'turned']);
    expect(of(events, 'lap')).toEqual([]);
  });
});

describe('R10 the trail: where the wagon is drawn', () => {
  it('is seeded with the wagon square, so it is known from the first step', () => {
    const b = row(emptyTable(), 0, 0, 4);
    const ride = new TrainRide(b, standsAt(b));
    expect(ride.pose).toEqual({ at: sq(1, 0), from: 'w', heading: 'e', part: 0.5 });
    expect(ride.trail(0)).toEqual(ride.pose);
    expect(ride.trail(1)).toEqual({ at: sq(0, 0), from: 'w', heading: 'e', part: 0.5 });
    expect(ride.trail(1.25)).toBeUndefined();
    ride.advance(0.25);
    expect(ride.trail(1)).toEqual({ at: sq(0, 0), from: 'w', heading: 'e', part: 0.75 });
    ride.advance(0.5);
    expect(ride.pose).toEqual({ at: sq(2, 0), from: 'w', heading: 'e', part: 0.25 });
    expect(ride.trail(1)).toEqual({ at: sq(1, 0), from: 'w', heading: 'e', part: 0.25 });
    expect(ride.trail(1.5)).toEqual({ at: sq(0, 0), from: 'w', heading: 'e', part: 0.75 });
    expect(ride.trail(2)).toBeUndefined();
    expect(ride.trail(-1)).toBeUndefined();
    expect(ride.trail(NaN)).toBeUndefined();
  });

  it('with no wagon given there is no trail until the engine has run that far', () => {
    const ride = new TrainRide(row(emptyTable(), 0, 0, 4), alone(0, 0, 'e'));
    expect(ride.trail(1)).toBeUndefined();
    ride.advance(0.75);
    expect(ride.trail(1)).toBeUndefined();
    ride.advance(0.5);
    expect(ride.trail(1)).toEqual({ at: sq(0, 0), from: 'w', heading: 'e', part: 0.75 });
  });

  it('follows the path the engine ran round a bend, with the way out it really took', () => {
    const ride = new TrainRide(tour(), tourStart);
    ride.advance(5);
    expect(ride.at).toBe(sq(4, 3));
    expect(ride.trail(1)).toEqual({ at: sq(4, 4), from: 'w', heading: 'n', part: 0.5 });
    expect(ride.trail(1.25)).toEqual({ at: sq(4, 4), from: 'w', heading: 'n', part: 0.25 });
    expect(ride.trail(0.75)).toEqual({ at: sq(4, 4), from: 'w', heading: 'n', part: 0.75 });
  });

  it('through a switch flipped while the engine was coming in, the trail bends the way the engine went', () => {
    const b = junction(0);
    const ride = new TrainRide(b, alone(0, 2, 'e'));
    ride.advance(1.7);
    expect(ride.pose).toEqual({ at: sq(2, 2), from: 'w', heading: 'e', part: expect.closeTo(0.2, 9) });
    b.tiles[sq(2, 2)]!.to = 1;
    ride.advance(1.3);
    expect(ride.at).toBe(sq(2, 1));
    expect(ride.trail(1.25)).toEqual({ at: sq(2, 2), from: 'w', heading: 'n', part: expect.closeTo(0.25, 9) });
  });

  it('at a turn-back the path folds on itself: the wagon runs on to the end while the engine comes back', () => {
    const b = row(emptyTable(), 0, 0, 1);
    const ride = new TrainRide(b, standsAt(b));
    ride.advance(0.25);
    expect(ride.pose).toEqual({ at: sq(1, 0), from: 'e', heading: 'w', part: 0.75 });
    expect(ride.trail(1)).toEqual({ at: sq(0, 0), from: 'w', heading: 'e', part: 0.75 });
    ride.advance(0.25);
    // They meet at the edge between the two squares.
    expect(ride.pose).toEqual({ at: sq(0, 0), from: 'e', heading: 'w', part: 0 });
    expect(ride.trail(1)).toEqual({ at: sq(1, 0), from: 'w', heading: 'e', part: 0 });
    ride.advance(0.5);
    expect(ride.state).toBe('parked');
    expect(ride.at).toBe(sq(0, 0));
    expect(ride.trail(1)).toEqual({ at: sq(1, 0), from: 'e', heading: 'w', part: 0.5 });
  });

  it('standing at a cottage, the wagon stands too', () => {
    const b = row(emptyTable(), 0, 0, 4);
    put(b, 3, 1, 'cottage');
    const ride = new TrainRide(b, standsAt(b));
    ride.advance(2);
    expect(ride.waiting).toBe(true);
    const wagon = ride.trail(1);
    expect(wagon).toEqual({ at: sq(2, 0), from: 'w', heading: 'e', part: 0.5 });
    ride.advance(1.3);
    expect(ride.trail(1)).toEqual(wagon);
  });

  it('keeps the last twenty squares of path on a ride that never ends', () => {
    const ride = new TrainRide(ring(emptyTable(), 1, 0, 3, 2), alone(1, 0, 'e'));
    ride.advance(1000);
    expect(ride.trail(16)?.at).toBe(sq(1, 0));
    expect(ride.trail(20)).toBeDefined();
    expect(ride.trail(21)).toBeUndefined();
  });
});

describe('AC7 go()', () => {
  it('with fewer than two pieces it is refused and asks for nothing', () => {
    const b = emptyTable();
    const click = vi.fn(() => clickStandIn(b));
    expect(go(b, standsAt(b), click)).toEqual({ clicked: [], refused: true });
    put(b, 3, 3, 'straight');
    expect(go(b, standsAt(b), click)).toEqual({ clicked: [], refused: true });
    expect(click).not.toHaveBeenCalled();
  });

  it('with pieces but no track two squares long, it asks for the click-together and takes the longest track', () => {
    const b = emptyTable();
    // Four upright pieces side by side, as an older build could save them, and two more below.
    for (let x = 2; x <= 5; x++) put(b, x, 1, 'straight', 1);
    put(b, 0, 4, 'straight', 1);
    put(b, 1, 4, 'straight', 1);
    expect(tracks(b).every((t) => t.length === 1)).toBe(true);
    const click = vi.fn(() => clickStandIn(b));
    const { ride, clicked, refused } = go(b, standsAt(b), click);
    expect(click).toHaveBeenCalledTimes(1);
    expect(refused).toBe(false);
    // The squares that turned, for the screen to show turning.
    expect(clicked).toEqual([sq(2, 1), sq(3, 1), sq(4, 1), sq(5, 1), sq(0, 4), sq(1, 4)]);
    expect(ride!.standing).toEqual({ at: sq(3, 1), heading: 'e', wagon: sq(2, 1) });
    expect(of(runOut(ride!), 'knock').map((e) => e.at)).toEqual([sq(5, 1), sq(2, 1)]);
  });

  it('when the click-together joins nothing it is refused, and still says which squares turned', () => {
    const b = emptyTable();
    put(b, 1, 1, 'cottage');
    put(b, 6, 3, 'cottage');
    const click = vi.fn(() => clickStandIn(b));
    expect(go(b, standsAt(b), click)).toEqual({ clicked: [], refused: true });
    expect(click).toHaveBeenCalledTimes(1);
    // Two pieces far apart: one turns, nothing joins.
    const apart = emptyTable();
    put(apart, 1, 1, 'straight');
    put(apart, 6, 3, 'straight');
    const turnOne = () => {
      apart.tiles[sq(6, 3)]!.rot = 1;
      return [sq(6, 3)];
    };
    expect(go(apart, standsAt(apart), turnOne)).toEqual({ clicked: [sq(6, 3)], refused: true });
  });

  it('with a track on the table it clicks nothing and starts where the train stands', () => {
    const b = row(emptyTable(), 0, 0, 5);
    row(b, 3, 0, 2);
    const click = vi.fn(() => clickStandIn(b));
    const { ride, clicked, refused } = go(b, { at: sq(1, 3), heading: 'e', wagon: sq(0, 3) }, click);
    expect(click).not.toHaveBeenCalled();
    expect([clicked, refused]).toEqual([[], false]);
    expect(ride!.standing).toEqual({ at: sq(1, 3), heading: 'e', wagon: sq(0, 3) });
    expect(ride!.state).toBe('running');
  });

  it('an engine that stands on no track takes the longest one', () => {
    const b = row(emptyTable(), 0, 0, 5);
    row(b, 4, 4, 6);
    const { ride } = go(b, standsAt(emptyTable()), () => clickStandIn(b));
    expect(ride!.standing).toEqual({ at: sq(1, 0), heading: 'e', wagon: sq(0, 0) });
  });

  it('nothing moves until the ride is stepped: the train never starts by itself', () => {
    const b = row(emptyTable(), 0, 0, 5);
    const { ride } = go(b, standsAt(b), () => clickStandIn(b));
    expect(ride!.along).toBe(0);
    expect(ride!.pose.part).toBe(0.5);
  });
});

describe('AC8 the cottage stop', () => {
  /** A line of five along the top row, with a cottage under its middle square. */
  const lane = () => {
    const b = row(emptyTable(), 0, 0, 4);
    put(b, 2, 1, 'cottage');
    return b;
  };
  /** Along two, round a bend and down two, with a cottage in the crook: it touches (1, 0) and (2, 1). */
  const crook = () => {
    const b = row(emptyTable(), 0, 0, 1);
    put(b, 2, 0, 'curve', 2);
    put(b, 2, 1, 'straight', 1);
    put(b, 2, 2, 'straight', 1);
    put(b, 1, 1, 'cottage');
    return b;
  };
  /** A ring of eight with a cottage in its middle: it touches four squares of the ring. */
  const yard = () => {
    const b = ring(emptyTable(), 1, 0, 3, 2);
    put(b, 2, 1, 'cottage');
    return b;
  };
  /** Step until the engine has run `far` squares, however long it stands at cottages. */
  const runTo = (ride: TrainRide, far: number) => {
    const events: RideEvent[] = [];
    for (let n = 0; n < 2000 && ride.state === 'running' && ride.along < far; n++) events.push(...ride.advance(0.25));
    return events;
  };
  const cottageStops = (events: RideEvent[]) => of(events, 'cottage').map((e) => [e.at, e.along]);

  it('is 1.5 seconds of the ride clock, which runs at two squares a second', () => {
    expect(SQUARES_PER_SECOND).toBe(2);
    expect(distanceFor(1000)).toBe(2);
    expect(COTTAGE_STOP).toBe(distanceFor(1500));
  });

  it('stops the train for 1.5 seconds beside the cottage, says when the stop is over, then lets it go on', () => {
    const b = lane();
    const ride = new TrainRide(b, alone(0, 0, 'e'));
    const events = ride.advance(2);
    expect(events.at(-1)).toEqual({ kind: 'cottage', at: sq(2, 0), along: 2, heading: 'e', cottages: [sq(2, 1)] });
    expect(ride.waiting).toBe(true);
    // 1.4 seconds later it has not moved.
    expect(ride.advance(distanceFor(1400))).toEqual([]);
    expect(ride.pose).toEqual({ at: sq(2, 0), from: 'w', heading: 'e', part: 0.5 });
    expect(ride.waiting).toBe(true);
    // At 1.5 seconds the stop is over, and the next step moves it.
    expect(ride.advance(distanceFor(100))).toEqual([{ kind: 'cottageOver', at: sq(2, 0), along: 2, heading: 'e' }]);
    expect(ride.waiting).toBe(false);
    ride.advance(0.25);
    expect(ride.pose.part).toBe(0.75);
    expect(ride.along).toBe(2.25);
  });

  it('once each time it passes: there and back is two stops', () => {
    const ride = new TrainRide(lane(), alone(0, 0, 'e'));
    const events = runOut(ride);
    expect(cottageStops(events)).toEqual([
      [sq(2, 0), 2],
      [sq(2, 0), 6],
    ]);
    expect(of(events, 'cottageOver')).toHaveLength(2);
    expect(ride.state).toBe('parked');
  });

  it('two cottages beside one square are one stop', () => {
    const b = row(emptyTable(), 1, 0, 4);
    put(b, 2, 0, 'cottage');
    put(b, 2, 2, 'cottage');
    const ride = new TrainRide(b, alone(0, 1, 'e'));
    const events = ride.advance(2);
    expect(of(events, 'cottage')).toEqual([{ kind: 'cottage', at: sq(2, 1), along: 2, heading: 'e', cottages: [sq(2, 0), sq(2, 2)] }]);
    expect(kinds(ride.advance(COTTAGE_STOP + 0.25))).toEqual(['cottageOver']);
    expect(ride.pose.part).toBe(0.75);
  });

  it('a cottage in the crook of a bend touches two squares of the track and stops the train once each pass (R12)', () => {
    const ride = new TrainRide(crook(), alone(0, 0, 'e'));
    const events = runOut(ride);
    // On the way out at the first square that touches it; on the way back at the first that touches it again.
    expect(cottageStops(events)).toEqual([
      [sq(1, 0), 1],
      [sq(2, 1), 5],
    ]);
    expect(ride.state).toBe('parked');
  });

  it('a cottage in the middle of a ring stops the train once a lap (R12)', () => {
    const ride = new TrainRide(yard(), alone(1, 0, 'e'));
    expect(cottageStops(runTo(ride, 24.5))).toEqual([
      [sq(2, 0), 1],
      [sq(2, 0), 9],
      [sq(2, 0), 17],
    ]);
  });

  it('no cottage stop on the square a ride begins on, nor for that cottage until the train has turned or lapped', () => {
    // On a ring, begun beside the cottage: its first stop is where the first lap ends.
    const round = new TrainRide(yard(), alone(2, 0, 'e'));
    expect(cottageStops(runTo(round, 17))).toEqual([
      [sq(2, 0), 8],
      [sq(2, 0), 16],
    ]);
    // On a line, begun beside the cottage: it stops there on the way back.
    const line = new TrainRide(lane(), alone(2, 0, 'e'));
    expect(cottageStops(runOut(line))).toEqual([[sq(2, 0), 4]]);
  });

  it('a piece lifted just ahead, beside a cottage it has just left, does not stop it there again', () => {
    const b = lane();
    const ride = new TrainRide(b, alone(0, 0, 'e'));
    ride.advance(2 + COTTAGE_STOP + 0.2);
    expect([ride.at, ride.waiting]).toEqual([sq(2, 0), false]);
    b.tiles[sq(3, 0)] = null;
    const events = runOut(ride);
    expect(kinds(events).slice(0, 2)).toEqual(['knock', 'turned']);
    expect(of(events, 'cottage')).toEqual([]);
    expect(ride.state).toBe('parked');
  });

  it('a knock at the edge is a turn too: the cottage it passed on the way out is greeted again on the way back', () => {
    const b = lane();
    const ride = new TrainRide(b, alone(0, 0, 'e'));
    const out = ride.advance(3 + COTTAGE_STOP + 0.2);
    expect(ride.at).toBe(sq(3, 0));
    b.tiles[sq(4, 0)] = null;
    expect(cottageStops([...out, ...runOut(ride)])).toEqual([
      [sq(2, 0), 2],
      [sq(2, 0), 5],
    ]);
  });

  it('a cottage that only touches the track at a corner does not stop the train', () => {
    const b = row(emptyTable(), 0, 0, 4);
    put(b, 5, 1, 'cottage');
    const ride = new TrainRide(b, alone(0, 0, 'e'));
    expect(of(runOut(ride), 'cottage')).toEqual([]);
  });

  it('stop() during a cottage stop cuts the stop short; the train halts at the middle of the next square', () => {
    const ride = new TrainRide(lane(), alone(0, 0, 'e'));
    ride.advance(2.5);
    expect(ride.waiting).toBe(true);
    ride.stop();
    expect(ride.haltIn).toBe(1);
    expect(ride.advance(0.1)).toEqual([{ kind: 'cottageOver', at: sq(2, 0), along: 2, heading: 'e' }]);
    expect(ride.waiting).toBe(false);
    expect(ride.pose.part).toBeCloseTo(0.6, 9);
    expect(ride.advance(3)).toEqual([
      { kind: 'entered', at: sq(3, 0), along: 2.5, heading: 'e' },
      { kind: 'deck', at: sq(3, 0), along: 2.5, heading: 'e' },
      { kind: 'stopped', at: sq(3, 0), along: 3, heading: 'e' },
    ]);
  });

  it('Calm, asked in mid lap, does not list a cottage the train has stopped for already', () => {
    const ride = new TrainRide(yard(), alone(1, 0, 'e'));
    ride.advance(2 + COTTAGE_STOP + 0.2);
    expect([ride.at, ride.heading]).toEqual([sq(3, 0), 's']);
    expect(calmPlaces(ride)).toEqual([
      { at: sq(3, 2), heading: 'w', why: 'bend', along: 4 },
      { at: sq(1, 2), heading: 'n', why: 'bend', along: 6 },
      { at: sq(1, 0), heading: 'e', why: 'lap', along: 8 },
    ]);
  });

  it('Calm lists a cottage once each pass too', () => {
    expect(calmPlaces(new TrainRide(crook(), alone(0, 0, 'e')))).toEqual([
      { at: sq(1, 0), heading: 'e', why: 'piece', along: 1 },
      { at: sq(2, 0), heading: 's', why: 'bend', along: 2 },
      { at: sq(2, 2), heading: 'n', why: 'end', along: 4 },
      { at: sq(2, 1), heading: 'n', why: 'piece', along: 5 },
      { at: sq(2, 0), heading: 'w', why: 'bend', along: 6 },
      { at: sq(0, 0), heading: 'w', why: 'end', along: 8 },
    ]);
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
  it('on a line: each bend, each special piece and each end, there and back (R7), each with how far along it is', () => {
    const b = tour();
    const ride = new TrainRide(b, tourStart);
    expect(calmPlaces(ride)).toEqual([
      { at: sq(2, 4), heading: 'e', why: 'piece', along: 2 },
      { at: sq(4, 4), heading: 'n', why: 'bend', along: 4 },
      { at: sq(4, 3), heading: 's', why: 'end', along: 5 },
      { at: sq(4, 4), heading: 'w', why: 'bend', along: 6 },
      { at: sq(2, 4), heading: 'w', why: 'piece', along: 8 },
      { at: sq(0, 4), heading: 'w', why: 'end', along: 10 },
    ]);
    // Asking does not move the ride.
    expect(ride.along).toBe(0);
    expect(ride.state).toBe('running');
    expect(ride.places()).toEqual(calmPlaces(ride));
  });

  it('a switch, a bridge and a tunnel are places too; plain track on the river is not', () => {
    const b = emptyTable();
    put(b, 0, 0, 'straight');
    put(b, 1, 0, 'bridge');
    put(b, 2, 0, 'tunnel');
    put(b, 3, 0, 'straight');
    put(b, 4, 0, 'switch');
    put(b, 5, 0, 'straight');
    const ride = new TrainRide(b, alone(5, 0, 'w'));
    expect(calmPlaces(ride).map((s) => [s.at, s.why])).toEqual([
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

  it('a lesson stop the train passes through is a place: finished Lesson 2, Bakery to Shell Shore and back', () => {
    const t = new TrainTable({ done: 1, table: [] });
    for (let g = t.goal; g; g = t.goal) {
      if (g.kind === 'flip') t.flip(g.at);
      else t.place(g.kind, g.at);
    }
    expect(t.finished).toBe(true);
    const at = (x: number, y: number) => y * 6 + x;
    const ride = new TrainRide(t.board, { at: at(0, 1), heading: 'e', wagon: undefined });
    expect(calmPlaces(ride)).toEqual([
      { at: at(3, 1), heading: 'e', why: 'piece', along: 3 },
      { at: at(4, 1), heading: 'n', why: 'piece', along: 4 },
      { at: at(4, 0), heading: 'e', why: 'bend', along: 5 },
      { at: at(5, 0), heading: 'w', why: 'end', along: 6 },
      { at: at(4, 0), heading: 's', why: 'bend', along: 7 },
      { at: at(4, 1), heading: 'w', why: 'piece', along: 8 },
      { at: at(3, 1), heading: 'w', why: 'piece', along: 9 },
      { at: at(0, 1), heading: 'w', why: 'end', along: 12 },
    ]);
    // And the ride itself says when it reaches each stop.
    const events = runOut(ride);
    expect(of(events, 'atStop').map((e) => [e.at, e.along])).toEqual([
      [at(3, 1), 3],
      [at(5, 0), 6],
      [at(3, 1), 9],
      [at(0, 1), 12],
    ]);
    expect(of(events, 'knock')).toEqual([]);
    expect(ride.state).toBe('parked');
  });

  it('on a loop: one lap, ending where it began', () => {
    const b = ring(emptyTable(), 1, 0, 3, 2);
    put(b, 2, 1, 'cottage');
    const ride = new TrainRide(b, alone(1, 0, 'e'));
    expect(calmPlaces(ride)).toEqual([
      { at: sq(2, 0), heading: 'e', why: 'piece', along: 1 },
      { at: sq(3, 0), heading: 's', why: 'bend', along: 2 },
      { at: sq(3, 2), heading: 'w', why: 'bend', along: 4 },
      { at: sq(1, 2), heading: 'n', why: 'bend', along: 6 },
      { at: sq(1, 0), heading: 'e', why: 'lap', along: 8 },
    ]);
  });

  it('asked half way out of a square whose next piece has just gone, it lists what the ride will then do', () => {
    const b = row(emptyTable(), 1, 1, 6);
    const ride = new TrainRide(b, alone(1, 1, 'e'));
    ride.advance(2.2);
    b.tiles[sq(4, 1)] = null;
    expect(calmPlaces(ride)).toEqual([{ at: sq(1, 1), heading: 'w', why: 'end', along: 5 }]);
    // The ride itself then does the same.
    const events = runOut(ride);
    expect(of(events, 'knock').map((e) => e.at)).toEqual([sq(3, 1), sq(1, 1)]);
  });

  it('from the middle of a ride it lists what is left of it; a ride that is over, or has lost its rails, has no places', () => {
    const b = row(emptyTable(), 1, 1, 6);
    const ride = new TrainRide(b, alone(1, 1, 'e'));
    ride.advance(7.3);
    expect(calmPlaces(ride)).toEqual([{ at: sq(1, 1), heading: 'w', why: 'end', along: 10 }]);
    runOut(ride);
    expect(calmPlaces(ride)).toEqual([]);
    const lost = row(emptyTable(), 1, 1, 6);
    const off = new TrainRide(lost, alone(1, 1, 'e'));
    off.advance(1.2);
    lost.tiles.fill(null);
    expect(calmPlaces(off)).toEqual([]);
    expect(off.haltIn).toBeUndefined();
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
  const looseEnd = (b: Board, at: number) => edges(b.tiles[at]!).some((d) => !joined(b, at, d));

  /**
   * Step a ride in uneven steps until it is over or `until` says so. After every step the engine
   * is on track, and it has never knocked more than twice since its last lap.
   */
  function drive(b: Board, ride: TrainRide, rng: Rng, why: string, until: () => boolean): RideEvent[] {
    const events: RideEvent[] = [];
    let knocks = 0;
    for (let n = 0; n < 5000 && ride.state === 'running' && !until(); n++) {
      const step = ride.advance(0.05 + rng() * 1.6);
      for (const e of step) {
        expect(onTrack(b, e.at), `${why} step ${n}: ${e.kind} off the track`).toBe(true);
        if (e.kind === 'lap') knocks = 0;
        if (e.kind === 'knock') knocks++;
        expect(knocks, `${why} step ${n}: knocks since the last lap`).toBeLessThanOrEqual(2);
      }
      expect(onTrack(b, ride.at), `${why} step ${n}: engine off the track`).toBe(true);
      events.push(...step);
    }
    return events;
  }

  it('a ride never throws, never leaves track, never knocks more than twice between laps, and either parks or laps', () => {
    let parked = 0, lapping = 0, rings = 0, refused = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const rng = seededRng(seed * 7919);
      const b = randomTable(rng);
      try {
        const all = tracks(b);
        // Every track square is in one track, once.
        const listed = all.flatMap((t) => t.squares);
        expect(new Set(listed).size, `seed ${seed}`).toBe(listed.length);
        expect(listed.length, `seed ${seed}`).toBe(b.tiles.filter((t) => t && isTrack(t.kind)).length);

        for (const track of all.filter((t) => t.length >= 2)) {
          const n = track.length;
          // From where the train would be set down, and from a square and a way picked anywhere along it.
          const anywhere = pick(rng, track.squares);
          const starts: Standing[] = [standsAt(b, undefined, track.squares[0]), { at: anywhere, heading: pick(rng, edges(b.tiles[anywhere]!)), wagon: undefined }];
          starts.forEach((start, k) => {
            const why = `seed ${seed} track at ${track.squares[0]} start ${k}`;
            expect(track.squares, why).toContain(start.at);
            const ride = new TrainRide(b, start);
            if (ride.state !== 'running') {
              // Set down by hand facing where no track goes on, with none behind either.
              expect(k, why).toBe(1);
              return;
            }
            const events = drive(b, ride, rng, why, () => ride.along > 4 * n + 2);
            expect(events.every((e) => track.squares.includes(e.at)), why).toBe(true);
            const laps = of(events, 'lap').length;
            if (stateOf(ride) === 'parked') {
              parked++;
              // A ride that parks has run no more than four times the track's squares plus two.
              expect(ride.along, why).toBeLessThanOrEqual(4 * n + 2);
              expect(laps, why).toBe(0);
              expect(looseEnd(b, ride.at), why).toBe(true);
              // A track with no switch is run there and back: no more than twice its length plus two.
              if (track.squares.every((at) => b.tiles[at]!.kind !== 'switch')) expect(ride.along, why).toBeLessThanOrEqual(2 * n + 2);
            } else {
              lapping++;
              // It was still running after that far, so it has lapped; and stop() ends it at a middle.
              expect(stateOf(ride), why).toBe('running');
              expect(laps, why).toBeGreaterThan(0);
              if (track.loop) {
                rings++;
                expect(of(events, 'knock'), why).toEqual([]);
                expect(laps, why).toBe(Math.floor(events.at(-1)!.along / n));
              }
              ride.stop();
              const last = drive(b, ride, rng, why, () => false);
              expect(stateOf(ride), why).toBe('stopped');
              expect(last.at(-1)?.kind, why).toBe('stopped');
              expect(ride.pose.part, why).toBe(0.5);
            }
            // Calm's list is made without moving anything, and ends.
            expect(calmPlaces(new TrainRide(b, start)).length, why).toBeLessThanOrEqual(4 * n + 2);
          });
        }

        // GO on the table as it lies, with the stand-in for the click-together.
        const { ride, refused: no } = go(b, standsAt(b), () => clickStandIn(b));
        if (no) refused++;
        else {
          expect(ride!.state, `seed ${seed}: go`).toBe('running');
          drive(b, ride!, rng, `seed ${seed} go`, () => ride!.along > 60);
        }
      } catch (e) {
        throw new Error(`seed ${seed}: ${e instanceof Error ? e.message : String(e)}`, { cause: e });
      }
    }
    // The tables really did have lines to park on, tracks to lap and plain rings.
    expect([parked > 300, lapping > 100, rings > 50, refused < 150], `${parked} parked, ${lapping} lapping, ${rings} rings, ${refused} refused`).toEqual([true, true, true, true]);
  });

  it('a table changed under a running train never throws, never leaves track, and never ends the ride by itself', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const rng = seededRng(seed * 104729 + 3);
      const b = randomTable(rng);
      const { ride } = go(b, standsAt(b), () => clickStandIn(b));
      if (!ride) continue;
      let knocks = 0;
      for (let n = 0; n < 200 && ride.state === 'running'; n++) {
        const why = `seed ${seed} step ${n}`;
        try {
          const at = Math.floor(rng() * cells);
          const tile = b.tiles[at];
          const move = rng();
          // A child at the table: she lays, lifts and turns (never the engine's own square), and flips any switch.
          if (move < 0.3 && !tile) b.tiles[at] = { kind: pick(rng, ['straight', 'curve', 'switch', 'chime', 'cottage'] as const), rot: Math.floor(rng() * 4) };
          else if (move < 0.5 && tile && ride.canChange(at)) b.tiles[at] = null;
          else if (move < 0.7 && tile && ride.canChange(at)) tile.rot = (tile.rot + 1) % 4;
          else if (move < 0.8 && tile?.kind === 'switch') tile.to = tile.to ? 0 : 1;
          for (const e of ride.advance(0.05 + rng() * 1.2)) {
            // stop() is never called here, so only a park may end the ride.
            expect(e.kind, `${why}: the ride was ended under her hands`).not.toBe('stopped');
            expect(onTrack(b, e.at), `${why}: ${e.kind} off the track`).toBe(true);
            if (e.kind === 'lap') knocks = 0;
            if (e.kind === 'knock') knocks++;
            expect(knocks, `${why}: knocks since the last lap`).toBeLessThanOrEqual(2);
          }
          expect(onTrack(b, ride.at), `${why}: engine off the track`).toBe(true);
        } catch (e) {
          throw new Error(`${why}: ${e instanceof Error ? e.message : String(e)}`, { cause: e });
        }
      }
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
    expect(src).not.toMatch(/Math\.random/);
  });
});
