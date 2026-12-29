/**
 * The game stays wide however the tablet is held (backlog t-125, docs/dev.md "The game stays wide").
 *
 * In a window taller than wide, on a touch screen, the page's content is drawn a quarter turn round, so
 * the game fills the long side of the glass. The sums are here, with no page and no Phaser, so they are
 * unit tested (tests/unit/stayWide.test.ts); src/ui/stayWide.ts does the page.
 *
 * Two kinds of place: a **glass** place is a point of the window as the browser reports it (clientX,
 * clientY); a **page** place is the same point as the turned content counts it, from its own corner.
 */

/** How far the page is turned, clockwise, in degrees. */
export type Turn = 0 | 90 | 270;

export interface Held {
  /** The window's size in CSS px. */
  width: number;
  height: number;
  /** The main pointer is a finger. A narrow window worked with a mouse is never turned. */
  finger: boolean;
  /** The angle the browser draws at on the device (screen.orientation.angle), or null when it cannot say. */
  angle: number | null;
  /** The screen itself is wider than tall as it is held, or null when the browser cannot say. */
  screenWide: boolean | null;
}

const quarter = (degrees: number): number => ((Math.round(degrees / 90) * 90) % 360 + 360) % 360;

/**
 * How far to turn the page. `wideAngle` is the angle the browser last drew at while everything was wide:
 * turned by the difference, the picture stays where it was on the glass. With none (opened upright) it
 * takes the device's own first wide position.
 */
export function turnFor(held: Held, wideAngle: number | null): Turn {
  if (held.width >= held.height || !held.finger || held.screenWide) return 0;
  if (held.angle === null) return 90;
  const angle = quarter(held.angle);
  // Upright at 0 or 180: the device is naturally upright, and its first wide position is 90. Else it is 0.
  const kept = wideAngle ?? (angle % 180 === 0 ? 90 : 0);
  return quarter(kept - angle) === 270 ? 270 : 90;
}

/** The angle to remember for `turnFor`: the one now if the window and the screen are both wide, else the one before. */
export function rememberWide(held: Held, before: number | null): number | null {
  return held.angle !== null && held.width >= held.height && held.screenWide ? quarter(held.angle) : before;
}

export interface Size {
  width: number;
  height: number;
}

/** The page's own size inside a window. */
export function pageSizeIn(turn: Turn, win: Size): Size {
  return turn === 0 ? { width: win.width, height: win.height } : { width: win.height, height: win.width };
}

/** A glass place as a page place. */
export function toPage(turn: Turn, win: Size, x: number, y: number): { x: number; y: number } {
  if (turn === 90) return { x: y, y: win.width - x };
  if (turn === 270) return { x: win.height - y, y: x };
  return { x, y };
}

export interface PageRect extends Size {
  x: number;
  y: number;
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** A rectangle on the glass (getBoundingClientRect) as the page counts it. */
export function rectToPage(turn: Turn, win: Size, r: { left: number; top: number; width: number; height: number }): PageRect {
  const a = toPage(turn, win, r.left, r.top);
  const b = toPage(turn, win, r.left + r.width, r.top + r.height);
  const left = Math.min(a.x, b.x);
  const top = Math.min(a.y, b.y);
  const right = Math.max(a.x, b.x);
  const bottom = Math.max(a.y, b.y);
  return { x: left, y: top, left, top, right, bottom, width: right - left, height: bottom - top };
}
