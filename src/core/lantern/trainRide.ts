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
import { dirs, edges, exits, isTrack, joined, neighbour, stops as lessonStops, type Board, type Dir, type Kind } from './train';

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
  /** It crossed into a square. A bridge or a tunnel has no event of its own: read the piece on this one. */
  | 'entered'
  /** It went round a curve, or through a switch by its side branch (at the middle of the square). */
  | 'bend'
  /** It crossed onto a river square: the plank deck. */
  | 'deck'
  /** It crossed onto a hill square: the stone arch. */
  | 'arch'
  /** It reached the middle of a chime piece. */
  | 'chime'
  /** It reached the middle of a lesson stop: the bakery, the cabin, the shore or the bumper. */
  | 'atStop'
  /** It stopped beside a cottage, for COTTAGE_STOP. */
  | 'cottage'
  /** The stop at the cottage is over. */
  | 'cottageOver'
  /** It reached a loose end. */
  | 'knock'
  /** It turned back. */
  | 'turned'
  /** It came back to a square, going the same way, that it has passed since its last knock. */
  | 'lap'
  /** It knocked a second time: the ride is over. */
  | 'parked'
  /** stop() ended the ride, or the piece under the engine was taken away or no longer carries it. */
  | 'stopped';

export interface RideEvent {
  kind: RideEventKind;
  /** The square the engine is on. */
  at: number;
  /** How many squares it has run since the ride began. Standing at a cottage adds nothing. */
  along: number;
  /** The side of the square it faces as this happens. */
  heading: Dir;
  /** For 'cottage': the cottages it has stopped for, so their doors can open. */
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
export interface CalmPlace {
  at: number;
  /** The way it faces there. */
  heading: Dir;
  /** Why it shows here: a bend, a special piece (or a lesson stop, or a cottage beside it), an end of the line, or the end of a lap. */
  why: 'bend' | 'piece' | 'end' | 'lap';
  /** How many squares the ride has run when it is here, counted as RideEvent.along is. */
  along: number;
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
 * For the screen (story tt-06):
 * - Step it once a frame with advance(distanceFor(ms)), and clamp ms first (a tab left open for
 *   ten minutes must not come back as one step of 1200 squares).
 * - The ride holds the table object it was given. Drop the ride when the table is swept or the
 *   card changes; a ride whose piece has gone from under it ends itself with 'stopped' on its
 *   next step, but a ride on another card's table would go on reading the old one.
 * - Ask canChange() before the Rubber or the Turn tool touches a square, and wobble the square
 *   when it says no.
 * - In the first half of a square pose.heading is the way out as the table shows it now; it is
 *   settled at the middle.
 *
 * It is named TrainRide because train.ts already has a Ride (a list of squares).
 */
export class TrainRide {
  private now: RideState = 'running';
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
  /** stop() was called; `haltHere` once it has entered the square it will halt on. */
  private stopping = false;
  private haltHere = false;
  /** Square and heading at each middle passed since the last knock or lap. */
  private seen = new Set<string>();
  /** The cottages it has stopped for, or begun or turned beside, since it last turned or lapped. */
  private greeted: Set<number>;
  /** A look ahead: cottages do not hold it up. */
  private quick = false;
  /** Not yet stepped: the engine stands at the middle of the square it began on. */
  private fresh = true;
  /** The half squares run so far, oldest first, for the trail. Only the last TRAIL_LEGS are kept. */
  private legs: Leg[] = [];

