/**
 * Canopy peek-a-boo fade (PANT-2632, plan §4 in docs/plan/grounded-walk-footprints-occlusion-sled.md).
 * Pure, so it can be unit tested; HomeScene applies the alpha and the rustle.
 */
import { TREE_ZONES, type DevTreeKind } from './devMapEditor';
import { PLUSH_CELL } from './plushSprites';

/** Canopy alpha while a plushie is behind it (both tiers). */
export const CANOPY_ALPHA = 0.35;
/** Fade time constants (s): quick to fade so the plushie never vanishes, slower to come back. */
export const CANOPY_FADE_IN_TAU = 0.09;
export const CANOPY_FADE_OUT_TAU = 0.16;
/** The fade only clears once the body box is this far (px) outside the canopy, which stops edge flicker. */
export const CANOPY_HYSTERESIS_PX = 12;
/** A plushie is behind a tree once its feet are this far (px) above the tree's foot. */
export const BEHIND_MARGIN_PX = 4;
/** Rustle once per entry, at most once per tree in this many seconds. */
export const RUSTLE_COOLDOWN_S = 1.2;

export interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** A tree on screen: its foot and display size. */
export interface CanopyTree {
  readonly kind: DevTreeKind;
  readonly footX: number;
  readonly footY: number;
  readonly w: number;
  readonly h: number;
}

/** Write the canopy box of `tree` into `out` (no allocation), grown by `pad` px each side. */
export function canopyBox(tree: CanopyTree, pad: number, out: Box): Box {
  const z = TREE_ZONES[tree.kind].canopy;
  out.left = tree.footX - z.halfW * tree.w - pad;
  out.right = tree.footX + z.halfW * tree.w + pad;
  out.top = tree.footY - z.upMax * tree.h - pad;
  out.bottom = tree.footY - z.upMin * tree.h + pad;
  return out;
}

/** Write a plushie's body box into `out`: [x ± 0.3 × bodyW, y − bodyH … y] at display scale `scale`. */
export function bodyBox(x: number, y: number, scale: number, out: Box): Box {
  const halfW = 0.3 * PLUSH_CELL.width * PLUSH_CELL.artScale * scale;
  out.left = x - halfW;
  out.right = x + halfW;
  out.top = y - PLUSH_CELL.footY * PLUSH_CELL.artScale * scale;
  out.bottom = y;
  return out;
}

export function overlaps(a: Box, b: Box): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

const canopy: Box = { left: 0, right: 0, top: 0, bottom: 0 };
const body: Box = { left: 0, right: 0, top: 0, bottom: 0 };

/**
 * True when a plushie standing at (x, y) with display scale `scale` is behind `tree` and its body
 * overlaps the canopy. While the canopy is already faded the zone is grown by the hysteresis.
 */
export function hidesBehind(tree: CanopyTree, x: number, y: number, scale: number, faded: boolean): boolean {
  if (y >= tree.footY - BEHIND_MARGIN_PX) return false;
  return overlaps(bodyBox(x, y, scale, body), canopyBox(tree, faded ? CANOPY_HYSTERESIS_PX : 0, canopy));
}

/** Ease the canopy alpha toward its target over dt seconds. */
export function stepCanopyAlpha(alpha: number, faded: boolean, dt: number): number {
  const target = faded ? CANOPY_ALPHA : 1;
  const tau = faded ? CANOPY_FADE_IN_TAU : CANOPY_FADE_OUT_TAU;
  const next = alpha + (target - alpha) * (1 - Math.exp(-dt / tau));
  return Math.abs(next - target) < 0.002 ? target : next;
}
