/**
 * Cotton-puff prints on a cloud deck (PANT-2656, plan
 * docs/plan/cloud-meadow-sky-archipelago.md §3.4). A print is a small cream
 * puff that swells and fades where a foot or a landing touched the cloud.
 * Only places with `fx: { prints: 'cloud' }` stamp them, and only under the guide.
 */

import type { QualityTier } from './quality';

/** The baked puff texture (design px), pointing along +x like the snow prints. */
export const CLOUD_PRINT_TEX = { key: 'fx.print.cloud', width: 28, height: 16 } as const;

/** Cream, a touch warmer than the deck so it reads on it. */
export const CLOUD_PRINT_COLOR = 0xfff6e6;
export const CLOUD_PRINT_ALPHA = 0.85;

/** A print grows to this, and a landing puff starts this much bigger than a step. */
export const CLOUD_PRINT_SWELL = 1.3;
export const CLOUD_LANDING_SCALE = 1.8;

export const CLOUD_PRINT_TIERS: Readonly<Record<QualityTier, { readonly pool: number; readonly fadeMs: number }>> = {
  rich: { pool: 20, fadeMs: 1600 },
  lite: { pool: 10, fadeMs: 900 },
};

/**
 * Most puffs a second: one walker (the guide) planting at the fastest walk rate (Pip, 3.15
 * strides/s → 6.3 plants/s). Landings never come with steps (the guide is in the air), and the
 * quickest arc (0.8 s) lands far slower than a walk plants, so the walk rate bounds both.
 */
export const CLOUD_PRINT_RATE = 2 * 3.15;

/** The landing "fwump": soft, low, hero only, never in calm (plan §3.4). */
export const CLOUD_LANDING_TONE = [{ freq: 160, to: 120, ms: 120, wave: 'sine' as const, vol: 0.1 }];

/** The guide's shadow on the deck, sky blue (plan §1.3 and §3.3). */
export const SKY_SHADOW = { color: 0xa9c9ee, width: 120, height: 34 } as const;
