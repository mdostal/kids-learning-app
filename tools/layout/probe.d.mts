/** Types for tools/layout/probe.mjs (used by tests/e2e/layout.spec.ts). */
export interface LayoutBox {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface LayoutFinding {
  /** off-centre, row-off-centre, uneven-gaps, text-overflow, text-clipped, text-overlap, off-screen, under-chrome, hit-overlap, panel-overlap, or dom-*. */
  kind: string;
  where: 'canvas' | 'dom';
  scene: string;
  about: string[];
  note: string;
  /** About the home map's own art (reported for the founder, not a fault to fix here). */
  home: boolean;
  /** Kept as information, not a fault (a box that scrolls). */
  info?: boolean;
  /** Page px, for a crop. */
  boxes: LayoutBox[];
}
export interface LayoutMeasure {
  findings: LayoutFinding[];
  counts: Record<string, number | string>;
  canvas: (LayoutBox & { scale: number }) | null;
}
/** Install the layout probe (after tools/taps/probe.mjs's): sets `window.__layoutProbe.measure(opts)`. Hand it to `addInitScript`. */
export function installLayoutProbe(): void;
