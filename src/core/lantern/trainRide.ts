/**
 * The rules of the train on the train table (story tt-04, design 3.4), with no screen: which
 * track is hers, where the engine stands, and the ride as a machine that is stepped forward and
 * says what happened. Nothing here draws, sounds, or keeps time by itself: the screen steps the
 * ride and acts on the events it gets back. Nothing here starts a ride by itself either.
 *
 * Words used below. A "way" of a piece is an end the train can use: every end of a plain piece,
 * and for a switch its trunk and the branch it is set to. Two squares are "linked" when a way of
 * each faces the other. A "track" is a run of linked squares: a line (two ends) or a loop.
 */
import { dirs, edges, exits, isTrack, joined, neighbour, type Board, type Dir, type Tile } from './train';

const opposite: Record<Dir, Dir> = { n: 's', e: 'w', s: 'n', w: 'e' };

// Tracks ---------------------------------------------------------------------

/** The ends of a piece the train can use: a switch gives its trunk and the branch it is set to. */
function ways(tile: Tile): Dir[] {
  const e = edges(tile);
  return tile.kind === 'switch' ? [e[0], e[1 + (tile.to ?? 0)]] : e;
}

/** True when the piece at `at` has a way on side `d` and the piece there has a way facing it. */
function linked(table: Board, at: number, d: Dir): boolean {
  const tile = table.tiles[at];
  if (!tile || !ways(tile).includes(d)) return false;
  const next = neighbour(table, at, d);
  const other = next === undefined ? null : table.tiles[next];
  return !!other && ways(other).includes(opposite[d]);
}

/** The side of square `a` that square `b` lies on, when they share an edge. */
function towards(table: Board, a: number, b: number): Dir | undefined {
  return dirs.find((d) => neighbour(table, a, d) === b);
}

/** One joined run of track. */
export interface Track {
  /**
   * Its squares in order along the rail. A line starts at its end that comes first in reading
   * order; a loop starts at its first square in reading order.
   */
  squares: number[];
  /** How many squares long it is. A piece that joins nothing is a track of one. */
  length: number;
  /** It comes back to where it began. */
  loop: boolean;
}

/**
 * Every joined run of track on the table, in reading order of each run's first square. A run is
 * counted through a switch the way the switch is set: the branch it is not set to is a run of its
 * own. A cottage is not track.
 */
export function tracks(table: Board): Track[] {
  const out: Track[] = [];
  const taken = new Set<number>();
  table.tiles.forEach((tile, first) => {
    if (!tile || !isTrack(tile.kind) || taken.has(first)) return;
    const links = (at: number) => ways(table.tiles[at]!).filter((d) => linked(table, at, d));
    // Walk away from `first` along one link, to the end of the line or back round to `first`.
    const walk = (d: Dir | undefined) => {
      const run: number[] = [];
      let at = first;
      for (let leave = d; leave; ) {
        const from = opposite[leave];
        at = neighbour(table, at, leave)!;
        if (at === first) return { run, round: true };
        run.push(at);
        leave = links(at).find((x) => x !== from);
      }
      return { run, round: false };
    };
    const [a, b] = links(first);
    const ahead = walk(a);
    const loop = ahead.round;
    let squares = [first, ...ahead.run];
    if (!loop) {
      squares = [...walk(b).run.reverse(), ...squares];
      if (squares[0] > squares[squares.length - 1]) squares.reverse();
    }
    for (const at of squares) taken.add(at);
    out.push({ squares, length: squares.length, loop });
  });
  return out;
}

/** Her track: the run that holds the square she changed last. Undefined when that square holds no track. */
export function herTrack(table: Board, lastChanged: number | undefined): Track | undefined {
  if (lastChanged === undefined) return undefined;
  return tracks(table).find((t) => t.squares.includes(lastChanged));
}

// Where the engine stands ----------------------------------------------------

/** The home mark: the round mark printed on the mat at column 1, row 3. Track can be laid on it. */
export function homeMark(table: Board): number {
  return Math.min(2, table.rows - 1) * table.cols;
}

/** A standing engine: its square and the side of the square it faces. */
export interface Standing {
  at: number;
  heading: Dir;
}

