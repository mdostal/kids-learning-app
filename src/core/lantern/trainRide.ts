/**
 * The rules of the train on the train table (story tt-04, design 3.4 and the rulings in section
 * 11), with no screen: which track is hers, where the train stands, and the ride as a machine that
 * is stepped forward and says what happened. Nothing here draws, sounds, or keeps time by itself:
 * the screen steps the ride and acts on the events it gets back. Nothing here starts a ride by
 * itself either.
 *
 * A switch is passed as today's game passes it (exits() in train.ts): a train that comes in by
 * the trunk leaves by the branch the switch is set to; a train that comes in by either branch
 * leaves by the trunk.
 */
import { dirs, edges, exits, isTrack, joined, neighbour, type Board, type Dir, type Tile } from './train';

const opposite: Record<Dir, Dir> = { n: 's', e: 'w', s: 'n', w: 'e' };

// Tracks ---------------------------------------------------------------------

/** The side of square `a` that square `b` lies on, when they share an edge. */
function towards(table: Board, a: number, b: number): Dir | undefined {
  return dirs.find((d) => neighbour(table, a, d) === b);
}

/** The squares joined to `at`, in the order of its piece's ends. */
function nextTo(table: Board, at: number): number[] {
  const tile = table.tiles[at];
  if (!tile) return [];
  return edges(tile)
    .filter((d) => joined(table, at, d))
    .map((d) => neighbour(table, at, d)!);
}

/** One track: every square of track that is joined together. */
export interface Track {
  /**
   * Its squares. A track with no switch is listed along the rail: a line from its end that comes
   * first in reading order, a ring from its first square in reading order. A track with a switch
   * in it is listed in reading order.
   */
  squares: number[];
  /** How many squares it has. A piece that joins nothing is a track of one. */
  length: number;
  /** A plain ring: every square has two joined neighbours and none is a switch. */
  loop: boolean;
}

/**
 * Every track on the table, in reading order of each track's first square. A track is everything
 * joined together, through all three legs of a switch, however the switch is set: so a flip never
 * changes which track a square is on. A cottage is not track.
 */
export function tracks(table: Board): Track[] {
  const out: Track[] = [];
  const taken = new Set<number>();
  table.tiles.forEach((tile, first) => {
    if (!tile || !isTrack(tile.kind) || taken.has(first)) return;
    const found = [first];
    taken.add(first);
    for (let i = 0; i < found.length; i++) {
      for (const next of nextTo(table, found[i])) {
        if (taken.has(next)) continue;
        taken.add(next);
        found.push(next);
      }
    }
    const plain = found.every((at) => table.tiles[at]!.kind !== 'switch');
    const loop = plain && found.every((at) => nextTo(table, at).length === 2);
    let squares = found.sort((a, b) => a - b);
    if (plain) {
      // No switch: a line or a ring. Walk it from the first end (a ring: from its first square).
      const start = squares.find((at) => nextTo(table, at).length < 2) ?? first;
      squares = [start];
      for (let at = start, before = -1; ; ) {
        const next = nextTo(table, at).find((x) => x !== before && x !== start);
        if (next === undefined) break;
        squares.push(next);
        before = at;
        at = next;
      }
    }
    out.push({ squares, length: squares.length, loop });
  });
  return out;
}

/** Her track: the one that holds the square she changed last. Undefined when that square holds no track. */
export function herTrack(table: Board, lastChanged: number | undefined): Track | undefined {
  if (lastChanged === undefined) return undefined;
  return tracks(table).find((t) => t.squares.includes(lastChanged));
}

// Where the train stands -----------------------------------------------------

/**
 * The home mark: the round mark printed on the free table's mat at column 1, row 3. Track can be
 * laid on it. It is for the free table only: a lesson sets its own engine down, by handing a
 * Standing to TrainRide.
 */
export function homeMark(table: Board): number {
  return Math.min(2, table.rows - 1) * table.cols;
}

/** A standing train: the engine's square, the side of it the engine faces, and the wagon's square behind it. */
export interface Standing {
  at: number;
  heading: Dir;
  /** Undefined on the home mark, where the engine stands alone. */
  wagon: number | undefined;
}

/** True when a standing train sits on the rails: the engine on a piece with an end the way it faces, the wagon joined on behind. */
function seated(table: Board, s: Standing): boolean {
  const tile = table.tiles[s.at];
  if (!tile || !edges(tile).includes(s.heading) || s.wagon === undefined) return false;
  const behind = towards(table, s.at, s.wagon);
  return behind !== undefined && behind !== s.heading && joined(table, s.at, behind);
}

/** How many squares along the rails each square of a track is from `from`. */
function distances(table: Board, from: number): Map<number, number> {
  const far = new Map([[from, 0]]);
  const queue = [from];
  for (let i = 0; i < queue.length; i++) {
    for (const next of nextTo(table, queue[i])) {
      if (far.has(next)) continue;
      far.set(next, far.get(queue[i])! + 1);
      queue.push(next);
    }
  }
  return far;
}

