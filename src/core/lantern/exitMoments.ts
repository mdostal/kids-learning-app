/**
 * Building exit moments (PANT-2666, plan `docs/plan/arrival-clip-and-exit-moments.md` §5).
 *
 * Coming back out of a building onto the home map plays one short beat at the
 * door: a warm light spill (the default), a snow flump, an outfit shake or a
 * flour puff. Each one is at most 850 ms, at the locked gameplay zoom (no zoom,
 * pan or shake), never blocks input, and a tap on the map cancels it. A
 * building exit never replays the startup arrival (`shouldAutoArrive`).
 *
 * Pure data and maths only: `exitFrame` says where everything is at a time, and
 * `src/scenes/lantern/exitMoment.ts` draws it, so every number here is tested
 * without Phaser.
 */

export type ExitMomentId = 'light-spill' | 'snow-flump' | 'outfit-shake' | 'flour-puff';
/** Rich and Lite follow the quality tier; `reduced` is the calm setting or `prefers-reduced-motion`. */
export type ExitVariant = 'rich' | 'lite' | 'reduced';

/** No exit moment may run longer than this (ms). */
export const EXIT_MOMENT_MAX_MS = 850;

/** The warm light from an open door (`#ffd68a`). */
export const SPILL_COLOR = 0xffd68a;
/** The light spill's peak alpha (drawn with the default NORMAL blend on both renderers). */
export const SPILL_PEAK = 0.55;
/** The guide's warm rim while the door light spills. */
export const RIM_ALPHA = 0.08;
/** Felt colours of the winter outfit (hat, scarf, mittens, lining), drawn as Graphics colours, never tints. */
export const SCRAP_COLORS: readonly number[] = [0xd9473f, 0x3f8f5a, 0xf2e3c4, 0x4f7fcf];

interface MomentSpec {
  readonly durationMs: number;
  readonly particles: { readonly rich: number; readonly lite: number };
}

export const EXIT_MOMENTS: Readonly<Record<ExitMomentId, MomentSpec>> = {
  // Alpha 0 → peak in 180 ms, hold 220 ms, → 0 in 400 ms.
  'light-spill': { durationMs: 800, particles: { rich: 0, lite: 0 } },
  // The clump waits 60 ms, falls for 280 ms, and its puff lives 450 ms.
  'snow-flump': { durationMs: 790, particles: { rich: 12, lite: 6 } },
  // Three 140 ms wiggles; scraps fly for 560 ms, set off one after another.
  'outfit-shake': { durationMs: 720, particles: { rich: 8, lite: 4 } },
  // Puffs set off over 180 ms and live 600 ms; the dusting fades over 700 ms.
  'flour-puff': { durationMs: 780, particles: { rich: 14, lite: 7 } },
};

/** The most particles any moment uses: the drawing side pools this many. */
export const EXIT_PARTICLE_POOL = Math.max(...Object.values(EXIT_MOMENTS).map((m) => m.particles.rich));

/**
 * The painted place the child walked out of (`paintedPlace(worldId, zoneId).id`),
 * or the world id when the world has no painted place for that zone.
 */
const BY_PLACE: Readonly<Record<string, ExitMomentId>> = {
  'snow-yard': 'snow-flump',
  'window-street': 'snow-flump',
  'dress-up-house': 'outfit-shake',
  // The Dress-up House is the `house` world, which has one zone.
  house: 'outfit-shake',
  'gingerbread-lane': 'flour-puff',
};

/** Which moment plays for the place the child left; the warm light spill by default. */
export function momentFor(placeId: string | undefined): ExitMomentId {
  return (placeId !== undefined && BY_PLACE[placeId]) || 'light-spill';
}

export interface ExitPlan {
  readonly id: ExitMomentId;
  readonly variant: ExitVariant;
  readonly durationMs: number;
  readonly particles: number;
  /** The guide's warm rim (light spill on Rich and Lite only). */
  readonly rim: boolean;
}

/** The moment to play: reduced motion always gets the light spill, without the rim and without moving the guide. */
export function planExitMoment(placeId: string | undefined, variant: ExitVariant): ExitPlan {
  const id = variant === 'reduced' ? 'light-spill' : momentFor(placeId);
  const spec = EXIT_MOMENTS[id];
  const particles = variant === 'rich' ? spec.particles.rich : variant === 'lite' ? spec.particles.lite : 0;
  return { id, variant, durationMs: spec.durationMs, particles, rim: id === 'light-spill' && variant !== 'reduced' };
}