/** The way an engine on `at` faces: the way it was facing if the track goes on there, else a way the track does go on. */
function facing(table: Board, at: number, heading: Dir): Dir {
  if (linked(table, at, heading)) return heading;
  const tile = table.tiles[at];
  return (tile ? ways(tile).find((d) => linked(table, at, d)) : undefined) ?? heading;
}

/** Set the engine down on the square `k` along a track, facing along it. */
function setDown(table: Board, track: Track, k: number): Standing {
  const { squares, loop } = track;
  const n = squares.length;
  const next = loop ? squares[(k + 1) % n] : squares[k === n - 1 ? k - 1 : k + 1];
  return { at: squares[k], heading: towards(table, squares[k], next) ?? 'e' };
}

/**
 * Where the engine stands, after anything on the table has changed.
 *
 * - No track is two squares long: on the home mark.
 * - Her track (the run that holds `lastChanged`) is two squares long and the engine is not on it:
 *   on her track's end farther from the square she changed, counted along the track (a tie goes
 *   to the end first in reading order); on a loop, the square half way round from it.
 * - It stays where it is while she builds on the track it is on, and while the track she is
 *   building is still one square long.
 * - With no engine given (a saved table opens), or when its own track has gone from under it: on
 *   the longest track, a tie going to reading order, on that track's first square.
 *
 * It faces along the track. Call it again with what it returned after each change she makes.
 */
export function standsAt(table: Board, engine?: Standing, lastChanged?: number): Standing {
  const long = tracks(table).filter((t) => t.length >= 2);
  const holds = (at: number | undefined) => (at === undefined ? undefined : long.find((t) => t.squares.includes(at)));
  const hers = holds(lastChanged);
  const own = holds(engine?.at);
  if (engine && own && (!hers || hers === own)) return { at: engine.at, heading: facing(table, engine.at, engine.heading) };
  if (hers) {
    const n = hers.length;
    const i = hers.squares.indexOf(lastChanged!);
    return setDown(table, hers, hers.loop ? (i + Math.floor(n / 2)) % n : i >= n - 1 - i ? 0 : n - 1);
  }
  // The longest; the list is in reading order, so the first of the longest wins a tie.
  const longest = long.reduce<Track | undefined>((best, t) => (!best || t.length > best.length ? t : best), undefined);
  return longest ? setDown(table, longest, 0) : { at: homeMark(table), heading: 'e' };
}

// Friends --------------------------------------------------------------------

/** The most friends the wagon holds. */
export const MAX_FRIENDS = 4;

/** The Friends button, as the Passenger button counts today: one more gets in, up to four, then all get out. */
export function nextFriends(aboard: number): number {
  return (aboard + 1) % (MAX_FRIENDS + 1);
}

// The ride -------------------------------------------------------------------

/**
 * The ride's clock is distance, in squares. The screen turns the time since its last frame into
 * distance with distanceFor() and steps the ride by that. A stop at a cottage is counted on the
 * same clock, so it lasts 1.5 seconds whatever the frame rate.
 */
export const SQUARES_PER_SECOND = 2;

/** How far the ride's clock moves in `ms` milliseconds. */
export function distanceFor(ms: number): number {
  return (ms / 1000) * SQUARES_PER_SECOND;
}

/** How long the train stands at a cottage: 1.5 seconds of the ride's clock. */
export const COTTAGE_STOP = distanceFor(1500);

/** The most one step may move the clock, so a wild number cannot hang the page on a loop. */
const MAX_STEP = 4096;
/** Steps that add up to a hair short of a square's edge or middle still reach it. */
const HAIR = 1e-9;

export type RideEventKind =
  /** It crossed into a square. */
  | 'entered'
  /** It went round a curve, or down the side branch of a switch (at the middle of the square). */
  | 'bend'
  /** It crossed onto a river square: the plank deck. */
  | 'deck'
  /** It crossed onto a hill square: the stone arch. */
  | 'arch'
  /** It reached the middle of a chime piece. */
  | 'chime'
  /** It stopped beside a cottage, for COTTAGE_STOP. */
  | 'cottage'
  /** It reached a loose end. */
  | 'knock'
  /** It turned back. */
  | 'turned'
  /** On a loop, it came back to where this lap began. */
  | 'lap'
  /** It reached the second end of a line: the ride is over. */
  | 'parked'
  /** stop() ended the ride. */
  | 'stopped';