/**
 * Set the train down on a track. On a plain ring: the engine on the square half way round from
 * `ref` (`far`), or on `ref` itself, or on the ring's first square when there is no `ref`; the
 * wagon on the square behind. On any other track an end is chosen: of the squares with a loose
 * end (or of all its squares, if it has none), the one farthest from `ref` along the rails
 * (`far`), or nearest to it, or the first in reading order when there is no `ref`; a tie goes to
 * reading order. The wagon stands on that end and the engine on the next square, facing away.
 */
function seat(table: Board, track: Track, ref: number | undefined, far: boolean): Standing {
  const { squares } = track;
  const n = squares.length;
  if (track.loop) {
    const i = ref === undefined ? -1 : squares.indexOf(ref);
    const k = i < 0 ? 0 : far ? (i + Math.floor(n / 2)) % n : i;
    return { at: squares[k], heading: towards(table, squares[k], squares[(k + 1) % n]) ?? 'e', wagon: squares[(k + n - 1) % n] };
  }
  const inOrder = squares.slice().sort((a, b) => a - b);
  const loose = inOrder.filter((at) => edges(table.tiles[at]!).some((d) => !joined(table, at, d)));
  const ends = loose.length ? loose : inOrder;
  let end = ends[0];
  if (ref !== undefined) {
    const from = distances(table, ref);
    const reach = (at: number) => from.get(at) ?? 0;
    for (const at of ends) if (far ? reach(at) > reach(end) : reach(at) < reach(end)) end = at;
  }
  const side = edges(table.tiles[end]!).find((d) => joined(table, end, d))!;
  const at = neighbour(table, end, side)!;
  return { at, heading: exits(table.tiles[at]!, opposite[side]) ?? side, wagon: end };
}

/**
 * Where the train stands, after anything on the table has changed.
 *
 * - No track is two squares long: the engine alone on the home mark.
 * - Her track (the one that holds `lastChanged`) is two squares long and the train is not on it:
 *   the wagon on her track's end farthest from the square she changed, the engine on the next
 *   square facing away from that end (see seat()). A two-square track holds exactly the train.
 * - It stays where it is while she builds on the track it is on, and while the track she is
 *   building is still one square long. If the rails have gone from under the wagon or the engine
 *   no longer sits on its piece, it is set down again at the end of its track nearest to it.
 * - With no engine given (a saved table opens), or when its own track has gone: on the longest
 *   track, a tie going to reading order, at that track's first end.
 *
 * Call it again with what it returned after each change she makes, and with ride.standing when a
 * ride is over.
 */