/** One particle, as an offset in screen px from the moment's anchor. */
export interface ExitParticle {
  visible: boolean;
  x: number;
  y: number;
  size: number;
  alpha: number;
  /** Degrees (the fabric scraps spin). */
  angle: number;
  /** Index into `SCRAP_COLORS` (scraps only). */
  color: number;
}

/**
 * Everything the moment shows at one time. Offsets are screen px: the spill,
 * clump and flump from the door, the scraps, flour and dusting from the guide's feet.
 */
export interface ExitFrame {
  /** The light spill's alpha. */
  spill: number;
  rim: number;
  /** The falling snow clump, from the eave to beside the door. */
  clump: { visible: boolean; x: number; y: number };
  /** The flour dusting on the snow. */
  disc: number;
  /** The guide's pose on top of its own: degrees and a squash. */
  guide: { angle: number; sx: number; sy: number };
  /** Where the particles come from. */
  particleAnchor: 'door' | 'guide';
  particles: ExitParticle[];
}

export function newExitFrame(): ExitFrame {
  return {
    spill: 0,
    rim: 0,
    clump: { visible: false, x: 0, y: 0 },
    disc: 0,
    guide: { angle: 0, sx: 1, sy: 1 },
    particleAnchor: 'door',
    particles: Array.from({ length: EXIT_PARTICLE_POOL }, () => ({ visible: false, x: 0, y: 0, size: 0, alpha: 0, angle: 0, color: 0 })),
  };
}

