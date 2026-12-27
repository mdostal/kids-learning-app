/**
 * The train on the table (train table redo, story tt-06; design discussion 3.4): where the engine and
 * its wagon are at each moment, standing, being lifted over to another track, and riding.
 *
 * The rules are not here. Where the train stands, what a ride does and when it ends is
 * src/core/lantern/trainRide.ts; this file steps that ride on the browser's own frames, turns it into
 * places on the table (rails.ts) and hands on what happens. It decides nothing about laying, draws
 * nothing and sounds nothing: the screen does that.
 *
 * Time. Everything here moves only on an animation frame, never faster than the screen draws. The time
 * between two frames counts for a tenth of a second at most, and a hidden page counts for none, so a
 * slow frame or a tablet put away for an hour never makes the engine leap.
 *
 * Calm Mode (or a device that asks for less motion). Nothing slides. The engine is shown at one place
 * after another (calmPlaces), a quiet fade between them; one pass of a line, or one lap, and it stands.
 */
import { edges, neighbour, dirs, type Board, type Dir } from '../../core/lantern/train';
import type { Engine } from '../../core/lantern/trainPress';
import {
  calmPlaces, COTTAGE_STOP, distanceFor, go, MAX_FRIENDS, nextFriends, standsAt, TrainRide,
  type Pose, type RideEvent, type Standing,
} from '../../core/lantern/trainRide';
import { hill, sway } from '../steadyDom';
import type { LookCar, LookTrain } from './look';
import { backAlong, COUPLING, engineCar, OPPOSITE, wagonCar, type Trail } from './rails';

/** The most one frame may count for. */
const MAX_FRAME_MS = 100;
/** The engine sets off, comes to a stop and turns at this part of its speed, and no slower. */
const CRAWL = 0.18;
/** From standing to full speed. */
const SET_OFF_MS = 450;
/** It slows over this many squares before a stop. */
const SLOW_OVER = 0.9;
/** Lifted over to another track: up, across, down. */
export const CARRY_MS = 650;
/** Set down the other way round at the end of its ride: the engine and the wagon change places. */
export const SWAP_MS = 450;
/** The same at an end it turns back from, in squares of the ride: the engine hops over the wagon. */
const SWAP_OVER = 0.8;
/** Calm Mode: how long each place is shown, its fade included. */
export const CALM_PLACE_MS = 700;
const CALM_COTTAGE_MS = 1500;
/** How long the friends wave at a cottage. */
const WAVE_MS = 1500;

/** The friends' colours, in the order they get in. */
const FRIENDS = ['#e8a05c', '#f2c9d4', '#e07b39', '#9b6a45'] as const;

/** A ride: the squares passed, whether it was a loop, and whether it ended at a loose end. */
export interface Rode {
  path: number[];
  loop: boolean;
  loose: boolean;
}

/** How a ride ended: it knocked at both ends and parked, GO stopped it, or (Calm Mode, a finished lesson) it had made its one pass or lap. */
export type RideEnd = 'parked' | 'stopped' | 'once';

export interface TrainOptions {
  calm: boolean;
  /** Something happened on the ride. In Calm Mode the squares it did not show at are not told. */
  onEvent(event: RideEvent): void;
  /** The ride is over; the engine stands. `again`: GO was pressed once more while it was stopping, so it is to set off again. */
  onOver(how: RideEnd, again: boolean): void;
  /** Calm Mode: the train is about to be shown somewhere else. The picture as it is now is to fade into the next one. */
  onFade(): void;
  /** The train is in another place without a ride (a hop is over, Calm Mode's next place): the picture is to be drawn. */
  onMoved(): void;
}