  /**
   * Begin a ride from where the train stands. An engine that faces a loose end with track behind
   * it (the two-square train) knocks and turns on its first step. If no track goes on either way,
   * the ride is parked at once. A lesson sets its own engine down by the Standing it gives here.
   */
  constructor(private readonly table: Board, start: Standing) {
    this.sq = start.at;
    this.to = start.heading;
    const tile = table.tiles[start.at];
    const ends = tile && isTrack(tile.kind) ? edges(tile) : [];
    const behind = start.wagon === undefined ? undefined : towards(table, start.at, start.wagon);
    this.from = behind ?? (tile ? exits(tile, start.heading) : undefined);
    const back = this.from !== undefined && joined(table, this.sq, this.from);
    if (!ends.includes(this.to) || (!joined(table, this.sq, this.to) && !back)) this.now = 'parked';
    // The wagon's square is the path run before the ride began, so the trail is known at once.
    if (behind !== undefined && back) {
      const wagon = table.tiles[start.wagon!]!;
      const toEngine = opposite[behind];
      this.legs.push({ at: start.wagon!, from: exits(wagon, toEngine), heading: toEngine, outward: true }, { at: this.sq, from: behind, heading: this.to, outward: false });
    }
    // It has stood beside these cottages all along: no stop for them as it sets off.
    this.greeted = new Set(this.cottagesBeside());
    this.mark();
  }

  /** Running, parked (it knocked a second time) or stopped. Only the ride changes it. */
  get state(): RideState {
    return this.now;
  }

  /** The square under the engine. */
  get at(): number {
    return this.sq;
  }

  /** The side of its square the engine is going out by (see Pose.heading for the first half of a square). */
  get heading(): Dir {
    return this.to;
  }

  /** How many squares it has run since the ride began. */
  get along(): number {
    return this.halves / 2 + (this.resting ? 0 : this.done);
  }