export interface RideEvent {
  kind: RideEventKind;
  /** The square the engine is on. */
  at: number;
  /** How many squares it has run since the ride began. Standing at a cottage adds nothing. */
  along: number;
  /** The side of the square it faces as this happens. */
  heading: Dir;
  /** For 'cottage': the cottages beside the square, so their doors can open. */
  cottages?: number[];
}

export type RideState = 'running' | 'parked' | 'stopped';

/** Where the engine is, for the one who draws it. */
export interface Pose {
  /** The square under it. */
  at: number;
  /** The side it came in by. Undefined when it began here on a piece with one end. */
  from: Dir | undefined;
  /** The side it is going out by. */
  heading: Dir;
  /** How far through the square: 0 at the edge it came in by, 0.5 at the middle, 1 at the edge it goes out by. */
  part: number;
}

/** A place the engine shows at in Calm Mode. */
export interface CalmStop {
  at: number;
  /** The way it faces there. */
  heading: Dir;
  /** Why it shows here: a bend, a special piece (or a cottage beside it), an end of the line, or the end of a lap. */
  why: 'bend' | 'piece' | 'end' | 'lap';
}

/**
 * One ride of the train, from GO until it parks or is stopped. It holds the table itself, not a
 * copy, and reads it at every middle and every edge: a piece laid ahead joins in, a piece lifted
 * ahead makes a loose end, a switch flipped ahead changes the way.
 *
 * On a line it runs to the end ahead, knocks, runs back to the other end, knocks and parks: the
 * second end it reaches ends the ride, however the table changes. On a loop it laps until stop().
 *
 * It is named TrainRide because train.ts already has a Ride (a list of squares).
 */
export class TrainRide {
  state: RideState = 'running';
  private sq: number;
  private from: Dir | undefined;
  private to: Dir;
  /** True on the way out of a square (middle to edge); false on the way in (edge to middle). */
  private outward = true;
  /** How far into this half square, or into this cottage stop, the clock has moved. */
  private done = 0;
  /** A cottage stop is being stood; `then` is what follows it. */
  private resting = false;
  private then: 'go' | 'turn' | 'park' = 'go';
  /** Half squares run. */
  private halves = 0;
  /** Ends of the line reached so far. */
  private ends = 0;
  private stopping = false;
  /** Square and heading at each middle passed in this lap. */
  private seen = new Set<string>();
  /** Calm's look ahead: cottages do not hold it up. */
  private quick = false;

  /** Begin a ride from where the engine stands. If no track goes on from there, it is parked at once. */
  constructor(private readonly table: Board, start: Standing) {
    this.sq = start.at;
    this.to = facing(table, start.at, start.heading);
    const tile = table.tiles[start.at];
    this.from = tile ? ways(tile).find((d) => d !== this.to) : undefined;
    if (!linked(table, this.sq, this.to)) this.state = 'parked';
    this.mark();
  }

  /** The square under the engine. */
  get at(): number {
    return this.sq;
  }

  /** The side of its square the engine is going out by. */
  get heading(): Dir {
    return this.to;
  }

  /** How many squares it has run since the ride began. */
  get along(): number {
    return this.halves / 2 + (this.resting ? 0 : this.done);
  }

  /** It is standing at a cottage. */
  get waiting(): boolean {
    return this.state === 'running' && this.resting;
  }

  get pose(): Pose {
    const part = this.resting ? 0.5 : this.outward ? 0.5 + this.done : this.done;
    return { at: this.sq, from: this.from, heading: this.to, part };
  }

  /** The engine as it stands when the ride is over, to hand to standsAt() and to the next go(). */
  get standing(): Standing {
    return { at: this.sq, heading: this.to };
  }

  /**
   * Move the ride's clock on by `distance` squares (distanceFor(ms) for a frame) and return what
   * happened, in order. Events come from the edges and middles crossed, so the same ride gives the
   * same events however the distance is cut into steps.
   */
  advance(distance: number): RideEvent[] {
    const out: RideEvent[] = [];
    if (this.state !== 'running') return out;
    // Asked to stop while it stands at a cottage: it is at a middle already, so it stops there.
    if (this.stopping && this.resting) {
      this.resting = false;
      this.finish('stopped', out);
      return out;
    }
    let left = Number.isFinite(distance) && distance > 0 ? Math.min(distance, MAX_STEP) : 0;
    while (this.state === 'running') {
      const need = (this.resting ? COTTAGE_STOP : 0.5) - this.done;
      if (left < need - HAIR) {
        this.done += left;
        break;
      }
      left = Math.max(0, left - need);
      this.done = 0;
      this.leg(out);
    }
    return out;
  }