/** The clump's eave, relative to the door, and where it lands beside the door. */
export const CLUMP_FROM = { x: -46, y: -118 } as const;
export const CLUMP_TO = { x: -46, y: 6 } as const;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const easeOut = (u: number): number => 1 - (1 - u) * (1 - u);
/** A fixed spread per particle (no randomness: the same moment looks the same every time, and tests can pin it). */
const spread = (i: number, salt: number): number => {
  const s = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

function spillAlpha(t: number): number {
  if (t < 180) return SPILL_PEAK * (t / 180);
  if (t < 400) return SPILL_PEAK;
  if (t < 800) return SPILL_PEAK * (1 - (t - 400) / 400);
  return 0;
}

/** Spread `count` particles' start times over `over` ms, and each lives `life` ms. */
function particleU(t: number, i: number, count: number, over: number, life: number): number {
  const start = count > 1 ? (over * i) / (count - 1) : 0;
  return (t - start) / life;
}

/**
 * The moment at `t` ms after it started, written into `out` (nothing is
 * allocated, so the drawing side can call this every frame). At or after the
 * moment's duration everything is hidden and the guide is back to itself.
 */
export function exitFrame(plan: ExitPlan, t: number, out: ExitFrame = newExitFrame()): ExitFrame {
  out.spill = 0;
  out.rim = 0;
  out.clump.visible = false;
  out.disc = 0;
  out.guide.angle = 0;
  out.guide.sx = 1;
  out.guide.sy = 1;
  for (const p of out.particles) p.visible = false;
  if (t < 0 || t >= plan.durationMs) return out;

  switch (plan.id) {
    case 'light-spill': {
      out.spill = spillAlpha(t);
      if (plan.rim) out.rim = RIM_ALPHA;
      break;
    }
    case 'snow-flump': {
      out.particleAnchor = 'door';
      const fall = (t - 60) / 280;
      if (fall >= 0 && fall < 1) {
        // Slides off and speeds up (ease in), like snow does.
        const e = fall * fall;
        out.clump.visible = true;
        out.clump.x = CLUMP_FROM.x + (CLUMP_TO.x - CLUMP_FROM.x) * e;
        out.clump.y = CLUMP_FROM.y + (CLUMP_TO.y - CLUMP_FROM.y) * e;
      }
      // The guide flinches as it lands: a quick squash and back in 120 ms.
      const sq = (t - 340) / 120;
      if (sq >= 0 && sq < 1) {
        const k = Math.sin(sq * Math.PI);
        out.guide.sx = 1 + 0.06 * k;
        out.guide.sy = 1 - 0.08 * k;
      }
      for (let i = 0; i < plan.particles; i++) {
        const u = (t - 340) / 450;
        if (u < 0 || u >= 1) continue;
        const p = out.particles[i]!;
        const a = (-160 + 140 * ((i + spread(i, 1) * 0.6) / plan.particles)) * (Math.PI / 180);
        const d = (18 + 30 * spread(i, 2)) * easeOut(u);
        p.visible = true;
        p.x = CLUMP_TO.x + Math.cos(a) * d;
        p.y = CLUMP_TO.y + Math.sin(a) * d * 0.6 + 26 * u * u;
        p.size = (12 + 6 * spread(i, 3)) * (1 - 0.4 * u);
        p.alpha = 0.95 * (1 - u);
        p.angle = 0;
        p.color = 0;
      }
      break;
    }
    case 'outfit-shake': {
      out.particleAnchor = 'guide';
      if (t < 420) out.guide.angle = 4 * Math.sin((2 * Math.PI * t) / 140);
      for (let i = 0; i < plan.particles; i++) {
        const u = particleU(t, i, plan.particles, 160, 560);
        if (u < 0 || u >= 1) continue;
        const p = out.particles[i]!;
        const side = i % 2 === 0 ? -1 : 1;
        const a = (-90 + side * (25 + 55 * spread(i, 4))) * (Math.PI / 180);
        const d = (34 + 30 * spread(i, 5)) * easeOut(u);
        p.visible = true;
        p.x = Math.cos(a) * d;
        p.y = -70 + Math.sin(a) * d + 60 * u * u;
        p.size = 9 + 4 * spread(i, 6);
        p.alpha = u < 0.6 ? 1 : 1 - (u - 0.6) / 0.4;
        p.angle = side * 360 * u;
        p.color = i % SCRAP_COLORS.length;
      }
      break;
    }
    case 'flour-puff': {
      out.particleAnchor = 'guide';
      out.disc = t < 80 ? 0.5 * (t / 80) : 0.5 * clamp01(1 - (t - 80) / 700);
      for (let i = 0; i < plan.particles; i++) {
        const u = particleU(t, i, plan.particles, 180, 600);
        if (u < 0 || u >= 1) continue;
        const p = out.particles[i]!;
        p.visible = true;
        p.x = (spread(i, 7) * 2 - 1) * 26 + (spread(i, 8) * 2 - 1) * 10 * u;
        p.y = -6 - (20 + 50 * spread(i, 9)) * easeOut(u);
        p.size = 10 + 16 * u;
        p.alpha = 0.9 * (1 - u);
        p.angle = 0;
        p.color = 0;
      }
      break;
    }
  }
  return out;
}

/**
 * One exit moment playing: the drawing side advances it every frame and stops
 * drawing once it returns null (done, or cancelled by a tap on the map).
 */
export class ExitMomentRun {
  private elapsed = 0;
  private stateNow: 'playing' | 'done' | 'cancelled' = 'playing';
  private readonly frame = newExitFrame();

  constructor(readonly plan: ExitPlan) {}

  get state(): 'playing' | 'done' | 'cancelled' {
    return this.stateNow;
  }

  get time(): number {
    return this.elapsed;
  }

  /** The frame `dtMs` later, or null once the moment is over. */
  advance(dtMs: number): ExitFrame | null {
    if (this.stateNow !== 'playing') return null;
    this.elapsed += Math.max(0, dtMs);
    if (this.elapsed >= this.plan.durationMs) {
      this.stateNow = 'done';
      return null;
    }
    return exitFrame(this.plan, this.elapsed, this.frame);
  }

  /** A tap on the map: the moment stops at once. Returns false when it was already over. */
  cancel(): boolean {
    if (this.stateNow !== 'playing') return false;
    this.stateNow = 'cancelled';
    return true;
  }
}

/** What decides whether the startup arrival runs when the home map opens. */
export interface ArrivalFacts {
  guideStill: boolean;
  autoDevEdit: boolean;
  /** The child came back out of a place (a building exit). */
  arrivedFrom: boolean;
  sessionArrivalPlayed: boolean;
  /** "Who is playing?" is about to cover the map: the arrival waits for the child who is picked (t-129). */
  asking: boolean;
  /** `?swoop=` (`'1'` forces it under webdriver, `'0'` turns it off). */
  swoop: string | null;
  webdriver: boolean;
}

/** The startup arrival runs once a session and never on a building exit (plan §5). */
export function shouldAutoArrive(f: ArrivalFacts): boolean {
  return !f.guideStill && !f.autoDevEdit && !f.arrivedFrom && !f.asking && !f.sessionArrivalPlayed && f.swoop !== '0' && (f.swoop === '1' || !f.webdriver);
}

/**
 * `?exitFrom=<world>.<zone>` (or just `<world>`): the home map opens as if the
 * child had just walked out of that place, so its exit moment can be looked at
 * and screenshotted without walking in first. Only for the first opening.
 */
export function exitFromQuery(search: string): { at: string; from?: string } | undefined {
  const raw = new URLSearchParams(search).get('exitFrom');
  if (!raw) return undefined;
  const [at, from] = raw.split('.');
  if (!at) return undefined;
  return from ? { at, from } : { at };
}
