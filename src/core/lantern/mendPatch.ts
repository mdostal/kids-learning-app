/**
 * What is left when a fallen apple or the fruit of a basket is picked (ow-12): the piece of the painting under it,
 * mended with clean paint from right beside it, and the fruit itself cut out of the painting.
 *
 * Pure pixel maths (no Phaser). HomeScene.mendTextures reads the pixels and shows the two pictures.
 */

import type { Pt } from './homeMap';

/** How a picked part is mended. Everything is in painting px from the part's own middle. */
export interface PickMend {
  /** The outline of each fruit that comes out, without its shadow. */
  fruit: readonly (readonly Pt[])[];
  /** Round everything that goes: the apple with its shadow, or the inside of the basket. */
  outline: readonly Pt[];
  /** The middle of the clean paint. Its size is the outline's own, or, given here, it is stretched to that (the wall inside a basket). */
  clean: Pt & { width?: number; height?: number };
}

/** RGBA pixels, row by row. */
type Rgba = Uint8ClampedArray;

/** How far a point is inside a closed outline (negative outside). */
function depthIn(x: number, y: number, outline: readonly Pt[]): number {
  let inside = false;
  let near = Infinity;
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[j]!;
    const b = outline[i]!;
    const [dx, dy] = [b.x - a.x, b.y - a.y];
    const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    near = Math.min(near, (x - a.x - t * dx) ** 2 + (y - a.y - t * dy) ** 2);
    if (a.y > y !== b.y > y && x < (dx * (y - a.y)) / dy + a.x) inside = !inside;
  }
  // Squared until here: this runs for every pixel and every edge, on a tap.
  return inside ? Math.sqrt(near) : -Math.sqrt(near);
}

/** How much of a pixel this deep in an outline is covered, where the edge is `soft` px wide: 0 to 1. */
const covers = (depth: number, soft: number): number => Math.min(1, Math.max(0, 0.5 + depth / soft));

/** Points along a closed outline, about `step` apart. */
function along(outline: readonly Pt[], step: number): Pt[] {
  return outline.flatMap((a, i) => {
    const b = outline[(i + 1) % outline.length]!;
    const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y) / step));
    return Array.from({ length: n }, (_, k) => ({ x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n }));
  });
}

/**
 * Mends a piece of the painting. `here` is the piece as painted and `clean` the clean paint, both `width` px wide,
 * `px` of them to one px of the painting; `outline` is in their px.
 *
 * `clean` becomes the patch to lay over the painting, soft at the outline. With `match` its colours are moved, all
 * round the outline, to those of the painting there and smoothly across it, so light and shade run on through the patch.
 * `here` becomes the fruit alone, cut out along `fruit`.
 */
export function mendPatch(here: Rgba, clean: Rgba, width: number, px: number, outline: readonly Pt[], fruit: readonly (readonly Pt[])[], match: boolean): void {
  const height = here.length / 4 / width;
  // How far the clean paint is from the painting at the outline, each the mean of a few px so the grain of the paint does not count.
  const edge = !match ? [] : along(outline, 6 * px).map((p) => {
    const off = [0, 0, 0];
    let n = 0;
    for (let y = Math.max(0, Math.round(p.y) - px); y <= Math.min(height - 1, Math.round(p.y) + px); y++) {
      for (let x = Math.max(0, Math.round(p.x) - px); x <= Math.min(width - 1, Math.round(p.x) + px); x++, n++) {
        for (let c = 0; c < 3; c++) off[c]! += here[(y * width + x) * 4 + c]! - clean[(y * width + x) * 4 + c]!;
      }
    }
    return { p, off: off.map((v) => v / Math.max(1, n)) };
  });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const cover = covers(depthIn(x + 0.5, y + 0.5, outline), match ? 2 * px : px);
      if (cover > 0 && match) {
        let all = 0;
        const move = [0, 0, 0];
        for (const { p, off } of edge) {
          const d = (x - p.x) ** 2 + (y - p.y) ** 2 + px * px;
          const w = 1 / (d * Math.sqrt(d));
          all += w;
          for (let c = 0; c < 3; c++) move[c]! += w * off[c]!;
        }
        for (let c = 0; c < 3; c++) clean[i + c] = clean[i + c]! + move[c]! / all;
      }
      clean[i + 3] = 255 * cover;
      here[i + 3] = 255 * covers(Math.max(...fruit.map((f) => depthIn(x + 0.5, y + 0.5, f))), px);
    }
  }
}
