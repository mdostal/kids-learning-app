/**
 * Adaptive Quality Tier for the Hybrid Layered 2.5D Isometric + On-Demand 3D architecture.
 *
 * Keeps older / low-RAM tablets on a fast, rock-solid 2.5D baseline (`lite`) while
 * letting modern iPads, phones, and desktops enjoy high-resolution tiles, foreground
 * depth-sorted 3D snowy trees, warm lantern snow pools, and the pre-rendered 3D
 * cinematic village fly-ins (`rich`).
 */

export type QualityPreference = 'auto' | 'lite' | 'rich';
export type QualityTier = 'lite' | 'rich';

export interface DeviceFacts {
  /** `navigator.deviceMemory` in GB when reported by the browser. */
  readonly deviceMemory?: number;
  /** `navigator.hardwareConcurrency` logical CPU threads when reported. */
  readonly hardwareConcurrency?: number;
  /** True when the user/OS requests reduced motion. */
  readonly reducedMotion?: boolean;
  /** True when the browser can create a WebGL context. */
  readonly hasWebGL?: boolean;
}

export interface QualityProfile {
  readonly tier: QualityTier;
  /** Allow 2x high-resolution painted map tiles when screen scale benefits. */
  readonly largeTiles: boolean;
  /** Render y-sorted 3D foreground snowy spruce & fir trees around the village. */
  readonly foregroundTrees: boolean;
  /** Render breathing golden lantern snow pools & warm cabin doorway light pools. */
  readonly warmLightPools: boolean;
  /** Play the pre-rendered arrival clip (tools/arrival/) instead of the Lite layers. */
  readonly cinematic3d: boolean;
  /** Relative density multiplier for falling winter snow particles. */
  readonly snowScale: number;
  /** Twilight dusk (PANT-2651): `full` adds flickering windows, fireflies and stars; `flat` only static layers. */
  readonly twilightFx: 'full' | 'flat';
}

export const QUALITY_STORAGE_KEY = 'kla.quality.v1';

export function parseQualityPreference(raw: string | null | undefined): QualityPreference | null {
  if (raw === 'auto' || raw === 'lite' || raw === 'rich') return raw;
  return null;
}

/** Read the saved or URL-overridden quality preference (`?quality=lite|rich|auto`). */
export function readQualityPreference(search = ''): QualityPreference {
  const fromQuery = parseQualityPreference(new URLSearchParams(search).get('quality'));
  if (fromQuery) return fromQuery;
  try {
    const saved = parseQualityPreference(localStorage.getItem(QUALITY_STORAGE_KEY));
    if (saved) return saved;
  } catch {
    // Storage unavailable in private contexts.
  }
  return 'auto';
}

export function saveQualityPreference(pref: QualityPreference): void {
  try {
    localStorage.setItem(QUALITY_STORAGE_KEY, pref);
  } catch {
    // Ignore storage quota / privacy errors.
  }
}

/** Resolve `'auto' | 'lite' | 'rich'` into an effective runtime tier for this device. */
export function resolveQualityTier(pref: QualityPreference, facts: DeviceFacts = {}): QualityTier {
  if (pref === 'lite' || pref === 'rich') return pref;
  if (facts.reducedMotion) return 'lite';
  if (facts.hasWebGL === false) return 'lite';
  if (facts.deviceMemory !== undefined && facts.deviceMemory < 4) return 'lite';
  if (facts.hardwareConcurrency !== undefined && facts.hardwareConcurrency <= 2) return 'lite';
  return 'rich';
}

/** The tier this device plays at, read the same way by the home map and every painted place. */
export function currentQualityTier(search = typeof location === 'undefined' ? '' : location.search): QualityTier {
  return resolveQualityTier(readQualityPreference(search), detectDeviceFacts());
}

export function qualityProfile(tier: QualityTier): QualityProfile {
  if (tier === 'lite') {
    return {
      tier: 'lite',
      largeTiles: false,
      foregroundTrees: false,
      warmLightPools: false,
      cinematic3d: false,
      snowScale: 0.35,
      twilightFx: 'flat',
    };
  }
  return {
    tier: 'rich',
    largeTiles: true,
    foregroundTrees: true,
    warmLightPools: true,
    cinematic3d: true,
    snowScale: 1,
    twilightFx: 'full',
  };
}

let cachedHasWebGL: boolean | null = null;

/** Detect current browser capabilities safely (works in jsdom and real browsers). */
export function detectDeviceFacts(): DeviceFacts {
  if (typeof window === 'undefined') return { hasWebGL: false };
  const nav = navigator as Navigator & { deviceMemory?: number };
  const reducedMotion =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false;
  if (cachedHasWebGL === null) {
    try {
      const canvas = document.createElement('canvas');
      const gl = (canvas.getContext('webgl2') || canvas.getContext('webgl')) as WebGLRenderingContext | null;
      cachedHasWebGL = !!gl;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch {
      cachedHasWebGL = false;
    }
  }
  return {
    deviceMemory: nav.deviceMemory,
    hardwareConcurrency: nav.hardwareConcurrency,
    reducedMotion,
    hasWebGL: cachedHasWebGL,
  };
}
