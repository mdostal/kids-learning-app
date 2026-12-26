/**
 * The startup arrival, as plain numbers and choices (docs/plan/arrival-clip-and-exit-moments.md §2–§4).
 *
 * Rich plays a pre-rendered clip that ends on the *landing frame*: the map at view zoom 1, centred on
 * painting point `ARRIVAL.landing`. Lite zooms 4 WebP layers in with parallax and ends on the same
 * frame. Both then pan the camera to the child's saved spot along a short Catmull-Rom curve. The
 * scene code (src/scenes/lantern/villageFlyIn.ts) draws it; everything here is pure and unit-tested.
 */
import type { QualityTier } from './quality';

export interface Pt {
  readonly x: number;
  readonly y: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

const DIR = 'assets/lantern/arrival/';

export const ARRIVAL = {
  /** Painting point the clip's last frame (and Lite's) is centred on: today's default hero point. */
  landing: { x: 765, y: 500 } as Pt,
  clip: `${DIR}lantern-hollow.mp4`,
  /** The landing frame; the `<video>` poster, so a clip that never starts still shows the right picture. */
  poster: `${DIR}landing.webp`,
  /** The clip counts as stuck when it has not moved this long after `play()` (iOS Low Power Mode). */
  stallMs: 300,
  /** A clip that starts but never ends (stalls partway) is cut to the map after this long. */
  clipMaxMs: 3500,
  /** Opacity fade of the clip over the live canvas at the match-cut. */
  cutMs: 150,
  /** Pan from the landing frame to the saved spot. */
  panMs: 400,
  /** The pan's middle point is lifted toward the top of the screen by this share of the view height. */
  panLift: 0.06,
  /** No pan when the saved spot is this close (world px) to the landing centre. */
  panSkipPx: 24,
  /** First tap plays the arrival this much faster; a second tap jumps to the cut. */
  fastForward: 2.5,
  /** The clip holds its last 0.25 s still on the landing pose; a jump to the cut lands there. */
  holdS: 0.25,
  liteMs: 900,
  /** The bokeh layer fades out over the last part of the Lite zoom. */
  liteBokehFadeMs: 300,
  /** Each Lite layer also slides this far (times its depth `k`) up into place. */
  liteShiftPx: 40,
  /** Reduced motion: a fade in on the landing frame, then a cut to the saved spot. */
  reducedFadeMs: 200,
  /** Plain: the map fades in from white on the landing frame, then the camera glides to the saved spot. */
  plainFadeMs: 450,
} as const;

/** Lite layers, back to front. `k` is how much nearer than the village plane each one sits. */
export const LITE_LAYERS: readonly { readonly key: string; readonly file: string; readonly k: number }[] = [
  { key: 'arrival-sky', file: `${DIR}lite-1-sky.webp`, k: 0.06 },
  { key: 'arrival-pines', file: `${DIR}lite-2-pines.webp`, k: 0.1 },
  { key: 'arrival-village', file: `${DIR}lite-3-village.webp`, k: 0.16 },
  { key: 'arrival-bokeh', file: `${DIR}lite-4-bokeh.webp`, k: 0.34 },
];

/**
 * The film and the Lite zoom are switched off (founder, 2026-12-25, on the tablet app: "the old crappy
 * 3D zoom in for the main map ... needs to be cleaned up"; and earlier: the fly-in should use real 3D,
 * not a twist of the flat painting). Until the real 3D fly-in lands (the New Year version), the game
 * opens `plain`: the map fades in and the camera glides to the guide. `?arrival=film` plays the film
 * (or the Lite zoom on a Lite device) for a look, and for the tests that keep it working.
 */
export const ARRIVAL_FILM = false;

export function filmAsked(search: string): boolean {
  return new URLSearchParams(search).get('arrival') === 'film';
}

/** `3d` the clip; `lite` the layered zoom; `plain` a fade in and a glide; `reduced` a fade and a cut. `lite-fallback` is Lite after a stuck clip. */
export type ArrivalPath = '3d' | 'lite' | 'plain' | 'reduced';
export type ArrivalState = ArrivalPath | 'lite-fallback' | 'done';

export function arrivalPath(tier: QualityTier, reducedMotion: boolean, film: boolean = ARRIVAL_FILM): ArrivalPath {
  if (reducedMotion) return 'reduced';
  if (!film) return 'plain';
  return tier === 'rich' ? '3d' : 'lite';
}

/**
 * `?arrival=landing`: the home map alone (tiles and backdrop: no characters, signs, snow or UI),
 * held still on the landing frame at view zoom 1, so tools/arrival can capture `landing.webp`.
 */
export function landingCapture(search: string): boolean {
  return new URLSearchParams(search).get('arrival') === 'landing';
}

/** What a tap during the arrival does: the first speeds it up, any later one jumps to the cut. */
export function tapAction(tapsSoFar: number): 'speed' | 'cut' {
  return tapsSoFar === 0 ? 'speed' : 'cut';
}

/** What the clip reports between `play()` and its first frame. */
export interface ClipProbe {
  /** Milliseconds since `play()` was called. */
  readonly sinceMs: number;
  /** The video's `currentTime` in seconds. */
  readonly currentTime: number;
  readonly playRejected?: boolean;
  readonly errored?: boolean;
  /** `stalled` fired before the first frame. */
  readonly stalledEarly?: boolean;
}

/** True when the clip cannot play and the Lite path should take over (plan §3.4). */
export function clipStuck(p: ClipProbe): boolean {
  if (p.playRejected || p.errored || p.stalledEarly) return true;
  return p.sinceMs >= ARRIVAL.stallMs && p.currentTime <= 0;
}

/**
 * The camera centre that shows `pt` as close to the middle as the world allows: the same clamp
 * Phaser's camera bounds apply to normal follow. `view` is the world-space size of the view.
 */
export function clampCentre(pt: Pt, view: { readonly width: number; readonly height: number }, bounds: Rect): Pt {
  const clamp = (v: number, lo: number, size: number, span: number): number =>
    span <= size ? lo + span / 2 : Math.min(Math.max(v, lo + size / 2), lo + span - size / 2);
  return {
    x: clamp(pt.x, bounds.x, view.width, bounds.width),
    y: clamp(pt.y, bounds.y, view.height, bounds.height),
  };
}

/** `Sine.easeInOut`, as Phaser defines it. */
export function sineInOut(t: number): number {
  return -0.5 * (Math.cos(Math.PI * t) - 1);
}

/** `Cubic.easeOut`, as Phaser defines it. */
export function cubicOut(t: number): number {
  const u = t - 1;
  return u * u * u + 1;
}

function catmullRom(p0: number, p1: number, p2: number, p3: number, u: number): number {
  const u2 = u * u;
  const u3 = u2 * u;
  return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (3 * p1 - p0 - 3 * p2 + p3) * u3);
}

