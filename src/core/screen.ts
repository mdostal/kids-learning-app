/**
 * How many canvas pixels the game draws per design pixel (PANT-2076).
 *
 * The game is laid out in 1180 x 820 design px (layout.ts), and the browser stretches the canvas
 * to fill the screen. A canvas of only 1180 x 820 pixels is upscaled about 2.2 times on a tablet,
 * so everything looked soft. The canvas is drawn this many times bigger in each direction instead,
 * and every camera zooms by the same factor (scenes/hiDpi.ts), so scenes still work in design px.
 */

/** The most canvas pixels per design pixel: 2 already matches a tablet, and more costs GPU memory and frame rate. */
export const MAX_DPR = 2;

/**
 * The device's pixel ratio, capped at MAX_DPR, never below 1 and rounded down to a quarter (so
 * the canvas, design size times this, is whole pixels). `?dpr=1` in the address draws at
 * design size again (as before PANT-2076), for comparing or for a tablet that runs slow.
 */
export function pickDpr(search: string, deviceRatio: number | undefined): number {
  const asked = Number(new URLSearchParams(search).get('dpr') ?? NaN);
  const ratio = Number.isFinite(asked) && asked > 0 ? asked : deviceRatio;
  if (typeof ratio !== 'number' || !Number.isFinite(ratio) || ratio <= 1) return 1;
  return Math.floor(Math.min(MAX_DPR, ratio) * 4) / 4;
}