export interface TrainPart {
  /** The square the engine is on. */
  readonly at: number;
  /** The engine is on a ride, or about to set off on one. */
  readonly moving: boolean;
  /** A ride is on and nobody has asked it to stop: GO shows its red square. */
  readonly going: boolean;
  /** The picture of the train changes with every frame. */
  readonly sliding: boolean;
  /** How many friends are aboard. */
  readonly friends: number;
  /** The last ride, or the one under way. Under way it is the ride as it was when it began. */
  readonly rode: Rode | undefined;
  /**
   * Where the engine is, for the rules of laying. A standing engine is a button only while it stands
   * on track, and not while it is being lifted over: a quick second tap on the square just laid is
   * still a tap on that square.
   */
  engine(board: Board): Engine | undefined;
  /** What to draw now. */
  look(): LookTrain;
  /** Set the train down, standing. `carried`: she sees it lifted over from where it was. */
  stand(board: Board, to: Standing, carried?: boolean): void;
  /** Her table changed. A standing train goes where the rules say it stands now; `last` is the square she changed. */
  settle(board: Board, last?: number): void;
  /** One more friend gets in, up to four; then all get out. Returns how many are aboard. */
  board(): number;
  /**
   * GO. Starts a ride on her railway. `click` turns loose pieces to meet when no two are joined, and
   * the train waits `wait(turned)` ms for them. False when no train can run.
   */
  go(board: Board, click: () => number[], wait: (turned: readonly number[]) => number): boolean;
  /** A ride in a lesson, from where the engine stands. `once`: it ends at the first end it comes to, or after one lap. False when it cannot run. */
  ride(board: Board, once: boolean): boolean;
  /** GO pressed while it runs: it slows and stops at the next square. Asked again before it stands, it sets off once more. */
  halt(): void;
  /** End the ride here and now; nothing is told. */
  drop(): void;
  /** Stop everything; nothing more is told and no frame is asked for. */
  dispose(): void;
}

const smooth = (p: number): number => (p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p));
const between = (a: number, b: number, k: number): number => a + (b - a) * k;
/** The angle `k` of the way from `a` to `b`, by the shorter turn. */
const turned = (a: number, b: number, k: number): number => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;

/** The side of `at` that the square `next` lies on. */
const sideOf = (board: Board, at: number, next: number | undefined): Dir | undefined =>
  next === undefined ? undefined : dirs.find((d) => neighbour(board, at, d) === next);

/** The path behind a standing engine: half its own square, then its wagon's. */
function standingTrail(board: Board, s: Standing): Trail {
  const side = sideOf(board, s.at, s.wagon);
  return (behind) => {
    if (behind <= 0.5) return { at: s.at, from: side, heading: s.heading, part: 0.5 - behind };
    const tile = s.wagon === undefined ? null : board.tiles[s.wagon];
    if (!side || !tile || behind > 1.5) return undefined;
    const heading = OPPOSITE[side];
    return { at: s.wagon!, from: edges(tile).find((d) => d !== heading), heading, part: 1.5 - behind };
  };
}

/** The whole of a ride as the table lies now, before it begins: the squares in order, and how it would end. */
function planned(board: Board, start: Standing, once: boolean): Rode {
  const probe = new TrainRide(board, start);
  const rode: Rode = { path: [start.at], loop: false, loose: false };
  for (let n = 0; n < 4000 && probe.state === 'running'; n++) {
    for (const e of probe.advance(0.5)) {
      if (e.kind === 'entered') rode.path.push(e.at);
      if (e.kind === 'knock') rode.loose = true;
      if (e.kind === 'lap') return { ...rode, loop: true, loose: false };
      if (e.kind === 'turned' && once && e.along > 0) return rode;
    }
  }
  return rode;
}

