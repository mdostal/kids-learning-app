export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The box a picture fills when its feet are at `at`: `feet` is how far down
 * the picture the feet are (0.92 for the guide).
 */
export function standingBox(at: Point, body: { width: number; height: number; feet: number }): Rect {
  return { x: at.x - body.width / 2, y: at.y - body.height * body.feet, width: body.width, height: body.height };
}

/** Whether a point is inside a box, or within `slack` px of it (a finger is not a pin). */
export function covers(box: Rect, p: Point, slack = 0): boolean {
  return p.x > box.x - slack && p.x < box.x + box.width + slack && p.y > box.y - slack && p.y < box.y + box.height + slack;
}

/** Keep a tap target inside the walkable area. */
export function clampToArea(p: Point, area: Rect): Point {
  return {
    x: Math.min(Math.max(p.x, area.x), area.x + area.width),
    y: Math.min(Math.max(p.y, area.y), area.y + area.height),
  };
}

/**
 * Move `from` toward `to` at `speed` px/s for `dtMs` milliseconds.
 * Never overshoots; `arrived` is true once the target is reached.
 */
export function stepToward(from: Point, to: Point, speed: number, dtMs: number): { pos: Point; arrived: boolean } {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const step = (speed * dtMs) / 1000;
  if (dist <= step || dist === 0) return { pos: { x: to.x, y: to.y }, arrived: true };
  return { pos: { x: from.x + (dx / dist) * step, y: from.y + (dy / dist) * step }, arrived: false };
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}
