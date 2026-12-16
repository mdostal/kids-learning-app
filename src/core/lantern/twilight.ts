/**
 * Bedtime twilight on the home map (PANT-2650 plan §3, PANT-2651).
 *
 * A tap on the sun-and-moon bell drifts the home map into warm lantern dusk,
 * and another tap drifts it back. No shaders, no tints, no blend modes
 * (tests/unit/art.test.ts): dusk is two see-through screen-wide rectangles
 * (an indigo veil, then a little amber haze) with pre-baked amber glows on
 * top for the cottage windows and lamps, so Canvas and WebGL draw it the same.
 *
 * This module is pure (no Phaser): `TwilightDrift` says how far into dusk the
 * map is at a moment, and `twilightLook` turns that level into the alphas and
 * counts HomeScene applies. Dusk lasts for the session only and is never saved.
 */

/** A full drift from day to dusk (ms). Calm mode drifts slower. */
export const TWILIGHT_MS = 4000;
export const CALM_TWILIGHT_MS = 6000;

/** Dusk draws above every world object (depth = ground y), below skill labels (30 000), the top band and cards. */
export const DUSK_DEPTH = 29_000;

export const DUSK_COLORS = { veil: 0x2b2a5c, haze: 0xffb35c, glow: 0xffb35c } as const;

/** Full-dusk alphas of each layer. */
export const DUSK_PEAK = { veil: 0.38, haze: 0.08, windows: 0.85, poolsDay: 0.32, poolsDusk: 0.55 } as const;

/** How many ambient fireflies and stars Rich adds at dusk (Lite: none). */
export const DUSK_FIREFLIES = 12;
export const DUSK_STARS = 24;

/** The Firefly Lantern Walk opens once the map is at least this far into dusk. */
export const LANTERN_WALK_LEVEL = 0.8;

export type TwilightFx = 'full' | 'flat';

/** Sine ease in and out: 0 at 0, 1 at 1, slow at both ends. */
export function twilightEase(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 0.5 - 0.5 * Math.cos(Math.PI * c);
}

/**
 * The level of dusk over time, 0 (day) to 1 (full dusk). `toward` starts a
 * drift from wherever the level is now, so a tap mid-drift turns it around
 * smoothly. A part-way drift takes its share of the full time.
 */
export class TwilightDrift {
  private from = 0;
  private to = 0;
  private start = 0;
  private ms = 0;

  /** Where the drift is heading: 1 for dusk, 0 for day. */
  get target(): 0 | 1 {
    return this.to >= 0.5 ? 1 : 0;
  }

  /** The level at time `now` (ms). */
  at(now: number): number {
    if (this.ms <= 0) return this.to;
    const p = (now - this.start) / this.ms;
    if (p >= 1) return this.to;
    return this.from + (this.to - this.from) * twilightEase(p);
  }

  /** True while the level is still moving. */
  moving(now: number): boolean {
    return this.ms > 0 && now - this.start < this.ms;
  }

  /** Drift toward dusk (1) or day (0), starting now, over the full time `fullMs` scaled by the distance. */
  toward(target: 0 | 1, now: number, fullMs = TWILIGHT_MS): void {
    const level = this.at(now);
    this.from = level;
    this.to = target;
    this.start = now;
    this.ms = Math.abs(target - level) * fullMs;
  }

  /** Toggle: drift to whichever end it is not heading to now. Returns the new target. */
  flip(now: number, fullMs = TWILIGHT_MS): 0 | 1 {
    const next = this.target === 1 ? 0 : 1;
    this.toward(next, now, fullMs);
    return next;
  }
}

/** What the scene draws at a twilight level. Alphas are 0..1; `snow` multiplies snow density. */
export interface TwilightLook {
  veil: number;
  haze: number;
  windows: number;
  /** Doorstep pools' alpha, or 0 when the tier hides them (Lite). */
  pools: number;
  /** Ambient fireflies' alpha (0 on Lite). */
  fireflies: number;
  /** Stars' alpha (0 on Lite). */
  stars: number;
  snow: number;
  /** Rich flickers the window lights; Lite keeps them still (no tweens). */
  flicker: boolean;
}

/** The layer alphas for a level of dusk on a tier. */
export function twilightLook(level: number, fx: TwilightFx): TwilightLook {
  const l = Math.min(1, Math.max(0, level));
  const full = fx === 'full';
  // Fireflies and stars come out in the second half of the drift, as the sky darkens.
  const late = Math.max(0, (l - 0.5) * 2);
  return {
    veil: DUSK_PEAK.veil * l,
    haze: DUSK_PEAK.haze * l,
    windows: DUSK_PEAK.windows * l,
    pools: full ? DUSK_PEAK.poolsDay + (DUSK_PEAK.poolsDusk - DUSK_PEAK.poolsDay) * l : 0,
    fireflies: full ? late : 0,
    stars: full ? late : 0,
    snow: full ? 1 - 0.3 * l : 1,
    flicker: full && l > 0,
  };
}

/**
 * How many dusk display objects show at a look (the `duskObjects` test hook):
 * veil and haze, one glow per window, fireflies and stars on Rich, and the bell's moon face.
 */
export function duskObjects(look: TwilightLook, windows: number): number {
  if (look.veil <= 0) return 0;
  return 2 + (look.windows > 0 ? windows : 0) + (look.fireflies > 0 ? DUSK_FIREFLIES : 0) + (look.stars > 0 ? DUSK_STARS : 0) + 1;
}

/** The bell's chime: down to dusk (degrees 4, 2, 0) or up to day (0, 2, 4). */
export function dialDegrees(toward: 0 | 1): readonly number[] {
  return toward === 1 ? [4, 2, 0] : [0, 2, 4];
}