export function standsAt(table: Board, engine?: Standing, lastChanged?: number): Standing {
  const long = tracks(table).filter((t) => t.length >= 2);
  const holds = (at: number | undefined) => (at === undefined ? undefined : long.find((t) => t.squares.includes(at)));
  const hers = holds(lastChanged);
  const own = holds(engine?.at);
  if (engine && own && (!hers || hers === own)) return seated(table, engine) ? { ...engine } : seat(table, own, engine.at, false);
  if (hers) return seat(table, hers, lastChanged, true);
  // The longest; the list is in reading order, so the first of the longest wins a tie.
  const longest = long.reduce<Track | undefined>((best, t) => (!best || t.length > best.length ? t : best), undefined);
  return longest ? seat(table, longest, undefined, false) : { at: homeMark(table), heading: 'e', wagon: undefined };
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

/** One half square of the path the engine has run: the square, and the sides it came in and went out by. */
interface Leg {
  at: number;
  from: Dir | undefined;
  heading: Dir;
  /** From the middle to the edge; false for the edge to the middle. */
  outward: boolean;
}

/** How much path is kept for the trail: twenty squares. */
const TRAIL_LEGS = 40;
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
  /**
   * The side it is going out by. In the first half of a square (part under 0.5) this is the way
   * the table shows now; it is settled only at the middle, where a switch may still be flipped.
   */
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
 * ahead makes a loose end, a switch flipped ahead changes the way (until the engine reaches the
 * middle of the switch from its trunk side).
 *
 * A ride is a walk along the rails. At a loose end it knocks and turns back; at its second knock
 * it parks. Whenever it comes back to a square, going the same way, that it has passed since its
 * last knock (or since it began), that is a lap: a lap gives it its two knocks back, so a ride
 * that meets no loose end laps until stop(). On a line that is there and back; on a ring, round
 * and round; a ring with a spur may lap for ever after one knock at the spur's end.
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
  /** Ends of the line reached since the ride began or since its last lap. */
  private ends = 0;
  private stopping = false;
  /** Square and heading at each middle passed in this lap. */
  private seen = new Set<string>();
  /** Calm's look ahead: cottages do not hold it up. */
  private quick = false;
  /** Not yet stepped: the engine stands at the middle of the square it began on. */
  private fresh = true;
  /** The half squares run so far, oldest first, for the trail. Only the last TRAIL_LEGS are kept. */
  private legs: Leg[] = [];

  /**
   * Begin a ride from where the train stands. An engine that faces a loose end with track behind
   * it (the two-square train) knocks and turns on its first step. If no track goes on either way,
   * the ride is parked at once.
   */
  constructor(private readonly table: Board, start: Standing) {
    this.sq = start.at;
    this.to = start.heading;
    const tile = table.tiles[start.at];
    const ends = tile && isTrack(tile.kind) ? edges(tile) : [];
    const behind = start.wagon === undefined ? undefined : towards(table, start.at, start.wagon);
    this.from = behind ?? (tile ? exits(tile, start.heading) : undefined);
    const back = this.from !== undefined && joined(table, this.sq, this.from);
    if (!ends.includes(this.to) || (!joined(table, this.sq, this.to) && !back)) this.state = 'parked';
    // The wagon's square is the path run before the ride began, so the trail is known at once.
    if (behind !== undefined && back) {
      const wagon = table.tiles[start.wagon!]!;
      const toEngine = opposite[behind];
      this.legs.push({ at: start.wagon!, from: exits(wagon, toEngine), heading: toEngine, outward: true }, { at: this.sq, from: behind, heading: this.to, outward: false });
    }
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

  /**
   * The train as it stands, to hand to standsAt() and to the next go(). A ride that parked did so
   * on an end square, facing the loose end, with its wagon behind: it then stands by the standing
   * rule at that end, the wagon on the end and the engine on the next square, so the two have
   * swapped places.
   */
  get standing(): Standing {
    if (this.state === 'parked') {
      const track = tracks(this.table).find((t) => t.length >= 2 && t.squares.includes(this.sq));
      if (track) return seat(this.table, track, this.sq, false);
    }
    return { at: this.sq, heading: this.to, wagon: this.trail(1)?.at };
  }

  /**
   * Where the point `behind` squares back along the path the engine has run is: the wagon is
   * drawn at trail(1). Undefined when the path is not that long yet (a ride begun with a wagon
   * has one square of path from the start), or for more than twenty squares back. At a turn-back
   * the path folds on itself, so the wagon runs on to the end while the engine comes back.
   */
  trail(behind: number): Pose | undefined {
    if (!(behind >= 0)) return undefined;
    const here = this.resting ? 0 : this.done;
    if (behind <= here) return { at: this.sq, from: this.from, heading: this.to, part: (this.outward ? 0.5 : 0) + here - behind };
    // Back through whole half squares: the k-th from the newest holds the point.
    const back = behind - here;
    const k = Math.ceil(back / 0.5 - HAIR);
    const leg = this.legs[this.legs.length - k];
    if (!leg) return undefined;
    return { at: leg.at, from: leg.from, heading: leg.heading, part: (leg.outward ? 0.5 : 0) + Math.max(0, 0.5 * k - back) };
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
    if (this.fresh && left > 0) this.begin(out);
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
    const probe = this.copy();
    if (probe.fresh) probe.begin([]);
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

  /** A copy of this ride that cottages do not hold up, to run ahead on the table as it lies. It keeps no trail. */
  private copy(): TrainRide {
    const probe = new TrainRide(this.table, { at: this.sq, heading: this.to, wagon: undefined });
    probe.state = this.state;
    probe.from = this.from;
    probe.outward = this.outward;
    probe.resting = this.resting;
    probe.then = this.then;
    probe.halves = this.halves;
    probe.ends = this.ends;
    probe.seen = new Set(this.seen);
    probe.fresh = this.fresh;
    probe.quick = true;
    return probe;
  }

  /** The first step of a ride. An engine that faces a loose end knocks and turns back. */
  private begin(out: RideEvent[]): void {
    this.fresh = false;
    if (joined(this.table, this.sq, this.to)) return;
    this.ends++;
    this.emit(out, 'knock');
    this.then = 'turn';
    this.afterStop(out);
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
    // The piece was turned under the engine, or has one end: any other end, a joined one first.
    const others = edges(tile).filter((d) => d !== from);
    return others.find((d) => joined(this.table, this.sq, d)) ?? others[0];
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
    this.legs.push({ at: this.sq, from: this.from, heading: this.to, outward: this.outward });
    if (this.legs.length > TRAIL_LEGS) this.legs.shift();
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
    if (on && joined(this.table, this.sq, on)) {
      // The track goes on. The half square just run left by this way, whatever the table showed on the way in.
      this.to = on;
      this.outward = true;
      this.legs[this.legs.length - 1].heading = on;
      if (cameBy && on !== opposite[cameBy]) this.emit(out, 'bend');
      if (this.mark()) {
        // Back where it has been, going the same way: a lap, and its two knocks are its own again.
        this.ends = 0;
        this.emit(out, 'lap');
      }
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