  /** It is standing at a cottage. */
  get waiting(): boolean {
    return this.now === 'running' && this.resting;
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
    if (this.now === 'parked') {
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
   * same events however the distance is cut into steps. One step is never more than 4096 squares.
   */
  advance(distance: number): RideEvent[] {
    const out: RideEvent[] = [];
    if (this.now !== 'running') return out;
    // The piece under the engine was taken away, or no longer carries it the way it is going.
    if (!this.carried()) {
      this.now = 'stopped';
      this.resting = false;
      out.push({ kind: 'stopped', at: this.sq, along: this.along, heading: this.to });
      return out;
    }
    // Asked to stop while it stands at a cottage: the stop is cut short and it moves off to halt.
    if (this.stopping && this.resting) this.endRest(out);
    let left = Number.isFinite(distance) && distance > 0 ? Math.min(distance, MAX_STEP) : 0;
    if (this.fresh && left > 0 && this.state === 'running') this.begin(out);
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

  /**
   * GO pressed while it runs. The train halts at the middle of the next square it enters, never
   * the one it is in, so there is room to slow down. If it meets an end first, the end does what
   * an end does: a first knock turns it back and it halts one square on; a second knock parks it.
   * A stop at a cottage is cut short.
   */
  stop(): void {
    if (this.now === 'running') this.stopping = true;
  }

  /**
   * After stop(): how many squares the engine still has to run before it halts, so the screen can
   * slow it into the halt. Undefined when no halt has been asked for, or the ride is over.
   */
  get haltIn(): number | undefined {
    if (this.now !== 'running' || !this.stopping || !this.carried()) return undefined;
    const probe = this.copy();
    probe.stopping = true;
    probe.haltHere = this.haltHere;
    if (probe.resting) probe.endRest([]);
    else if (probe.fresh) probe.begin([]);
    // At most: to the middle, a knock, out, into the next square, to its middle; or an edge knock more.
    for (let n = 8; n > 0 && probe.state === 'running'; n--) probe.leg([]);
    if (probe.state === 'running') return undefined;
    return Math.max(0, (probe.halves - this.halves) / 2 - (this.resting ? 0 : this.done));
  }

  /**
   * False for the square under the moving engine: it cannot be lifted, turned or have another
   * piece laid on it. The screen wobbles the square instead, for the Rubber and for the Turn tool.
   * True for every other square, and for all squares once the ride is over. (A switch under the
   * engine may still be flipped: a flip changes no rail it is on.)
   */
  canChange(square: number): boolean {
    return this.now !== 'running' || square !== this.sq;
  }

  /** See calmPlaces(). */
  places(): CalmPlace[] {
    const list: CalmPlace[] = [];
    if (this.now !== 'running' || !this.carried()) return list;
    const probe = this.copy();
    if (probe.fresh) probe.begin([]);
    // Between knocks and laps it passes no square twice the same way: two legs to a square, four passes at most.
    for (let n = 8 * this.table.tiles.length + 8; n > 0 && probe.state === 'running'; n--) {
      const arriving = !probe.outward && !probe.resting;
      const events: RideEvent[] = [];
      probe.leg(events);
      if (!arriving) continue;
      const has = (kind: RideEventKind) => events.some((e) => e.kind === kind);
      const kind = this.table.tiles[probe.sq]?.kind;
      const why = has('knock') || has('turned') || has('parked') ? 'end'
        : has('lap') ? 'lap'
        : has('chime') || has('cottage') || has('atStop') || kind === 'switch' || kind === 'bridge' || kind === 'tunnel' ? 'piece'
        : has('bend') ? 'bend'
        : undefined;
      if (why) list.push({ at: probe.sq, heading: probe.to, why, along: probe.halves / 2 });
      if (why === 'lap') break;
    }
    return list;
  }

  /** True while the piece under the engine is track and has an end where the engine is running (in by `from`, out by `to`). */
  private carried(): boolean {
    const tile = this.table.tiles[this.sq];
    if (!tile || !isTrack(tile.kind)) return false;
    if (this.resting) return true;
    const side = this.outward ? this.to : this.from;
    return side === undefined || edges(tile).includes(side);
  }

  /** A copy of this ride that cottages do not hold up, to run ahead on the table as it lies. It keeps no trail and has not been asked to stop. */
  private copy(): TrainRide {
    const probe = new TrainRide(this.table, { at: this.sq, heading: this.to, wagon: undefined });
    probe.now = this.now;
    probe.from = this.from;
    probe.outward = this.outward;
    probe.resting = this.resting;
    probe.then = this.then;
    probe.halves = this.halves;
    probe.ends = this.ends;
    probe.seen = new Set(this.seen);
    probe.greeted = new Set(this.greeted);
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

  /** Remember this middle and heading; true when the train was here, going this way, since its last knock or lap. */
  private mark(): boolean {
    const key = this.sq + ':' + this.to;
    const lapped = this.seen.has(key);
    if (lapped) this.seen.clear();
    this.seen.add(key);
    return lapped;
  }

  /** The ride ends at the middle of a square. */
  private finish(kind: 'parked' | 'stopped', out: RideEvent[]): void {
    this.now = kind;
    this.outward = true;
    this.done = 0;
    this.emit(out, kind);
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
    if (this.resting) return this.endRest(out);
    this.halves++;
    this.legs.push({ at: this.sq, from: this.from, heading: this.to, outward: this.outward });
    if (this.legs.length > TRAIL_LEGS) this.legs.shift();
    if (this.outward) this.cross(out);
    else this.arrive(out);
  }

  /** The stop at a cottage is over (its time is up, or stop() cut it short). */
  private endRest(out: RideEvent[]): void {
    this.resting = false;
    this.done = 0;
    this.emit(out, 'cottageOver');
    this.afterStop(out);
  }

  /** At the edge of the square: into the next one, if a piece still meets this one there. */
  private cross(out: RideEvent[]): void {
    const going = this.to;
    if (joined(this.table, this.sq, going)) {
      this.sq = neighbour(this.table, this.sq, going)!;
      this.from = opposite[going];
      this.outward = false;
      // Which way it will leave is settled at the middle; until then, the way the table shows now.
      this.to = exits(this.table.tiles[this.sq]!, this.from) ?? going;
      // Asked to stop: this is the square it halts on.
      if (this.stopping) this.haltHere = true;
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
    this.to = exits(this.table.tiles[this.sq]!, going) ?? opposite[going];
    this.outward = false;
    this.turnedBack();
    this.emit(out, 'turned', opposite[going]);
  }

  /** It has turned back: what it passed before the turn is no lap, and the cottages beside it now have been greeted. */
  private turnedBack(): void {
    this.seen.clear();
    this.greeted = new Set(this.cottagesBeside());
  }

  /** At the middle of the square: read the table and choose what happens next. */
  private arrive(out: RideEvent[]): void {
    const tile = this.table.tiles[this.sq]!;
    if (tile.kind === 'chime') this.emit(out, 'chime');
    if ((lessonStops as readonly Kind[]).includes(tile.kind)) this.emit(out, 'atStop');
    if (this.haltHere) return this.finish('stopped', out);
    // A knock at the edge of this square was its second: it has come back to the middle to park.
    if (this.ends >= 2) return this.finish('parked', out);
    const cameBy = this.from;
    const on = cameBy && exits(tile, cameBy);
    if (on && joined(this.table, this.sq, on)) {
      // The track goes on. The half square just run left by this way, whatever the table showed on the way in.
      this.to = on;
      this.outward = true;
      this.legs[this.legs.length - 1].heading = on;
      if (cameBy && on !== opposite[cameBy]) this.emit(out, 'bend');
      if (this.mark()) {
        // Back where it has been, going the same way: a lap. Its two knocks are its own again, and
        // each cottage is greeted once more in the lap to come.
        this.ends = 0;
        this.greeted.clear();
        this.emit(out, 'lap');
      }
      this.then = 'go';
    } else {
      // An end of the line. A loose end knocks; a lesson stop with one end does not.
      this.ends++;
      if (on) {
        this.to = on;
        this.emit(out, 'knock');
      }
      this.then = this.ends >= 2 ? 'park' : 'turn';
    }
    // One cottage stops the train once a pass, however many squares of track it touches.
    const cottages = this.cottagesBeside().filter((c) => !this.greeted.has(c));
    if (cottages.length) {
      for (const c of cottages) this.greeted.add(c);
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
      this.turnedBack();
      this.mark();
      this.emit(out, 'turned');
    }
  }
}

/**
 * The click-together of story tt-03, wrapped by the screen: it turns the loose pieces of the
 * table to meet a neighbour and returns the squares whose piece it turned.
 */
export type ClickTogether = () => number[];

/** What GO did. */
export interface Go {
  /** The ride that began. Missing when GO was refused. */
  ride?: TrainRide;
  /** The squares the click-together turned (none when it was not asked), for the screen to show turning. */
  clicked: number[];
  /** No train could run: the screen shakes GO's head. */
  refused: boolean;
}

/**
 * GO, pressed while the train stands. With a track two squares long on the table, the ride begins
 * where the train stands (on the longest track, if it stands on none). With no such track but two
 * or more pieces, `clickTogether` is asked to join the loose pieces first, and the ride takes the
 * longest track. With fewer than two pieces, or when the click-together joined nothing, GO is
 * refused. The ride it returns has not moved: only advance() moves it.
 */
export function go(table: Board, engine: Standing, clickTogether: ClickTogether): Go {
  const rideable = () => tracks(table).some((t) => t.length >= 2);
  let clicked: number[] = [];
  if (!rideable()) {
    if (table.tiles.filter(Boolean).length < 2) return { clicked, refused: true };
    clicked = clickTogether();
    if (!rideable()) return { clicked, refused: true };
  }
  return { ride: new TrainRide(table, standsAt(table, engine)), clicked, refused: false };
}

/**
 * Calm Mode: the places the engine shows at, in order, for the rest of this ride on the table as
 * it lies: each bend, each special piece (a switch, bridge, tunnel or chime, a lesson stop, or a
 * cottage it stops for) and each end. A ride that parks is listed to where it parks: on a line
 * that is there and back, the same ride as without Calm. A ride that laps is listed for one lap,
 * ending where the lap began. The last place is where the engine is afterwards. Each place says
 * how far along the ride it is, so the screen can step from place to place. Asking moves nothing.
 */
export function calmPlaces(ride: TrainRide): CalmPlace[] {
  return ride.places();
}
