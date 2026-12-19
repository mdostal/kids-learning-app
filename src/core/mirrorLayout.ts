/**
 * Where the page's accessible mirrors go (ui-redo slice 5, .pHive/epics/ui-redo).
 *
 * Every canvas control a child can tap gets a real `<button>` over it, so a
 * keyboard, a switch or a screen reader can reach it. The buttons live in one
 * layer the size of the game's design (GAME_WIDTH x GAME_HEIGHT) that is
 * moved and scaled onto the canvas with one CSS transform, so a resize or a
 * rotation moves every mirror at once and none drifts from what is drawn.
 * Inside that layer a mirror's box is in design px, the units the scenes and
 * src/core/layout.ts use.
 *
 * Plain TypeScript, no Phaser and no DOM: the sums here are unit tested
 * (tests/unit/mirrorLayout.test.ts); src/ui/a11yMirrors.ts does the DOM.
 */
import type { Box } from './layout';
import { GAME_HEIGHT, GAME_WIDTH, MIN_TOUCH_TARGET } from './layout';

/** A rectangle given by its corner and size (a canvas's `getBoundingClientRect()`, a hit area). */
export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The CSS transform that lays the design-size layer over the canvas: `translate(left, top) scale(scale)`. */
export interface LayerTransform {
  left: number;
  top: number;
  scale: number;
}

/**
 * Lay the design-size layer over the canvas as the page shows it. Phaser's FIT
 * keeps the aspect, so one scale fits both ways; a canvas not drawn yet (no
 * size) gets scale 1 at its corner, never 0 or NaN.
 */
export function layerTransform(canvas: Rect, design = { width: GAME_WIDTH, height: GAME_HEIGHT }): LayerTransform {
  const scale = canvas.width > 0 && design.width > 0 ? canvas.width / design.width : 1;
  return { left: canvas.x, top: canvas.y, scale };
}

/** The CSS for a layer transform. Rounded so a tiny change in a fraction doesn't rewrite the style every frame. */
export function transformCss(t: LayerTransform): string {
  const r = (n: number, p = 100) => Math.round(n * p) / p;
  return `translate(${r(t.left)}px, ${r(t.top)}px) scale(${r(t.scale, 10000)})`;
}

/** A 2D affine matrix as Phaser's TransformMatrix holds it: x' = a*x + c*y + tx, y' = b*x + d*y + ty. */
export interface Affine {
  a: number;
  b: number;
  c: number;
  d: number;
  tx: number;
  ty: number;
}

/** The box (axis-aligned) that a local rectangle covers once `m` moves, turns and scales it. */
export function transformBox(m: Affine, r: Rect): Box {
  const corners = [
    [r.x, r.y],
    [r.x + r.width, r.y],
    [r.x, r.y + r.height],
    [r.x + r.width, r.y + r.height],
  ].map(([x, y]) => ({ x: m.a * x + m.c * y + m.tx, y: m.b * x + m.d * y + m.ty }));
  const xs = corners.map((p) => p.x);
  const ys = corners.map((p) => p.y);
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
}

/**
 * The parts of a Phaser camera that place a thing on screen, in design px
 * (src/scenes/hiDpi.ts keeps a camera's sums in design px and only scales the
 * finished matrix). `zoom` is the scene's own zoom (1 for every interface scene).
 */
export interface CameraView {
  x: number;
  y: number;
  width: number;
  height: number;
  scrollX: number;
  scrollY: number;
  zoom: number;
  originX: number;
  originY: number;
}

/** Where a world point shows on screen through `cam`, for a thing with this scroll factor (0: fixed to the screen). */
export function toScreen(cam: CameraView, p: { x: number; y: number }, scrollFactor = 1): { x: number; y: number } {
  const midX = cam.width * cam.originX;
  const midY = cam.height * cam.originY;
  return {
    x: cam.x + midX + (p.x - cam.scrollX * scrollFactor - midX) * cam.zoom,
    y: cam.y + midY + (p.y - cam.scrollY * scrollFactor - midY) * cam.zoom,
  };
}

/** A world box on screen through `cam` (`toScreen` on two corners: the camera never turns). */
export function boxToScreen(cam: CameraView, b: Box, scrollFactor = 1): Box {
  const a = toScreen(cam, { x: b.left, y: b.top }, scrollFactor);
  const z = toScreen(cam, { x: b.right, y: b.bottom }, scrollFactor);
  return { left: Math.min(a.x, z.x), top: Math.min(a.y, z.y), right: Math.max(a.x, z.x), bottom: Math.max(a.y, z.y) };
}

/** Whether any of a box shows on the design screen (a mirror off screen is hidden, not reachable by Tab). */
export function onScreen(b: Box, w = GAME_WIDTH, h = GAME_HEIGHT): boolean {
  return b.right > 0 && b.bottom > 0 && b.left < w && b.top < h && b.right > b.left && b.bottom > b.top;
}

/** Whether a mirror's box is a big enough target for a child's finger (README: at least 64 px both ways). */
export function bigEnough(b: Box, min = MIN_TOUCH_TARGET): boolean {
  // Half a pixel of slack: a 64 px hit area scaled through a matrix can come out at 63.9999.
  return b.right - b.left >= min - 0.5 && b.bottom - b.top >= min - 0.5;
}

/**
 * Focus order. Mirrors go in the page in this order (then in the order they
 * were made), so Tab walks the screen the way a child's eye does: the child's
 * top bar buttons, then what is open (a sheet's tabs before its stickers, a
 * pin before its card), then the "back to play" chevron, then the grown-ups'
 * corner last, out of the child's way.
 */
export const FOCUS = {
  /** A screen that covers everything (who is playing?). */
  modal: 50,
  hudKid: 100,
  /** The home map's own controls: the guide switcher, today's path. */
  home: 200,
  /** An open sheet or panel: the book, the map, a game's top bar. */
  sheet: 300,
  sheetBody: 320,
  sheetTray: 340,
  /** The "back to play" chevron and a game's close button. */
  back: 900,
  hudGrownUp: 950,
} as const;

/** Sort key for a mirror: its focus group, then the order it was made in. */
export function focusCompare(a: { order: number; seq: number }, b: { order: number; seq: number }): number {
  return a.order - b.order || a.seq - b.seq;
}

/**
 * The words a mirror says, cleaned up for a screen reader: a spoken line's
 * text without its closing full stop ("The meadow." reads "The meadow"), no
 * doubled spaces, and never empty (an empty name is what the a11y check fails on).
 */
export function mirrorName(text: string, fallback = 'Button'): string {
  const t = text.replace(/\s+/g, ' ').trim().replace(/[.!]+$/, '').trim();
  return t || fallback;
}