/**
 * The pan from the landing centre `from` to the saved-spot centre `to` (both already clamped), as
 * camera centres over eased time 0..1: a uniform Catmull-Rom through from, a middle point lifted
 * toward the top of the screen, and to. Null when `to` is close enough that no pan is needed.
 */
export function panPath(from: Pt, to: Pt, viewHeight: number, bounds: Rect, view: { readonly width: number; readonly height: number }): ((t: number) => Pt) | null {
  if (Math.hypot(to.x - from.x, to.y - from.y) < ARRIVAL.panSkipPx) return null;
  const mid = clampCentre({ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 - viewHeight * ARRIVAL.panLift }, view, bounds);
  const pts = [from, from, mid, to, to];
  return (t: number): Pt => {
    if (t <= 0) return from;
    if (t >= 1) return to;
    const e = sineInOut(t);
    const seg = e < 0.5 ? 0 : 1;
    const u = seg === 0 ? e * 2 : e * 2 - 1;
    const [a, b, c, d] = [pts[seg]!, pts[seg + 1]!, pts[seg + 2]!, pts[seg + 3]!];
    return clampCentre({ x: catmullRom(a.x, b.x, c.x, d.x, u), y: catmullRom(a.y, b.y, c.y, d.y, u) }, view, bounds);
  };
}

/** One Lite layer at progress `t` (0..1, before easing): its scale, its downward offset in px, its alpha. */
export function liteLayerAt(k: number, t: number, bokeh: boolean): { scale: number; dy: number; alpha: number } {
  const c = Math.min(Math.max(t, 0), 1);
  const left = 1 - cubicOut(c);
  const fadeFrom = 1 - ARRIVAL.liteBokehFadeMs / ARRIVAL.liteMs;
  const alpha = bokeh ? (c <= fadeFrom ? 1 : 1 - (c - fadeFrom) / (1 - fadeFrom)) : 1;
  return { scale: 1 + k * left, dy: k * ARRIVAL.liteShiftPx * left, alpha };
}
