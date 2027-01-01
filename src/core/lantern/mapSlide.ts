/**
 * How the picture map moves from stop to stop (ow-16): the rules of a drag and of the move that ends it, from
 * .pHive/design/picture-map-slides/animations-constraints.md. Pure maths in design px; src/scenes/mapSlider.ts draws it.
 */

import { MAP_SHEET } from '../layout';
import { nextStop, type MapStop } from './mapStops';

export type SlideAxis = 'x' | 'y';

export const SLIDE = {
  /** How far the land moves for one tile. */
  tile: { x: MAP_SHEET.world.width / 4, y: MAP_SHEET.world.height / 4 },
  /** A finger that stays within this is a tap. */
  tap: 28,
  /** A drag at least this long, from the press to the lift, goes on to the next stop. */
  goes: 140,
  /** Past the end of the land it gives less than this. */
  give: 24,
  /** After an arrow is tapped. */
  ms: 380,
  /** How long a second tap where the arrow was is only answered: it must not send the guide off. */
  guard: 400,
} as const;

/** Which way a drag goes once it is more than a tap, or null while it is not. */
export function dragAxis(dx: number, dy: number): SlideAxis | null {
  if (Math.max(Math.abs(dx), Math.abs(dy)) <= SLIDE.tap) return null;
  return Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
}

/** How far the land gives when it is pulled `past` px beyond its end. */
export function dragGive(past: number): number {
  return (SLIDE.give * past) / (past + 120);
}

/**
 * Where the land is while a finger drags it, from where the stop rests (0). `from` is where it was when the drag began
 * and `moved` how far the finger is from its press; the stops beside it are `on` px further and `back` px nearer (0:
 * none there). One drag reaches the next stop at most.
 */
export function dragTo(d: { from: number; moved: number; back: number; on: number }): number {
  const at = d.from + Math.sign(d.moved) * Math.max(0, Math.abs(d.moved) - SLIDE.tap);
  if (at > d.back) return d.back + dragGive(at - d.back);
  if (at < -d.on) return -d.on - dragGive(-d.on - at);
  return at;
}

/** The stop a drag ends on: the next one when the finger ended far enough from where it began. */
export function stopAfterDrag(stops: readonly MapStop[], from: MapStop, axis: SlideAxis, moved: number): MapStop {
  if (Math.abs(moved) < SLIDE.goes) return from;
  const side = axis === 'x' ? (moved < 0 ? 'right' : 'left') : moved < 0 ? 'down' : 'up';
  return nextStop(stops, from, side) ?? from;
}

/** How long the land takes for the last `left` px once the finger is up. */
export function settleMs(left: number): number {
  return left <= SLIDE.give ? 180 : Math.min(320, Math.round(160 + 0.35 * left));
}

/** How far the land moves from one stop to another, in design px. */
export function stopStep(from: MapStop, to: MapStop): { x: number; y: number } {
  return { x: (to.cols[0] - from.cols[0]) * SLIDE.tile.x, y: (to.rows[0] - from.rows[0]) * SLIDE.tile.y };
}

const HINT_KEY = 'kla.mapHint';
/** The land shows once how it moves, each time the map opens, until a child has dragged it or has seen it this often. */
const HINTS = 3;

/** Whether the map still shows how it moves (`store` is the device's; without one it does not, so it can't nag). */
export function wantsHint(store: Pick<Storage, 'getItem'> | null): boolean {
  try {
    return !!store && Number(store.getItem(HINT_KEY) ?? 0) < HINTS;
  } catch {
    return false;
  }
}

/** Count one showing, or (`learnt`) the child's own drag, which ends them. */
export function hintSeen(store: Pick<Storage, 'getItem' | 'setItem'> | null, learnt = false): void {
  try {
    store?.setItem(HINT_KEY, String(learnt ? HINTS : Math.min(HINTS, Number(store.getItem(HINT_KEY) ?? 0) + 1)));
  } catch {
    // A full or closed store: it shows again next time.
  }
}
