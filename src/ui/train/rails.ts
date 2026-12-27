/**
 * Where a thing on the rails is, on the table (train table redo, story tt-06). The ride's rules
 * (src/core/lantern/trainRide.ts) say which square the engine is on and how far through it. This file
 * turns that into a place and an angle, sets the engine and its wagon on the rail so that they swing
 * through a curve, and finds the wagon's place behind the engine. Pure sums: it draws nothing and
 * keeps no time.
 *
 * Everything is counted in squares from the mat's top left corner; an angle is in radians, clockwise
 * on the screen, 0 to the right.
 */
import { exits, joined, neighbour, type Board, type Dir } from '../../core/lantern/train';
import type { Pose } from '../../core/lantern/trainRide';
import type { LookCar } from './look';

const V: Record<Dir, readonly [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
export const OPPOSITE: Record<Dir, Dir> = { n: 's', e: 'w', s: 'n', w: 'e' };

/** Half the way between the two points of rail the engine sits on, and the wagon. */
const ENGINE_REACH = 0.23;
const WAGON_REACH = 0.15;
/** From the middle of the engine to the middle of the wagon, along the rail. */
export const COUPLING = 0.7;

const cameBy = (p: Pose): Dir => p.from ?? OPPOSITE[p.heading];
/** How long the rail through a square is, from edge to edge: one square, or a quarter circle in a bend. */
const lengthOf = (p: Pose): number => (cameBy(p) === OPPOSITE[p.heading] ? 1 : Math.PI / 4);

/** The place on the table, and the way the rail runs there. */
export function pointOf(p: Pose, cols: number): [x: number, y: number, a: number] {
  const [mx, my] = [(p.at % cols) + 0.5, Math.floor(p.at / cols) + 0.5];
  const [from, to] = [V[cameBy(p)], V[p.heading]];
  if (lengthOf(p) === 1) return [mx + to[0] * (p.part - 0.5), my + to[1] * (p.part - 0.5), Math.atan2(to[1], to[0])];
  // A quarter circle about the corner of the square between the two sides.
  const [cx, cy] = [mx + (from[0] + to[0]) / 2, my + (from[1] + to[1]) / 2];
  const begin = Math.atan2(-to[1], -to[0]);
  // The way round is by the shorter turn.
  const turn = Math.sign(-to[0] * -from[1] - -to[1] * -from[0]);
  const at = begin + turn * p.part * (Math.PI / 2);
  return [cx + Math.cos(at) / 2, cy + Math.sin(at) / 2, at + (turn * Math.PI) / 2];
}

/** The same place, looking back the way it came. */
export const facingBack = (p: Pose): Pose => ({ at: p.at, from: p.heading, heading: cameBy(p), part: 1 - p.part });

/** The place `far` squares of rail further on, by the pieces as they lie. Past the last piece the rail is taken to run straight on. */
function further(p: Pose, far: number, board: Board): Pose {
  const long = lengthOf(p);
  const left = (1 - p.part) * long;
  if (far <= left || !joined(board, p.at, p.heading)) return { ...p, part: p.part + far / long };
  const at = neighbour(board, p.at, p.heading)!;
  const from = OPPOSITE[p.heading];
  return further({ at, from, heading: exits(board.tiles[at]!, from) ?? p.heading, part: 0 }, far - left, board);
}

/** A vehicle at a place on the rail: its middle is between two points of the rail, so it swings through a curve. */
function seated(p: Pose, reach: number, board: Board): LookCar {
  const [x1, y1] = pointOf(further(p, reach, board), board.cols);
  const [x0, y0] = pointOf(further(facingBack(p), reach, board), board.cols);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, a: Math.atan2(y1 - y0, x1 - x0) };
}
export const engineCar = (p: Pose, board: Board): LookCar => seated(p, ENGINE_REACH, board);
export const wagonCar = (p: Pose, board: Board): LookCar => ({ ...seated(p, WAGON_REACH, board), wagon: true });

/** The path behind the engine: the place `behind` squares back along it, counted as the ride counts. Undefined past its beginning. */
export type Trail = (behind: number) => Pose | undefined;

/** The place `far` squares of rail back along a trail. A bend is shorter than a square, so this is not the ride's own count. */
export function backAlong(trail: Trail, far: number): Pose | undefined {
  // A hair further back than an edge or a middle, so the half square read is the one behind it.
  const HAIR = 1e-6;
  let [back, left] = [0, far];
  for (let n = 0; n < 12; n++) {
    const p = trail(back + HAIR);
    if (!p) return undefined;
    const half = p.part > 0.5 ? p.part - 0.5 : p.part;
    if (left <= half * lengthOf(p)) return trail(back + left / lengthOf(p));
    left -= half * lengthOf(p);
    back += half + HAIR;
  }
  return undefined;
}
