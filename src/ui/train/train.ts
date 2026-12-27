/**
 * The engine on the table, as it is at story tt-05 (train table redo; design discussion 3.4): it
 * stands on the table in sight from the start, and GO runs today's ride as a plain slide of the
 * drawn engine along the squares. In Calm Mode it does not slide: it is at the end of its ride at
 * once, as today.
 *
 * Story tt-06 replaces this file with the train's full ride (src/core/lantern/trainRide.ts): the
 * lift to her track, the run to a loose end and back, the laps, the stops. Nothing else of the
 * screen needs to change for that: the screen asks this part where the engine is, what to draw,
 * and tells it to run and to stop.
 *
 * This part decides no rule of laying. It only knows where the engine is.
 */
import type { Board } from '../../core/lantern/train';
import type { Engine } from '../../core/lantern/trainPress';
import { MAX_FRIENDS, nextFriends } from '../../core/lantern/trainRide';
import type { LookTrain } from './look';

/** How long the engine takes over each square of a ride. */
export const STEP_MS = 450;

/** The friends' colours, in the order they get in. */
const FRIENDS = ['#e8a05c', '#f2c9d4', '#e07b39', '#9b6a45'] as const;

/** A ride: the squares passed, whether it was a loop, and whether it ended at a loose end. */
export interface Rode {
  path: number[];
  loop: boolean;
  loose: boolean;
}

export interface TrainPart {
  /** The square the engine is on. */
  readonly at: number;
  /** The engine is on a ride. */
  readonly moving: boolean;
  /** How many friends are aboard. */
  readonly friends: number;
  /** The last ride, or the one under way. */
  readonly rode: Rode | undefined;
  /**
   * Where the engine is, for the rules of laying. A standing engine is the engine (a press on its
   * square sends it) only while it stands on track: on its bare home mark the square is a square
   * like any other, so a row tapped through the mark is whole.
   */
  engine(board: Board): Engine | undefined;
  /** What to draw now. */
  look(): LookTrain;
  /** Set the engine down, standing: on one square, or at the end of `route` (the square before it is where its wagon stands). */
  stand(route: readonly number[]): void;
  /** One more friend gets in, up to four; then all get out. Returns how many are aboard. */
  board(): number;
  /** Start a ride along `path`. `onSquare` is told each square as the engine reaches it; `onEnd` when it has stopped by itself. Returns how long the ride takes. */
  run(path: readonly number[], rode: Rode, onSquare: (at: number) => void, onEnd: () => void): number;
  /** Stop the ride where the engine is. */
  stop(): void;
  /** After the table changed: a standing engine whose square has lost its track goes to `home`. True when it went. */
  settle(board: Board, home: number): boolean;
  /** Stop everything; nothing more is told. */
  dispose(): void;
}

export function trainPart(opts: { calm: boolean; home: number }): TrainPart {
  /** Where it stands: the last square of `route`. */
  let route: number[] = [opts.home];
  let ride: { path: number[]; began: number; ms: number } | undefined;
  let rode: Rode | undefined;
  let friends = 0;
  let timers: number[] = [];
  const clear = () => {
    for (const t of timers) window.clearTimeout(t);
    timers = [];
  };
  /** How far along the ride the engine's middle is, in squares: 0.5 is the middle of the first. */
  const along = (): number => {
    if (!ride) return route.length - 0.5;
    const k = ride.ms ? Math.min(1, Math.max(0, (Date.now() - ride.began) / ride.ms)) : 1;
    return 0.5 + (ride.path.length - 1) * k;
  };
  const here = (): number => (ride ? ride.path[Math.min(ride.path.length - 1, Math.floor(along()))] : route[route.length - 1]);
  const part: TrainPart = {
    get at() {
      return here();
    },
    get moving() {
      return !!ride;
    },
    get friends() {
      return friends;
    },
    get rode() {
      return rode;
    },
    engine(board) {
      const at = here();
      if (ride) return { at, moving: true };
      return board.tiles[at] ? { at, moving: false } : undefined;
    },
    look() {
      return { route: ride ? ride.path : route, at: 0, step: along(), friends: FRIENDS.slice(0, Math.min(friends, MAX_FRIENDS)) };
    },
    stand(to) {
      part.stop();
      route = to.slice(-2);
      if (!route.length) route = [opts.home];
    },
    board() {
      friends = nextFriends(friends);
      return friends;
    },
    run(path, what, onSquare, onEnd) {
      part.stop();
      if (!path.length) return 0;
      const ms = opts.calm ? 0 : path.length * STEP_MS;
      ride = { path: path.slice(), began: Date.now(), ms };
      rode = what;
      path.forEach((at, n) => {
        timers.push(window.setTimeout(() => onSquare(at), opts.calm ? 0 : n * STEP_MS));
      });
      timers.push(
        window.setTimeout(() => {
          part.stop();
          onEnd();
        }, ms),
      );
      return ms;
    },
    stop() {
      clear();
      if (!ride) return;
      // It stands where it is, facing the way it was going.
      const n = Math.min(ride.path.length - 1, Math.floor(along()));
      route = ride.path.slice(Math.max(0, n - 1), n + 1);
      ride = undefined;
    },
    settle(board, home) {
      if (ride || here() === home || board.tiles[here()]) return false;
      route = [home];
      return true;
    },
    dispose() {
      clear();
      ride = undefined;
    },
  };
  return part;
}
