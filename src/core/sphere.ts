/**
 * Shading for a round thing (an ornament) in the painted Lantern look
 * (docs/lantern/style-bible.md): no flat outline, a warm key light from the upper left,
 * a cool blue bounce underneath and a thin golden rim on the far side. Pure colour and
 * geometry, so the Phaser drawing stays a thin loop over it. Every tone is a palette
 * colour or a blend of two (docs/art/palette.json).
 */
import { Palette } from './palette';

/** Colour `a` blended toward `b` by `t` (0..1), per channel, as 0xrrggbb. */
export function mix(a: number, b: number, t: number): number {
  const k = Math.min(1, Math.max(0, t));
  let out = 0;
  for (const shift of [16, 8, 0]) {
    const ca = (a >> shift) & 0xff;
    const cb = (b >> shift) & 0xff;
    out |= Math.round(ca + (cb - ca) * k) << shift;
  }
  return out;
}

/** Perceived brightness of 0xrrggbb, 0..255. */
export function luma(c: number): number {
  return 0.299 * ((c >> 16) & 0xff) + 0.587 * ((c >> 8) & 0xff) + 0.114 * (c & 0xff);
}

/** The shadow side leans cool (blue night), never toward black or ink. */
export const SHADE = Palette.nightHigh;
/** The key light is warm (lantern glow). */
export const LIGHT = Palette.cream;
/** Cool bounce light from the snow under the ball. */
export const BOUNCE = Palette.skyHigh;
/** The thin warm rim on the far, lower-right edge. */
export const RIM = Palette.flame;

/** One disc of the fake radial gradient: offset and radius as fractions of the ball's radius. */
export interface SphereBand {
  dx: number;
  dy: number;
  r: number;
  color: number;
}

/**
 * Discs drawn largest first that together read as a lit sphere: the first is the whole
 * ball in its shadow tone, each next one smaller, lighter and nearer the upper-left light.
 * Every disc stays inside the ball.
 */
export function sphereBands(color: number, steps = 14): SphereBand[] {
  const dark = mix(color, SHADE, 0.42);
  const lit = mix(color, LIGHT, 0.32);
  return Array.from({ length: steps }, (_, i) => {
    const t = steps === 1 ? 0 : i / (steps - 1);
    const lift = t === 0 ? 0 : -0.34 * t;
    return { dx: lift, dy: lift, r: 1 - 0.8 * t, color: mix(dark, lit, Math.sqrt(t)) };
  });
}