export function trainPart(opts: TrainOptions): TrainPart {
  const { calm } = opts;
  let board: Board | undefined;
  let stand: Standing = { at: 0, heading: 'e', wagon: undefined };
  /** The train as it stands, in places on the table. */
  let still: LookCar[] = [];
  let friends = 0;
  let rode: Rode | undefined;

  /** The ride under way. */
  let ride: TrainRide | undefined;
  let onTable: Board | undefined;
  let before: Trail = () => undefined;
  let once = false;
  /** Squares entered so far, for `rode`. */
  let passed: number[] = [];
  let knocked = false;
  /** GO was pressed to stop it; and pressed again, so that it sets off once more when it stands. */
  let halting = false;
  let again = false;
  /** Pieces are still turning to meet: the train waits this long. */
  let wait = 0;
  let speed = CRAWL;
  /** How far along the ride the next stop is, where one is known. */
  let stopAt: number | undefined;
  /** The engine is hopping over its wagon: where on the ride that began. */
  let swap: number | undefined;
  let wave = WAVE_MS;
  /** It has turned back and not left that square since. */
  let ended = false;
  /** Calm Mode: time left at the place being shown. */
  let calmLeft = 0;

  /** The standing train is being lifted: from where, to `still`. */
  let hop: { from: LookCar[]; ms: number; t: number; kind: 'carry' | 'swap' } | undefined;
  let frame = 0;
  let last: number | undefined;
  let gone = false;
  /** The wagon's angle as it was last drawn: it looks the same from both ends, so it never turns round, and the friends keep their seats. */
  let wagonAngle = 0;

  // Places -------------------------------------------------------------------

  function cars(b: Board, engine: Pose, trail: Trail): LookCar[] {
    const out = [engineCar(engine, b)];
    const behind = backAlong(trail, COUPLING);
    if (behind) {
      const w = wagonCar(behind, b);
      if (Math.cos(w.a - wagonAngle) < 0) w.a += Math.PI;
      wagonAngle = w.a;
      out.push(w);
    }
    return out;
  }
  const standing = (b: Board, s: Standing): LookCar[] => {
    const trail = standingTrail(b, s);
    return cars(b, trail(0)!, trail);
  };
  /** The deck rumbles under a car: a small shake that begins and ends at rest at the square's edges. */
  function rumble(b: Board, p: Pose, car: LookCar): LookCar {
    if (b.ground[p.at] !== 'river' && b.tiles[p.at]?.kind !== 'bridge') return car;
    return { ...car, y: car.y + 0.014 * sway(p.part, 5) };
  }

  /** The riding train. */
  function riding(r: TrainRide, b: Board): LookCar[] {
    const along = r.along;
    const trail: Trail = (behind) => r.trail(behind) ?? before(behind - along);
    const pose = r.pose;
    const list = cars(b, pose, trail);
    const [engine, wagon] = list;
    if (wagon) {
      // Set off from a stop at the end of a line: the wagon comes out of it behind the engine.
      if (!before(1)) wagon.k = Math.min(1, Math.max(0.1, (along - COUPLING) / 0.35));
      const at = backAlong(trail, COUPLING)!;
      list[1] = { ...rumble(b, at, wagon) };
    }
    list[0] = rumble(b, pose, engine);
    if (swap !== undefined) {
      const p = (along - swap) / SWAP_OVER;
      if (p >= 1) swap = undefined;
      else list[0] = { ...engine, a: engine.a + Math.PI * (1 - smooth(p)), lift: 0.42 * hill(p) };
    }
    return list;
  }

  /** Calm Mode shows a place at the end of a line as the train will stand there: turned round already, the wagon on the end. */
  function calmCars(r: TrainRide, b: Board): LookCar[] {
    return ended ? standing(b, standsAt(b, { at: r.at, heading: r.heading, wagon: undefined })) : riding(r, b);
  }
  function hopping(h: NonNullable<typeof hop>): LookCar[] {
    const p = Math.max(0, h.t) / h.ms;
    if (h.kind === 'swap') {
      return still.map((to, i) => {
        const from = h.from[i];
        if (!from) return to;
        const k = smooth(p);
        const car = { ...to, x: between(from.x, to.x, k), y: between(from.y, to.y, k), a: turned(from.a, to.a, k) };
        return to.wagon ? car : { ...car, lift: 0.42 * hill(p) };
      });
    }
    // Up, across, down, as a hand moves a toy.
    const [up, over, down] = [smooth(p / 0.25), smooth((p - 0.12) / 0.76), smooth((p - 0.75) / 0.25)];
    const lift = 0.75 * (up - down);
    const list = still.map((to, i) => {
      const from = h.from[i];
      // A wagon that was not there (the engine stood alone on its home mark) comes along behind the engine, growing.
      const start = from ?? { ...h.from[0], x: h.from[0].x - 0.2 };
      return { ...to, x: between(start.x, to.x, over), y: between(start.y, to.y, over), a: turned(from ? start.a : to.a, to.a, over), lift, ...(from ? {} : { k: Math.max(0.05, over) }) };
    });
    // Back to the home mark, where the engine stands alone: the wagon goes.
    const wagon = h.from[1];
    if (wagon && !still[1] && p < 0.4) list.push({ ...wagon, lift: 0.75 * up, k: Math.max(0.05, 1 - p / 0.4) });
    return list;
  }

  const shown = (): LookCar[] => (hop && !calm ? hopping(hop) : ride && onTable ? (calm ? calmCars(ride, onTable) : riding(ride, onTable)) : still);

  /** The standing train is somewhere else now: she sees it carried there. */
  function carry(b: Board, to: Standing, kind: 'carry' | 'swap', from = shown(), delay = 0) {
    stand = to;
    board = b;
    wagonAngle = from[1]?.a ?? wagonAngle;
    still = standing(b, to);
    hop = calm && kind === 'swap' ? undefined : { from, ms: kind === 'carry' ? CARRY_MS : SWAP_MS, t: -delay, kind };
    // Calm Mode: it is there, by a fade. The time a hand would take still passes before it is a button.
    if (calm) opts.onFade();
    if (hop) next();
  }

  // The ride -----------------------------------------------------------------

  /** Where it will next have to slow down for: the end of its line, or a cottage. */
  function lookAhead() {
    if (!ride || !onTable) return;
    const b = onTable;
    const beside = (at: number) => dirs.some((d) => b.tiles[neighbour(b, at, d) ?? -1]?.kind === 'cottage');
    stopAt = calmPlaces(ride).find((p) => p.why === 'end' || (p.why === 'piece' && !once && beside(p.at)))?.along;
  }

  function begin(b: Board, r: TrainRide, from: Standing, one: boolean): void {
    rode = planned(b, from, one);
    passed = [from.at];
    knocked = false;
    ride = r;
    onTable = b;
    before = standingTrail(b, from);
    once = one;
    halting = again = ended = false;
    speed = CRAWL;
    swap = undefined;
    wave = WAVE_MS;
    calmLeft = CALM_PLACE_MS / 2;
    lookAhead();
    next();
  }

  /** The ride is over: the train stands. */
  function over(how: RideEnd) {
    if (!ride || !onTable || !rode) return;
    const [b, r, from] = [onTable, ride, shown()];
    const lap = rode.loop && how !== 'parked';
    rode = { path: lap ? rode.path : passed, loop: lap, loose: how === 'parked' && knocked };
    let to = r.standing;
    // A finished lesson's ride ends at the stop it came to: it stands there as it arrived.
    if (how === 'once' && r.pose.from !== undefined && ended) to = { at: r.at, heading: OPPOSITE[r.heading], wagon: neighbour(b, r.at, r.heading) };
    const more = again;
    drop();
    if (how === 'parked') carry(b, to, 'swap', from);
    else {
      stand = to;
      still = standing(b, to);
    }
    opts.onOver(how, more);
  }

  /** Hand on what happened. True when the ride is over by it. */
  function tell(events: readonly RideEvent[]): boolean {
    for (const e of events) {
      if (!ride) return true;
      if (e.kind === 'entered') {
        passed.push(e.at);
        // A loop left to lap for an hour keeps no list of an hour.
        if (passed.length > 400) passed.splice(0, 200);
      }
      if (e.kind === 'knock') knocked = true;
      if (e.kind === 'atStop') knocked = false;
      if (e.kind === 'knock' || e.kind === 'turned' || e.kind === 'cottageOver') speed = CRAWL;
      if (e.kind === 'turned') {
        ended = true;
        if (!calm) swap = e.along;
      } else if (e.kind === 'entered') ended = false;
      if (e.kind === 'cottage' && !calm) wave = 0;
      if (!(calm && e.kind === 'entered' && e.at !== ride.at)) opts.onEvent(e);
      if (!ride) return true;
      if ((once && ((e.kind === 'turned' && e.along > 0) || e.kind === 'lap')) || (calm && e.kind === 'lap')) {
        over('once');
        return true;
      }
    }
    if (ride && ride.state !== 'running') {
      over(ride.state === 'parked' ? 'parked' : 'stopped');
      return true;
    }
    return !ride;
  }

  /** How fast it goes, as a part of its full speed: it sets off gently and slows to a stop. */
  function pace(r: TrainRide, ms: number): number {
    // The stop at a cottage is counted on the ride's own clock.
    if (r.waiting) return 1;
    const stop = halting ? r.haltIn : stopAt === undefined ? undefined : stopAt - r.along;
    const most = stop === undefined ? 1 : Math.sqrt(Math.max(0, stop) / SLOW_OVER);
    speed = Math.max(CRAWL, Math.min(1, most, speed + ms / SET_OFF_MS));
    return speed;
  }

  function step(ms: number) {
    if (hop) {
      hop.t += ms;
      if (hop.t < hop.ms) return;
      hop = undefined;
      if (!ride) return opts.onMoved();
    }
    if (!ride) return;
    if (wait > 0) {
      wait -= ms;
      return;
    }
    if (calm) return calmStep(ms);
    wave = Math.min(WAVE_MS, wave + ms);
    const events = ride.advance(distanceFor(ms) * pace(ride, ms));
    // A finished lesson's ride goes by the cottages without standing: she is waiting for the table.
    if (once && ride.waiting) events.push(...ride.advance(COTTAGE_STOP));
    if (tell(events)) return;
    if (events.some((e) => e.kind === 'entered' || e.kind === 'turned' || e.kind === 'cottageOver')) lookAhead();
  }

  /** Calm Mode: show the next place when this one has been seen. */
  function calmStep(ms: number) {
    calmLeft -= ms;
    if (calmLeft > 0 || !ride) return;
    const r = ride;
    if (halting) r.stop();
    const place = halting ? undefined : calmPlaces(r)[0];
    const to = place ? place.along : r.along + (r.haltIn ?? 0);
    opts.onFade();
    const events: RideEvent[] = [];
    for (let n = 0; n < 400 && r.state === 'running' && (n === 0 || r.along < to - 1e-6); n++) {
      events.push(...r.advance(r.waiting ? COTTAGE_STOP : Math.max(0, to - r.along)));
    }
    calmLeft = r.waiting && !once ? CALM_COTTAGE_MS : CALM_PLACE_MS;
    if (!tell(events)) opts.onMoved();
  }

  // Frames -------------------------------------------------------------------

  function next() {
    if (frame || gone || typeof window.requestAnimationFrame !== 'function') return;
    frame = window.requestAnimationFrame(tick);
  }
  function tick(t: number) {
    frame = 0;
    const ms = last === undefined || document.hidden ? 0 : Math.min(MAX_FRAME_MS, Math.max(0, t - last));
    last = t;
    step(ms);
    if (ride || hop) next();
    else last = undefined;
  }

  function drop() {
    ride = undefined;
    onTable = undefined;
    halting = again = false;
    wait = 0;
    swap = undefined;
    wave = WAVE_MS;
  }

  const part: TrainPart = {
    get at() {
      return ride ? ride.at : stand.at;
    },
    get moving() {
      return !!ride;
    },
    get going() {
      return !!ride && (!halting || again);
    },
    get sliding() {
      return !calm && (!!hop || !!ride);
    },
    get friends() {
      return friends;
    },
    get rode() {
      return rode;
    },
    engine(b) {
      if (ride) return { at: ride.at, moving: true };
      if (hop?.kind === 'carry') return undefined;
      return b.tiles[stand.at] ? { at: stand.at, moving: false } : undefined;
    },
    look() {
      return { route: [], at: 0, cars: shown(), friends: FRIENDS.slice(0, Math.min(friends, MAX_FRIENDS)), wave: calm ? 0 : wave / WAVE_MS };
    },
    stand(b, to, carried = false) {
      const from = shown();
      drop();
      if (carried) return carry(b, to, 'carry', from);
      hop = undefined;
      stand = to;
      board = b;
      still = standing(b, to);
    },
    settle(b, square) {
      if (ride) return lookAhead();
      const to = standsAt(b, board === b ? stand : undefined, square);
      if (to.at === stand.at && to.heading === stand.heading && to.wagon === stand.wagon) {
        // The same place; a piece under it may have bent.
        still = standing(b, to);
        return;
      }
      carry(b, to, 'carry');
    },
    board() {
      friends = nextFriends(friends);
      return friends;
    },
    go(b, click, waitFor) {
      const r = go(b, stand, click);
      if (!r.ride || r.ride.state !== 'running') return false;
      const from = standsAt(b, stand);
      const pause = calm ? 0 : waitFor(r.clicked);
      if (from.at !== stand.at || from.heading !== stand.heading || from.wagon !== stand.wagon) carry(b, from, 'carry', shown(), pause);
      else wait = pause;
      begin(b, r.ride, from, false);
      return true;
    },
    ride(b, one) {
      const r = new TrainRide(b, stand);
      if (r.state !== 'running') return false;
      hop = undefined;
      begin(b, r, stand, one);
      return true;
    },
    halt() {
      if (!ride) return;
      if (halting) again = !again;
      else {
        halting = true;
        calmLeft = 0;
        ride.stop();
      }
    },
    drop() {
      if (!ride) return;
      const [b, to] = [onTable!, ride.standing];
      drop();
      stand = to;
      still = standing(b, to);
    },
    dispose() {
      gone = true;
      drop();
      hop = undefined;
      if (frame && typeof window.cancelAnimationFrame === 'function') window.cancelAnimationFrame(frame);
      frame = 0;
    },
  };
  return part;
}