  /** GO pressed while it runs: it stops at the middle of the next square (at once, if it stands at a cottage). */
  stop(): void {
    if (this.state === 'running') this.stopping = true;
  }

  /** False for the square under the moving engine: the Rubber cannot lift it. True for every other square, and for all once the ride is over. */
  canLift(square: number): boolean {
    return this.state !== 'running' || square !== this.sq;
  }

  /** See stops(). */
  places(): CalmStop[] {
    const list: CalmStop[] = [];
    if (this.state !== 'running') return list;
    // A copy of this ride that cottages do not hold up, run ahead on the table as it lies.
    const probe = new TrainRide(this.table, this.standing);
    probe.state = this.state;
    probe.from = this.from;
    probe.to = this.to;
    probe.outward = this.outward;
    probe.resting = this.resting;
    probe.then = this.then;
    probe.ends = this.ends;
    probe.seen = new Set(this.seen);
    probe.quick = true;
    // A line parks within twice its length; a loop laps within its length. Two legs to a square.
    for (let n = 4 * this.table.tiles.length + 8; n > 0 && probe.state === 'running'; n--) {
      const arriving = !probe.outward && !probe.resting;
      const events: RideEvent[] = [];
      probe.leg(events);
      if (!arriving) continue;
      const has = (kind: RideEventKind) => events.some((e) => e.kind === kind);
      const kind = this.table.tiles[probe.sq]?.kind;
      const why = has('knock') || has('turned') || has('parked') ? 'end'
        : has('lap') ? 'lap'
        : has('chime') || has('cottage') || kind === 'switch' || kind === 'bridge' || kind === 'tunnel' ? 'piece'
        : has('bend') ? 'bend'
        : undefined;
      if (why) list.push({ at: probe.sq, heading: probe.to, why });
      if (why === 'lap') break;
    }
    return list;
  }

  private emit(out: RideEvent[], kind: RideEventKind, heading = this.to, cottages?: number[]): void {
    const event: RideEvent = { kind, at: this.sq, along: this.halves / 2, heading };
    if (cottages) event.cottages = cottages;
    out.push(event);
  }

  /** Remember this middle and heading; true when the train was here, going this way, earlier in the lap. */
  private mark(): boolean {
    const key = this.sq + ':' + this.to;
    const lapped = this.seen.has(key);
    if (lapped) this.seen.clear();
    this.seen.add(key);
    return lapped;
  }

  private finish(kind: 'parked' | 'stopped', out: RideEvent[]): void {
    this.state = kind;
    this.outward = true;
    this.done = 0;
    this.emit(out, kind);
  }

  /** The track piece under the engine. If it has been swept away (not by the Rubber: canLift), the ride ends. */
  private under(out: RideEvent[]): Tile | undefined {
    const tile = this.table.tiles[this.sq];
    if (tile && isTrack(tile.kind)) return tile;
    this.finish('stopped', out);
    return undefined;
  }

  /** The side the engine leaves a piece by, having come in by `from`. Undefined at a stop with one end. */
  private wayOn(tile: Tile, from: Dir | undefined): Dir | undefined {
    const on = from && exits(tile, from);
    if (on) return on;
    // The piece was turned under the engine, or has one end: any other way, a linked one first.
    const others = ways(tile).filter((d) => d !== from);
    return others.find((d) => linked(this.table, this.sq, d)) ?? others[0];
  }

  /** The cottages on squares that share an edge with the engine's square. */
  private cottagesBeside(): number[] {
    const list: number[] = [];
    for (const d of dirs) {
      const next = neighbour(this.table, this.sq, d);
      if (next !== undefined && this.table.tiles[next]?.kind === 'cottage') list.push(next);
    }
    return list;
  }

  /** The clock has reached the end of a half square or of a cottage stop. */
  private leg(out: RideEvent[]): void {
    if (this.resting) {
      this.resting = false;
      this.afterStop(out);
      return;
    }
    this.halves++;
    if (this.outward) this.cross(out);
    else this.arrive(out);
  }

