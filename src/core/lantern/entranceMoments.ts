/**
 * Unique 3D doorway entrance moments (PANT-2818).
 *
 * Entering any core village doorway plays a short (< 850 ms), tap-skippable
 * 3D threshold beat using the Nano Banana 3 doorway atlas
 * (`props/door-thresholds.webp`, 3x3 grid of 320x320 frames):
 *   - Rich: tactile 3D doorway threshold blooms smoothly forward with warm
 *     interior glow and themed particles (snow, clouds, leaves, sparks).
 *   - Lite: crisp doorway threshold with half particles.
 *   - Reduced (Calm mode or prefers-reduced-motion): gentle 260 ms warm
 *     static threshold crossfade with zero particles or scale motion.
 *
 * Pure data and maths only (zero Phaser) so every timing and visual curve is
 * deterministic and unit-tested.
 */

export const DOOR_THRESHOLD_ATLAS = 'lantern.props.door-thresholds';
export const DOOR_THRESHOLD_FILE = 'props/door-thresholds.webp';
export const DOOR_THRESHOLD_CELL = 320;

/** No entrance moment may run longer than this (ms). */
export const ENTRANCE_MOMENT_MAX_MS = 850;
/** Reduced-motion / Calm mode duration (ms). */
export const ENTRANCE_REDUCED_MS = 260;

export type EntranceVariant = 'rich' | 'lite' | 'reduced';

export type EntranceId =
  | 'letters'
  | 'house'
  | 'writing'
  | 'numbers'
  | 'calm'
  | 'woods'
  | 'christmas'
  | 'hanukkah'
  | 'kwanzaa';

export interface EntranceSpec {
  readonly id: EntranceId;
  /** Frame index (0..8) in `props/door-thresholds.webp`. */
  readonly frame: number;
  /** Warm doorway interior light colour. */
  readonly glowColor: number;
  /** Soft cream/gold/sky veil colour transitioning into the painted room. */
  readonly veilColor: number;
  /** Three themed particle colours (drawn directly, never tinted). */
  readonly particleColors: readonly [number, number, number];
  /** Full entrance duration (ms), strictly <= 850 ms. */
  readonly durationMs: number;
  /** Particle count on Rich tier (Lite uses half, Reduced uses 0). */
  readonly particles: number;
  /** Vertical drift direction: -1 rises (clouds/sparks), +1 drifts down (snow/leaves). */
  readonly driftDir: -1 | 1;
}

export const ENTRANCE_SPECS: Readonly<Record<EntranceId, EntranceSpec>> = {
  letters: {
    id: 'letters',
    frame: 0,
    glowColor: 0xffe094,
    veilColor: 0xfff6e0,
    particleColors: [0xffd86b, 0xfff3c4, 0xf7b955],
    durationMs: 680,
    particles: 10,
    driftDir: -1,
  },
  house: {
    id: 'house',
    frame: 1,
    glowColor: 0xffd59e,
    veilColor: 0xfff3e4,
    particleColors: [0xe05d52, 0xffd88a, 0xf8e7cc],
    durationMs: 680,
    particles: 10,
    driftDir: -1,
  },
  writing: {
    id: 'writing',
    frame: 2,
    glowColor: 0xffe3a3,
    veilColor: 0xfff7e6,
    particleColors: [0xf7a4b8, 0x9bd7f2, 0xffe07d],
    durationMs: 660,
    particles: 10,
    driftDir: -1,
  },
  numbers: {
    id: 'numbers',
    frame: 3,
    glowColor: 0xffe2a8,
    veilColor: 0xf4f9fc,
    particleColors: [0x9ed6ee, 0xfff3d4, 0xf4a68e],
    durationMs: 680,
    particles: 10,
    driftDir: -1,
  },
  calm: {
    id: 'calm',
    frame: 4,
    glowColor: 0xfff0c8,
    veilColor: 0xfff8ec,
    particleColors: [0xffffff, 0xffdf80, 0xd8c8f2],
    durationMs: 720,
    particles: 10,
    driftDir: -1,
  },
  woods: {
    id: 'woods',
    frame: 5,
    glowColor: 0xffd98a,
    veilColor: 0xf9f3e3,
    particleColors: [0xe68b3c, 0xf5c451, 0x93b85b],
    durationMs: 700,
    particles: 10,
    driftDir: 1,
  },
  christmas: {
    id: 'christmas',
    frame: 6,
    glowColor: 0xffd788,
    veilColor: 0xfff7eb,
    particleColors: [0xffffff, 0xffe082, 0xe05252],
    durationMs: 700,
    particles: 12,
    driftDir: 1,
  },
  hanukkah: {
    id: 'hanukkah',
    frame: 7,
    glowColor: 0xffe19c,
    veilColor: 0xf2f6ff,
    particleColors: [0x6ca2f5, 0xffe082, 0xffffff],
    durationMs: 700,
    particles: 10,
    driftDir: -1,
  },
  kwanzaa: {
    id: 'kwanzaa',
    frame: 8,
    glowColor: 0xffcf7a,
    veilColor: 0xfff4e2,
    particleColors: [0xd9473f, 0x3f8f5a, 0xffcf5c],
    durationMs: 700,
    particles: 10,
    driftDir: -1,
  },
};