  /** At the edge of the square: into the next one, if a piece still meets this one there. */
  private cross(out: RideEvent[]): void {
    const tile = this.under(out);
    if (!tile) return;
    const going = this.to;
    if (joined(this.table, this.sq, going)) {
      this.sq = neighbour(this.table, this.sq, going)!;
      this.from = opposite[going];
      this.outward = false;
      // Which way it will leave is settled at the middle; until then, the way the table shows now.
      this.to = this.wayOn(this.table.tiles[this.sq]!, this.from) ?? going;
      this.emit(out, 'entered', going);
      const ground = this.table.ground[this.sq];
      if (ground === 'river') this.emit(out, 'deck', going);
      if (ground === 'hill') this.emit(out, 'arch', going);
      return;
    }
    // The piece ahead went while the engine was on its way to it: a loose end, right here.
    this.ends++;
    this.emit(out, 'knock', going);
    this.from = going;
    this.to = this.wayOn(tile, going) ?? opposite[going];
    this.outward = false;
    this.seen.clear();
    this.emit(out, 'turned', opposite[going]);
  }

  /** At the middle of the square: read the table and choose what happens next. */
  private arrive(out: RideEvent[]): void {
    const tile = this.under(out);
    if (!tile) return;
    if (tile.kind === 'chime') this.emit(out, 'chime');
    if (this.stopping) return this.finish('stopped', out);
    if (this.ends >= 2) return this.finish('parked', out);
    const cameBy = this.from;
    const on = this.wayOn(tile, cameBy);
    const cottages = this.cottagesBeside();
    if (on && linked(this.table, this.sq, on)) {
      // The track goes on.
      this.to = on;
      this.outward = true;
      if (cameBy && on !== opposite[cameBy]) this.emit(out, 'bend');
      if (this.mark()) this.emit(out, 'lap');
      this.then = 'go';
    } else {
      // An end of the line. A loose end knocks; a stop with one end does not.
      this.ends++;
      if (on) {
        this.to = on;
        this.emit(out, 'knock');
      }
      this.then = this.ends >= 2 ? 'park' : 'turn';
    }
    if (cottages.length) {
      this.emit(out, 'cottage', this.to, cottages);
      if (!this.quick) {
        this.resting = true;
        return;
      }
    }
    this.afterStop(out);
  }

  /** What follows the middle of a square, once any cottage stop there is over. */
  private afterStop(out: RideEvent[]): void {
    if (this.then === 'park') return this.finish('parked', out);
    if (this.then === 'turn') {
      // Back the way it came.
      const back = this.from ?? opposite[this.to];
      this.from = this.to;
      this.to = back;
      this.outward = true;
      this.seen.clear();
      this.mark();
      this.emit(out, 'turned');
    }
  }
}

/** The click-together of story tt-03: it turns loose pieces on the table to meet a neighbour. */
export type ClickTogether = (table: Board) => unknown;

/** A ride that GO began. `clicked` is true when the loose pieces were clicked together first. */
export interface Started {
  ride: TrainRide;
  clicked: boolean;
}

/**
 * GO, pressed while the train stands. With a track two squares long on the table, the ride begins
 * where the engine stands (on the longest track, if it stands on none). With no such track but two
 * or more pieces, `clickTogether` is asked to join the loose pieces first, and the ride takes the
 * longest track. With fewer than two pieces, or when the click-together joined nothing, GO is
 * 'refused'. The ride it returns has not moved: only advance() moves it.
 */
export function go(table: Board, engine: Standing, clickTogether: ClickTogether): Started | 'refused' {
  const rideable = () => tracks(table).some((t) => t.length >= 2);
  let clicked = false;
  if (!rideable()) {
    if (table.tiles.filter(Boolean).length < 2) return 'refused';
    clickTogether(table);
    clicked = true;
    if (!rideable()) return 'refused';
  }
  return { ride: new TrainRide(table, standsAt(table, engine)), clicked };
}

/**
 * Calm Mode: the places the engine shows at, in order, for the rest of this ride on the table as
 * it lies: each bend, each special piece (a switch, bridge, tunnel or chime, or a cottage beside
 * the track) and each end. A line gives one pass: to the end ahead, back to the other end. A loop
 * gives one lap, ending where the lap began. The last place is where the engine stands afterwards.
 * Asking moves nothing.
 */
export function stops(ride: TrainRide): CalmStop[] {
  return ride.places();
}