export const ENTRANCE_PARTICLE_POOL = Math.max(...Object.values(ENTRANCE_SPECS).map((s) => s.particles));

/** Map any painted place id or world id to its doorway entrance id. */
const PLACE_TO_ENTRANCE: Readonly<Record<string, EntranceId>> = {
  letters: 'letters',
  'reading-cabin': 'letters',
  'sprout-patch-shed': 'letters',
  'block-bridge-playroom': 'letters',
  'picture-pond-clearing': 'letters',
  'word-tree-library': 'letters',
  house: 'house',
  'dress-up-house': 'house',
  writing: 'writing',
  'big-letters-cabin': 'writing',
  'little-letters-garden-room': 'writing',
  'loop-lane-attic': 'writing',
  'paper-porch': 'writing',
  numbers: 'numbers',
  'tide-pools-hut': 'numbers',
  'hop-dock': 'numbers',
  'number-pier': 'numbers',
  'shape-shop': 'numbers',
  calm: 'calm',
  'cloud-meadow-sky': 'calm',
  'music-pond': 'calm',
  woods: 'woods',
  'leafy-trail': 'woods',
  'firefly-glen': 'woods',
  christmas: 'christmas',
  'christmas-living-room': 'christmas',
  'gingerbread-lane': 'christmas',
  'snow-yard': 'christmas',
  hanukkah: 'hanukkah',
  'hanukkah-dining-room': 'hanukkah',
  'window-street': 'hanukkah',
  kwanzaa: 'kwanzaa',
  'kwanzaa-family-room': 'kwanzaa',
  'harvest-yard': 'kwanzaa',
};

export function entranceFor(placeId: string | undefined): EntranceSpec {
  const id: EntranceId = (placeId !== undefined && PLACE_TO_ENTRANCE[placeId]) || 'christmas';
  return ENTRANCE_SPECS[id];
}

export interface EntrancePlan {
  readonly id: EntranceId;
  readonly variant: EntranceVariant;
  readonly spec: EntranceSpec;
  readonly durationMs: number;
  readonly particles: number;
}

export function planEntranceMoment(placeId: string | undefined, variant: EntranceVariant): EntrancePlan {
  const spec = entranceFor(placeId);
  if (variant === 'reduced') {
    return { id: spec.id, variant, spec, durationMs: ENTRANCE_REDUCED_MS, particles: 0 };
  }
  return {
    id: spec.id,
    variant,
    spec,
    durationMs: spec.durationMs,
    particles: variant === 'rich' ? spec.particles : Math.ceil(spec.particles / 2),
  };
}

export interface EntranceParticle {
  visible: boolean;
  x: number;
  y: number;
  size: number;
  alpha: number;
  colorIndex: number;
}

export interface EntranceFrame {
  /** Backdrop scrim behind the doorway (0..0.42). */
  scrim: number;
  /** Doorway sprite scale relative to base display size. */
  doorScale: number;
  /** Doorway sprite opacity (0..1). */
  doorAlpha: number;
  /** Warm interior doorway light pool scale & opacity. */
  glowScale: number;
  glowAlpha: number;
  /** Warm transition veil fading smoothly into the room over the final 35%. */
  veilAlpha: number;
  particles: EntranceParticle[];
}

export function newEntranceFrame(): EntranceFrame {
  return {
    scrim: 0,
    doorScale: 1,
    doorAlpha: 0,
    glowScale: 1,
    glowAlpha: 0,
    veilAlpha: 0,
    particles: Array.from({ length: ENTRANCE_PARTICLE_POOL }, () => ({
      visible: false,
      x: 0,
      y: 0,
      size: 0,
      alpha: 0,
      colorIndex: 0,
    })),
  };
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOutCubic = (u: number): number => {
  const t = clamp01(u) - 1;
  return t * t * t + 1;
};
const easeInQuad = (u: number): number => {
  const t = clamp01(u);
  return t * t;
};
const hash = (i: number, salt: number): number => {
  const s = Math.sin((i + 1) * 19.31 + salt * 73.17) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * Evaluate the doorway entrance animation at `t` ms (0..plan.durationMs),
 * writing directly into `out` with zero allocations.
 */
export function entranceFrame(plan: EntrancePlan, t: number, out: EntranceFrame = newEntranceFrame()): EntranceFrame {
  const u = clamp01(t / Math.max(1, plan.durationMs));
  for (const p of out.particles) p.visible = false;

  if (plan.variant === 'reduced') {
    // Gentle static doorway threshold + warm crossfade, zero scale zoom or particles.
    out.scrim = 0.25 * clamp01(u / 0.35);
    out.doorScale = 1;
    out.doorAlpha = u < 0.3 ? u / 0.3 : 1;
    out.glowScale = 1;
    out.glowAlpha = 0.65 * clamp01(u / 0.4);
    out.veilAlpha = easeInQuad((u - 0.35) / 0.65);
    return out;
  }

  // Smooth step-through choreography:
  // 0.00..0.28: 3D doorway appears smoothly & warm interior light blooms
  // 0.28..0.72: doorway gently leans closer (0.86 -> 1.18) as guide steps across threshold
  // 0.62..1.00: warm sunlit/hearth veil fills the opening and hands cleanly to WorldScene
  const appear = easeOutCubic(u / 0.28);
  const stepIn = easeOutCubic(u);
  out.scrim = 0.38 * appear;
  out.doorScale = 0.86 + 0.34 * stepIn;
  out.doorAlpha = appear;
  out.glowScale = 0.85 + 0.65 * easeInQuad(u);
  out.glowAlpha = clamp01(appear * 0.92);
  out.veilAlpha = easeInQuad((u - 0.58) / 0.42);

  for (let i = 0; i < plan.particles; i++) {
    const start = (i / Math.max(1, plan.particles)) * 0.32;
    const pu = (u - start) / 0.68;
    if (pu <= 0 || pu >= 1) continue;
    const p = out.particles[i]!;
    const spreadX = (hash(i, 1) - 0.5) * 320;
    const startY = (hash(i, 2) - 0.5) * 200;
    const driftY = plan.spec.driftDir * (55 + hash(i, 3) * 70) * easeOutCubic(pu);
    p.visible = true;
    p.x = spreadX * (0.75 + 0.45 * pu);
    p.y = startY + driftY;
    p.size = 10 + hash(i, 4) * 10;
    p.alpha = Math.sin(pu * Math.PI) * 0.9;
    p.colorIndex = i % 3;
  }

  return out;
}
